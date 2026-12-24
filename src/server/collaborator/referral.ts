import "server-only";
import { cookies } from "next/headers";
import type { Prisma } from "@prisma/client";
import { ActionError } from "@/lib/action";
import { REFERRAL_COOKIE, REFERRAL_COOKIE_MAX_JOBS, LINK_CODE_RE, furthestStage, type Stage } from "@/lib/collaborator";
import { db } from "@/lib/db";
import { decryptOptional, subjectRef } from "@/lib/crypto";
import { REPLACED_COOLDOWN_DAYS } from "@/lib/headhunt";
import { recordConsent } from "@/server/legal";
import { loadCollaboratorGate } from "./gate";
import { notifyProgress } from "./notify";

/**
 * Ghi nhận người giới thiệu. Chỉ tạo `Referral` khi ứng viên tích ô đồng ý riêng lúc nộp hồ sơ; không có đồng ý thì
 * hồ sơ vẫn nộp bình thường và cộng tác viên không biết gì về người này.
 *
 * Hai kênh, hai nguồn: "Chia sẻ link" (cookie, bấm link sau thắng link trước - file này) và "Tuyển hộ" (lời mời riêng cho
 * một người - `invite.ts`). Cả hai đi qua `mayRefer` và cùng ghi vào `Referral`, phân biệt bằng `kind`.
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

export type Referrer = {
  kind: "AFFILIATE" | "HEADHUNT";
  collaboratorId: string;
  linkId: string | null;
  inviteId: string | null;
  name: string;
  /** Lời nhận xét ứng viên đọc trước khi đồng ý (chỉ kênh Tuyển hộ) */
  pitch: string | null;
  /** Hồ sơ phải qua bước duyệt của sharejob.vn trước khi nhà tuyển dụng thấy */
  review: boolean;
};

const DAY_MS = 86_400_000;

/**
 * Cộng tác viên này có được ghi nhận khi giới thiệu ứng viên này vào công ty này không: không tự giới thiệu mình, không
 * giới thiệu vào tin của chính mình; ứng viên chưa thuộc về người khác với cùng doanh nghiệp trong thời hạn sở hữu; và
 * không giới thiệu lại người chính mình vừa đưa đi làm trong 12 tháng.
 */
export async function mayRefer(input: {
  collaboratorId: string;
  employer: { id: string; ownerId: string };
  applicantId: string;
  ownershipDays: number;
  now: Date;
}): Promise<boolean> {
  const { collaboratorId, applicantId, employer, now } = input;
  if (applicantId === collaboratorId || applicantId === employer.ownerId || collaboratorId === employer.ownerId)
    return false;
  const owner = await db.referral.findFirst({
    where: {
      revokedAt: null,
      consentAt: { gte: new Date(now.getTime() - input.ownershipDays * DAY_MS) },
      application: { applicantId, posting: { employerId: employer.id } },
    },
    orderBy: { consentAt: "asc" },
    select: { collaboratorId: true },
  });
  if (owner && owner.collaboratorId !== collaboratorId) return false;
  const placed = await db.placement.count({
    where: {
      collaboratorId,
      startDate: { gte: new Date(now.getTime() - REPLACED_COOLDOWN_DAYS * DAY_MS) },
      // Tin (và hồ sơ) đã bị xoá thì còn mã băm; lượt chốt trước khi có mã băm thì còn hồ sơ
      OR: [{ candidateRef: subjectRef(applicantId) }, { referral: { application: { applicantId } } }],
    },
  });
  return placed === 0;
}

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
          referralJob: { select: { closedAt: true, affiliate: true } },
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
  const job = link.posting.referralJob;
  if (!job || job.closedAt || !job.affiliate) return null;
  const { collaborator } = link;
  if (collaborator.status !== "ACTIVE" || collaborator.user.status !== "ACTIVE" || !collaborator.user.roles.length)
    return null;
  if (
    input.applicantId &&
    !(await mayRefer({
      collaboratorId: link.collaboratorId,
      employer: link.posting.employer,
      applicantId: input.applicantId,
      ownershipDays: gate.cfg.ownershipDays,
      now: input.now ?? new Date(),
    }))
  )
    return null;
  const name = decryptOptional(collaborator.displayNameEnc);
  return name
    ? {
        kind: "AFFILIATE",
        collaboratorId: link.collaboratorId,
        linkId: link.id,
        inviteId: null,
        name,
        pitch: null,
        review: false,
      }
    : null;
}

