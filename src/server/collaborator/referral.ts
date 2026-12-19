import "server-only";
import { cookies } from "next/headers";
import { REFERRAL_COOKIE, REFERRAL_COOKIE_MAX_JOBS, LINK_CODE_RE, furthestStage, type Stage } from "@/lib/collaborator";
import { db } from "@/lib/db";
import { decryptOptional } from "@/lib/crypto";
import { recordConsent } from "@/server/legal";
import { loadCollaboratorGate } from "./gate";

/**
 * Ghi nhận người giới thiệu. Chỉ tạo `Referral` khi ứng viên tích ô đồng ý riêng lúc nộp hồ sơ; không có đồng ý thì
 * hồ sơ vẫn nộp bình thường và cộng tác viên không biết gì về người này.
 */

export type ReferralClick = { code: string; at: number };

/**
 * Cookie dạng `slug:mã:giây|slug:mã:giây`, mục mới nhất đứng đầu. Mỗi mục giữ lúc bấm riêng: bấm link của tin khác
 * không kéo dài thời hạn ghi nhận của tin cũ. Mục thiếu thời điểm hoặc quá `maxDays` ngày bị bỏ.
 */
export function parseReferralCookie(
  value: string | undefined,
  maxDays: number,
  now: Date = new Date(),
): Map<string, ReferralClick> {
  const out = new Map<string, ReferralClick>();
  const oldest = now.getTime() / 1000 - maxDays * 86_400;
  for (const part of (value ?? "").slice(0, 2000).split("|")) {
    const [slug, code, stamp] = part.split(":");
    const at = Number(stamp);
    if (slug && code && /^[a-z0-9-]{1,140}$/.test(slug) && LINK_CODE_RE.test(code) && at >= oldest && !out.has(slug))
      out.set(slug, { code, at });
  }
  return out;
}

/** Thêm (hoặc thay) link của một tin: bấm link sau thắng link trước. */
export function writeReferralCookie(
  value: string | undefined,
  slug: string,
  code: string,
  maxDays: number,
  now: Date = new Date(),
): string {
  const map = parseReferralCookie(value, maxDays, now);
  map.delete(slug);
  return [[slug, { code, at: Math.floor(now.getTime() / 1000) }] as const, ...map]
    .slice(0, REFERRAL_COOKIE_MAX_JOBS)
    .map(([s, c]) => `${s}:${c.code}:${c.at}`)
    .join("|");
}

export type Referrer = { collaboratorId: string; linkId: string; name: string };

/**
 * Link giới thiệu đang có hiệu lực cho tin này, đọc từ cookie. Trả null khi: chương trình đóng, tin không (còn) tuyển hộ,
 * người gửi link chưa được duyệt hoặc đã bị khoá, tự giới thiệu chính mình hay công ty của chính mình, hoặc ứng viên đã
 * thuộc về một cộng tác viên khác với doanh nghiệp này trong thời hạn sở hữu.
 */
export async function resolveReferrer(input: {
  slug: string;
  applicantId?: string | null;
  now?: Date;
}): Promise<Referrer | null> {
  const value = (await cookies()).get(REFERRAL_COOKIE)?.value;
  if (!value) return null;
  const gate = await loadCollaboratorGate();
  if (!gate.open) return null;
  const code = parseReferralCookie(value, gate.cfg.attributionDays, input.now).get(input.slug)?.code;
  if (!code) return null;
  const link = await db.referralLink.findUnique({
    where: { code },
    select: {
      id: true,
      collaboratorId: true,
      createdAt: true,
      posting: {
        select: {
          slug: true,
          referralJob: { select: { closedAt: true } },
          employer: { select: { id: true, ownerId: true } },
        },
      },
      collaborator: {
        select: {
          status: true,
          displayNameEnc: true,
          user: { select: { status: true, roles: { where: { role: "COLLABORATOR" }, select: { role: true } } } },
        },
      },
    },
  });
  if (!link || link.posting.slug !== input.slug) return null;
  if (!link.posting.referralJob || link.posting.referralJob.closedAt) return null;
  const { collaborator } = link;
  if (collaborator.status !== "ACTIVE" || collaborator.user.status !== "ACTIVE" || !collaborator.user.roles.length)
    return null;
  if (input.applicantId) {
    if (input.applicantId === link.collaboratorId || input.applicantId === link.posting.employer.ownerId) return null;
    const since = new Date((input.now ?? new Date()).getTime() - gate.cfg.ownershipDays * 86_400_000);
    const owner = await db.referral.findFirst({
      where: {
        revokedAt: null,
        consentAt: { gte: since },
        application: { applicantId: input.applicantId, posting: { employerId: link.posting.employer.id } },
      },
      orderBy: { consentAt: "asc" },
      select: { collaboratorId: true },
    });
    if (owner && owner.collaboratorId !== link.collaboratorId) return null;
  }
  const name = decryptOptional(collaborator.displayNameEnc);
  return name ? { collaboratorId: link.collaboratorId, linkId: link.id, name } : null;
}

/**
 * Sau khi hồ sơ đã lưu: ghi (hoặc bỏ) người giới thiệu của lần nộp này. Nộp lại là một lần đồng ý mới nên bản ghi cũ bị
 * thay. Đồng ý và bản ghi nằm trong cùng một giao dịch.
 */
export async function attachReferral(input: {
  applicationId: string;
  applicantId: string;
  referrer: Referrer | null;
  consentHash: string;
  privacyVersion: string;
}): Promise<void> {
  const { referrer } = input;
  await db.$transaction(async (tx) => {
    await tx.referral.deleteMany({ where: { applicationId: input.applicationId } });
    if (!referrer) return;
    await tx.referral.create({
      data: {
        applicationId: input.applicationId,
        collaboratorId: referrer.collaboratorId,
        linkId: referrer.linkId,
        consentHash: input.consentHash,
      },
    });
    await recordConsent(
      input.applicantId,
      "REFERRAL_SHARE",
      true,
      { version: input.privacyVersion, contentHash: input.consentHash },
      tx,
      input.applicationId,
    );
  });
}

/** Doanh nghiệp đổi trạng thái: nhớ bước xa nhất để tính điểm hạng. Lỗi không làm hỏng thao tác của doanh nghiệp. */
export async function bumpReferralStage(applicationId: string, status: string): Promise<void> {
  try {
    const row = await db.referral.findUnique({ where: { applicationId }, select: { stage: true } });
    if (!row) return;
    const next = furthestStage(row.stage as Stage, status);
    if (next !== row.stage) await db.referral.update({ where: { applicationId }, data: { stage: next } });
  } catch (e) {
    console.error("[collaborator] stage", e instanceof Error ? e.name : typeof e);
  }
}
