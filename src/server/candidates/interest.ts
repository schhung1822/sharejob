import "server-only";
import type { InterestKind } from "@prisma/client";
import { db } from "@/lib/db";
import { errorSummary } from "@/lib/utils";
import { getSetting } from "@/server/settings";
import { compareSemver, parseSemver } from "@/server/system/semver";

/**
 * Nhu cầu tìm việc ghi nhận từ Kết nối AI (MCP): ngành, vị trí, công ty, khu vực, cấp bậc ứng viên tra cứu.
 * - Chỉ ghi thực thể đã chuẩn hoá trong danh mục (id + nhãn) - KHÔNG BAO GIỜ ghi câu chữ người dùng gửi.
 * - Tách khỏi hồ sơ CV (CandidateProfile) - không ghi vào hồ sơ.
 * - Đã công khai trong Chính sách bảo mật; tắt bằng `mcp.trackJobInterest`.
 * - Chạy nền sau khi trả kết quả tool, không bao giờ ném lỗi.
 */

/** Số thực thể tối đa ghi nhận cho 1 lần gọi tool. */
export const MAX_INTEREST_ENTITIES = 10;

export type InterestInput = {
  fieldIds?: Array<string | null | undefined>;
  roleIds?: Array<string | null | undefined>;
  companyIds?: Array<string | null | undefined>;
  provinceIds?: Array<string | null | undefined>;
  seniorities?: Array<string | null | undefined>;
};

export type InterestEntity = { kind: InterestKind; refId: string; label: string };