type ReferralInput = {
  applicationId: string;
  applicantId: string;
  referrer: Referrer | null;
  consentHash: string;
  privacyVersion: string;
};

/**
 * Ghi (hoặc bỏ) người giới thiệu của lần nộp này trong giao dịch của người gọi. Nộp lại là một lần đồng ý mới nên bản ghi
 * cũ bị thay. Với lời mời riêng: đánh dấu đã dùng một cách nguyên tử, dùng rồi hoặc hết hạn thì báo lỗi và không ghi gì.
 */
export async function createReferral(tx: Prisma.TransactionClient, input: ReferralInput): Promise<void> {
  const { referrer } = input;
  await tx.referral.deleteMany({ where: { applicationId: input.applicationId } });
  if (!referrer) return;
  if (referrer.inviteId) {
    const now = new Date();
    const used = await tx.candidateInvite.updateMany({
      where: { id: referrer.inviteId, status: "ACTIVE", expiresAt: { gt: now } },
      data: { status: "USED", respondedAt: now, labelEnc: null },
    });
    if (!used.count)
      throw new ActionError("Lời mời này đã được dùng, bị huỷ hoặc hết hạn. Bạn tải lại trang rồi nộp nhé.");
  }
  const row = await tx.referral.create({
    data: {
      kind: referrer.kind,
      review: referrer.review ? "PENDING" : "NONE",
      applicationId: input.applicationId,
      collaboratorId: referrer.collaboratorId,
      linkId: referrer.linkId,
      consentHash: input.consentHash,
      events: { create: { step: "SUBMITTED" } },
    },
    select: { id: true },
  });
  if (referrer.inviteId)
    await tx.candidateInvite.update({ where: { id: referrer.inviteId }, data: { referralId: row.id } });
  await recordConsent(
    input.applicantId,
    "REFERRAL_SHARE",
    true,
    { version: input.privacyVersion, contentHash: input.consentHash },
    tx,
    input.applicationId,
  );
}

/** Như `createReferral` nhưng trong giao dịch riêng, sau khi hồ sơ đã lưu (kênh Chia sẻ link). */
export async function attachReferral(input: ReferralInput): Promise<void> {
  await db.$transaction((tx) => createReferral(tx, input));
}

/**
 * Hồ sơ sang bước mới: nhớ bước xa nhất (tính điểm hạng), thêm một dòng vào dòng thời gian và báo cộng tác viên. Giờ hẹn và
 * vòng phỏng vấn chỉ ghi ở kênh Tuyển hộ (câu đồng ý của kênh Chia sẻ link không nêu). Lỗi không làm hỏng thao tác của
 * nhà tuyển dụng.
 */
export async function trackReferral(
  applicationId: string,
  step: { status: string; round?: number | null; interviewAt?: Date | null },
): Promise<void> {
  try {
    const row = await db.referral.findUnique({
      where: { applicationId },
      select: { id: true, kind: true, stage: true, revokedAt: true, collaboratorId: true },
    });
    if (!row || row.revokedAt) return;
    const headhunt = row.kind === "HEADHUNT";
    await db.referral.update({
      where: { id: row.id },
      data: {
        stage: furthestStage(row.stage as Stage, step.status),
        events: {
          create: {
            step: step.status,
            round: headhunt ? (step.round ?? null) : null,
            interviewAt: headhunt ? (step.interviewAt ?? null) : null,
          },
        },
      },
    });
    if (headhunt) await notifyProgress(row, step.status);
  } catch (e) {
    console.error("[collaborator] stage", e instanceof Error ? e.name : typeof e);
  }
}
