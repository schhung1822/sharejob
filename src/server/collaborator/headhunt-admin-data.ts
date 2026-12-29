import "server-only";
import { TIER_LABELS, computeScore, effectiveRank, tierFor, type RankCounts, type Tier } from "@/lib/collaborator";
import { decryptOptional } from "@/lib/crypto";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { parseRejectReasons, parseScreening } from "@/lib/hiring";
import { getSetting } from "@/server/settings";
import { rankCounts } from "./data";

/** Dữ liệu quản trị kênh Tuyển hộ. Trang gọi sau khi đã kiểm tra quyền; trả dữ liệu thuần cho component client. */

const HOUR_MS = 3_600_000;
const HIDDEN = "Ẩn theo quyền xem";
const PENDING = {
  review: "PENDING",
  revokedAt: null,
  application: { heldAt: { not: null }, applicant: { status: "ACTIVE" } },
} as const;

/** Số hồ sơ chờ duyệt tải một lần; màn quản trị báo khi chạm mức này. */
export const REVIEW_QUEUE_MAX = 100;

export const pendingReviewCount = () => db.referral.count({ where: PENDING });

/** Hàng chờ duyệt, cũ nhất trước. KHÔNG có CV hay cách mở CV: ứng viên chỉ đồng ý cho đọc họ tên, nhận xét
 * và câu trả lời. `canRead` = người thật sự duyệt (quyền duyệt + xem dữ liệu cá nhân); người khác chỉ thấy có hồ sơ chờ. */
export async function adminReviewQueue(canRead: boolean, now = new Date()) {
  const [cfg, rows] = await Promise.all([
    getSetting("headhunt"),
    db.referral.findMany({
      where: PENDING,
      orderBy: { consentAt: "asc" },
      take: REVIEW_QUEUE_MAX,
      select: {
        id: true,
        consentAt: true,
        collaboratorId: true,
        collaborator: { select: { displayNameEnc: true } },
        invite: { select: { pitchEnc: true } },
        application: {
          select: {
            postingTitle: true,
            companyName: true,
            applicantNameEnc: true,
            screeningEnc: true,
            posting: { select: { slug: true, requirements: true } },
          },
        },
      },
    }),
  ]);
  const tiers = await tiersOf([...new Set(rows.map((r) => r.collaboratorId))], now);
  return {
    reasons: parseRejectReasons(cfg.reviewRejectReasons),
    slaHours: cfg.reviewSlaHours,
    items: rows.map((r) => ({
      referralId: r.id,
      candidate: canRead ? (decryptOptional(r.application.applicantNameEnc) ?? "Không rõ tên") : HIDDEN,
      collaborator: decryptOptional(r.collaborator.displayNameEnc) ?? "Cộng tác viên",
      tier: TIER_LABELS[tiers.get(r.collaboratorId) ?? "DONG"],
      postingTitle: r.application.postingTitle,
      company: r.application.companyName,
      slug: r.application.posting.slug,
      requirements: r.application.posting.requirements,
      canRead,
      pitch: canRead ? (decryptOptional(r.invite?.pitchEnc) ?? "") : "",
      screening: canRead ? parseScreening(decryptOptional(r.application.screeningEnc)) : [],
      submittedAt: formatDateTime(r.consentAt),
      late: now.getTime() - r.consentAt.getTime() > cfg.reviewSlaHours * HOUR_MS,
    })),
  };
}

export type ReviewItem = Awaited<ReturnType<typeof adminReviewQueue>>["items"][number];

async function tiersOf(ids: string[], now: Date): Promise<Map<string, Tier>> {
  const cfg = await getSetting("collaborator");
  const counts = await Promise.all(ids.map((id) => rankCounts(id, cfg.windowDays, now)));
  const held = await db.collaborator.findMany({
    where: { userId: { in: ids } },
    select: { userId: true, heldTier: true, belowSince: true },
  });
  return new Map(
    ids.map((id, i) => {
      const earned = tierFor(computeScore(counts[i] as RankCounts, cfg).total, counts[i]!, cfg);
      const saved = held.find((h) => h.userId === id) ?? null;
      return [id, effectiveRank(earned, saved, cfg.graceDays, now).tier];
    }),
  );
}

/** Cộng tác viên đang hoạt động để mời đích danh, hạng cao trước. */
export async function invitableCollaborators(now = new Date()) {
  const rows = await db.collaborator.findMany({
    where: { status: "ACTIVE", user: { status: "ACTIVE" } },
    orderBy: { createdAt: "asc" },
    take: 100,
    select: { userId: true, displayNameEnc: true },
  });
  const tiers = await tiersOf(
    rows.map((r) => r.userId),
    now,
  );
  const order: Tier[] = ["KIM_CUONG", "BACH_KIM", "VANG", "BAC", "DONG"];
  return rows
    .map((r) => ({
      id: r.userId,
      name: decryptOptional(r.displayNameEnc) ?? "Cộng tác viên",
      tier: tiers.get(r.userId) ?? ("DONG" as Tier),
    }))
    .sort((a, b) => order.indexOf(a.tier) - order.indexOf(b.tier) || a.name.localeCompare(b.name, "vi"))
    .map((r) => ({ id: r.id, label: `${r.name} · ${TIER_LABELS[r.tier]}` }));
}