/** Bỏ trùng (kind + refId), bỏ rỗng, giới hạn số lượng (thuần, để test). */
export function dedupeInterest(entities: InterestEntity[], max = MAX_INTEREST_ENTITIES): InterestEntity[] {
  const seen = new Set<string>();
  const out: InterestEntity[] = [];
  for (const e of entities) {
    if (!e.refId || !e.label) continue;
    const key = `${e.kind}:${e.refId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...e, label: e.label.slice(0, 160) });
    if (out.length >= max) break;
  }
  return out;
}

/** Phiên bản Chính sách bảo mật đầu tiên công khai việc ghi nhận nhu cầu tìm việc. */
export const INTEREST_POLICY_VERSION = "1.2.0";

/**
 * Chính sách bảo mật đang công bố đã có hiệu lực và đủ mới (≥ 1.2.0) để ghi nhận nhu cầu tìm việc (thuần, để test).
 * Chưa có hiệu lực (còn trong thời gian báo trước) → chưa ghi.
 */
export function policyAllowsInterest(
  doc: { version: string; effectiveAt: Date | null } | null | undefined,
  now = new Date(),
): boolean {
  if (!doc) return false;
  const v = parseSemver(doc.version.trim());
  const min = parseSemver(INTEREST_POLICY_VERSION);
  if (!v || !min || compareSemver(v, min) < 0) return false;
  return Boolean(doc.effectiveAt && doc.effectiveAt.getTime() <= now.getTime());
}

const POLICY_CACHE_MS = 60_000;
const policyCache = ((globalThis as unknown as { __interestPolicy?: { at: number; doc: unknown } }).__interestPolicy ??=
  { at: 0, doc: undefined }) as { at: number; doc: { version: string; effectiveAt: Date | null } | null | undefined };

/** Bản PRIVACY đang công bố (cache 60 giây trong tiến trình). */
async function publishedPrivacy() {
  if (policyCache.doc !== undefined && Date.now() - policyCache.at < POLICY_CACHE_MS) return policyCache.doc;
  const doc = await db.legalDocument.findFirst({
    where: { type: "PRIVACY", status: "PUBLISHED" },
    orderBy: { publishedAt: "desc" },
    select: { version: true, effectiveAt: true },
  });
  policyCache.doc = doc;
  policyCache.at = Date.now();
  return doc;
}

/** Xoá cache chính sách (test). */
export function resetInterestPolicyCache() {
  policyCache.doc = undefined;
  policyCache.at = 0;
}

/** Có ít nhất 1 id/cấp bậc để ghi không (tránh truy vấn thừa). */
export function hasInterest(input: InterestInput): boolean {
  return Object.values(input).some((list) => Array.isArray(list) && list.some(Boolean));
}

/**
 * Ghi nhận nhu cầu tìm việc: upsert JobInterest (tăng count, cập nhật lastSeenAt + nhãn) và đặt
 * `User.jobSeekingAt = now`. Trả số thực thể đã ghi (0 khi tắt / không có gì / lỗi).
 */
export async function recordJobInterest(userId: string, input: InterestInput, now = new Date()): Promise<number> {
  try {
    if (!userId || !hasInterest(input)) return 0;
    const cfg = await getSetting("mcp");
    if (!cfg.trackJobInterest) return 0;
    // Chỉ ghi khi Chính sách bảo mật công khai việc này đã có hiệu lực
    if (!policyAllowsInterest(await publishedPrivacy(), now)) return 0;
    const bounded: InterestInput = Object.fromEntries(
      Object.entries(input).map(([k, v]) => [k, (Array.isArray(v) ? v : []).slice(0, MAX_INTEREST_ENTITIES)]),
    );
    // Nạp lười: module tri thức (cache, Redis) chỉ cần khi thật sự ghi nhận
    const { catalogLabels } = await import("@/server/knowledge/query");
    const entities = dedupeInterest(await catalogLabels(bounded));
    if (!entities.length) return 0;
    // Chỉ tài khoản đang hoạt động và chưa bấm "Xoá và ngừng ghi nhận" (bị khoá / đang xoá thì không ghi).
    const touched = await db.user.updateMany({
      where: { id: userId, status: "ACTIVE", jobInterestOptOutAt: null },
      data: { jobSeekingAt: now },
    });
    if (!touched.count) return 0;
    await db.$transaction(
      entities.map((e) =>
        db.jobInterest.upsert({
          where: { userId_kind_refId: { userId, kind: e.kind, refId: e.refId } },
          create: { userId, kind: e.kind, refId: e.refId, label: e.label, firstSeenAt: now, lastSeenAt: now },
          update: { count: { increment: 1 }, lastSeenAt: now, label: e.label },
        }),
      ),
    );
    return entities.length;
  } catch (e) {
    // Không log userId / nội dung - chỉ mã lỗi
    console.error("[interest]", "record_failed", errorSummary(e, 80));
    return 0;
  }
}

/** Mốc thời gian: dùng MCP sau mốc này = "đang tìm việc". */
export function jobSeekingCutoff(days: number, now = new Date()): Date {
  return new Date(now.getTime() - Math.max(1, days) * 86_400_000);
}

/** Đang tìm việc = `jobSeekingAt` nằm trong `days` ngày gần nhất (`mcp.jobSeekingDays`). */
export function isJobSeeking(user: { jobSeekingAt: Date | string | null | undefined }, days: number, now = new Date()) {
  if (!user.jobSeekingAt) return false;
  const t = new Date(user.jobSeekingAt).getTime();
  return Number.isFinite(t) && t >= jobSeekingCutoff(days, now).getTime();
}

export const INTEREST_KIND_LABELS: Record<InterestKind, string> = {
  FIELD: "Ngành",
  ROLE: "Vị trí",
  COMPANY: "Công ty",
  PROVINCE: "Khu vực",
  SENIORITY: "Cấp bậc",
};

export type JobInterestSummary = {
  jobSeekingAt: string | null;
  /** Ứng viên đã bấm "Xoá và ngừng ghi nhận". */
  optOutAt: string | null;
  seeking: boolean;
  days: number;
  tracking: boolean;
  total: number;
  groups: Array<{
    kind: InterestKind;
    label: string;
    items: Array<{ refId: string; label: string; count: number; lastSeenAt: string; firstSeenAt: string }>;
  }>;
};

const KIND_ORDER: InterestKind[] = ["FIELD", "ROLE", "COMPANY", "PROVINCE", "SENIORITY"];

/** Tóm tắt nhu cầu tìm việc cho trang chi tiết ứng viên (top theo số lần, mỗi loại tối đa `perKind`). */
export async function getJobInterestSummary(userId: string, perKind = 8): Promise<JobInterestSummary> {
  const [cfg, user, rows] = await Promise.all([
    getSetting("mcp"),
    db.user.findUnique({ where: { id: userId }, select: { jobSeekingAt: true, jobInterestOptOutAt: true } }),
    db.jobInterest.findMany({
      where: { userId },
      orderBy: [{ count: "desc" }, { lastSeenAt: "desc" }],
      take: 200,
      select: { kind: true, refId: true, label: true, count: true, lastSeenAt: true, firstSeenAt: true },
    }),
  ]);
  const jobSeekingAt = user?.jobSeekingAt ?? null;
  return {
    jobSeekingAt: jobSeekingAt?.toISOString() ?? null,
    optOutAt: user?.jobInterestOptOutAt?.toISOString() ?? null,
    seeking: isJobSeeking({ jobSeekingAt }, cfg.jobSeekingDays),
    days: cfg.jobSeekingDays,
    tracking: cfg.trackJobInterest,
    total: rows.length,
    groups: KIND_ORDER.map((kind) => ({
      kind,
      label: INTEREST_KIND_LABELS[kind],
      items: rows
        .filter((r) => r.kind === kind)
        .slice(0, perKind)
        .map((r) => ({
          refId: r.refId,
          label: r.label,
          count: r.count,
          lastSeenAt: r.lastSeenAt.toISOString(),
          firstSeenAt: r.firstSeenAt.toISOString(),
        })),
    })).filter((g) => g.items.length > 0),
  };
}

/**
 * Xoá toàn bộ nhu cầu tìm việc đã ghi nhận + bỏ trạng thái "đang tìm việc". `optOut` = đồng thời ngừng ghi nhận
 * (người dùng phản đối xử lý) - `jobInterestOptOutAt = now`. Trả số dòng đã xoá.
 */
export async function clearJobInterest(userId: string, opts: { optOut?: boolean; now?: Date } = {}): Promise<number> {
  const [del] = await db.$transaction([
    db.jobInterest.deleteMany({ where: { userId } }),
    db.user.update({
      where: { id: userId },
      select: { id: true },
      data: { jobSeekingAt: null, ...(opts.optOut ? { jobInterestOptOutAt: opts.now ?? new Date() } : {}) },
    }),
  ]);
  return del.count;
}

/** Bật lại ghi nhận sau khi đã ngừng. */
export async function resumeJobInterest(userId: string): Promise<void> {
  await db.user.update({ where: { id: userId }, select: { id: true }, data: { jobInterestOptOutAt: null } });
}

/**
 * Thời hạn lưu: xoá JobInterest không được tra cứu lại trong `days` ngày và bỏ `jobSeekingAt` cũ hơn mốc đó.
 */
export async function purgeStaleJobInterest(days: number, now = new Date()) {
  const cutoff = new Date(now.getTime() - Math.max(1, days) * 86_400_000);
  const [interests, users] = await db.$transaction([
    db.jobInterest.deleteMany({ where: { lastSeenAt: { lt: cutoff } } }),
    db.user.updateMany({ where: { jobSeekingAt: { lt: cutoff } }, data: { jobSeekingAt: null } }),
  ]);
  return { interests: interests.count, users: users.count };
}
