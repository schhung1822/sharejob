import "server-only";
import type { Prisma } from "@prisma/client";
import { INVITE_CODE_RE, INVITE_PURGE_DAYS, inviteState, reviewRequiredFor, type InviteState } from "@/lib/headhunt";
import { decryptOptional } from "@/lib/crypto";
import { db } from "@/lib/db";
import { loadRank } from "./data";
import { loadHeadhuntGate } from "./headhunt-gate";
import { mayRefer, type Referrer } from "./referral";

/**
 * Lời mời riêng của kênh Tuyển hộ: đọc, xét điều kiện, dọn. Trước khi người được mời đồng ý, hệ thống chỉ có biệt danh và
 * lời nhận xét cộng tác viên viết, không có tên, liên hệ hay CV của họ.
 */

const DAY_MS = 86_400_000;

/** Lời mời kèm tin và người mời; null khi mã sai. Chưa xét điều kiện nào. */
export async function readInvite(code: string, now = new Date()) {
  if (!INVITE_CODE_RE.test(code)) return null;
  const row = await db.candidateInvite.findUnique({
    where: { code },
    select: {
      id: true,
      collaboratorId: true,
      pitchEnc: true,
      status: true,
      expiresAt: true,
      posting: {
        select: {
          slug: true,
          title: true,
          status: true,
          deadline: true,
          salaryMin: true,
          salaryMax: true,
          provinceSlugs: true,
          referralJob: { select: { closedAt: true, headhunt: true } },
          employer: { select: { id: true, ownerId: true, name: true, managed: true } },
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
  if (!row) return null;
  const { posting, collaborator } = row;
  const job = posting.referralJob;
  return {
    id: row.id,
    collaboratorId: row.collaboratorId,
    collaboratorName: decryptOptional(collaborator.displayNameEnc) ?? "",
    pitch: decryptOptional(row.pitchEnc) ?? "",
    state: inviteState(row, now) as InviteState,
    expiresAt: row.expiresAt,
    /** Tin còn hiển thị, còn hạn, còn mở kênh Tuyển hộ */
    jobOpen:
      posting.status === "PUBLISHED" &&
      (!posting.deadline || posting.deadline > now) &&
      job !== null &&
      job.closedAt === null &&
      job.headhunt,
    inviterActive:
      collaborator.status === "ACTIVE" && collaborator.user.status === "ACTIVE" && collaborator.user.roles.length > 0,
    posting: {
      slug: posting.slug,
      title: posting.title,
      company: posting.employer.name,
      salaryMin: posting.salaryMin,
      salaryMax: posting.salaryMax,
      provinceSlugs: posting.provinceSlugs,
      employerId: posting.employer.id,
      ownerId: posting.employer.ownerId,
      managed: posting.employer.managed,
    },
  };
}

/**
 * Người mời của một lời mời còn dùng được cho đúng tin và đúng người đang nộp; null thì ứng viên vẫn nộp hồ sơ thường được.
 * `review` tính theo hạng hiện tại của cộng tác viên; tin sharejob.vn nhận thay thì không cần duyệt riêng (người nhận hồ sơ
 * đã là sharejob.vn).
 */
export async function resolveInvite(input: {
  code: string | undefined;
  slug: string;
  applicantId?: string | null;
  now?: Date;
}): Promise<Referrer | null> {
  if (!input.code || !INVITE_CODE_RE.test(input.code)) return null;
  const gate = await loadHeadhuntGate();
  if (!gate.open) return null;
  const now = input.now ?? new Date();
  const invite = await readInvite(input.code, now);
  if (!invite || invite.posting.slug !== input.slug || invite.state !== "ACTIVE") return null;
  if (!invite.jobOpen || !invite.inviterActive || !invite.collaboratorName || !invite.pitch) return null;
  if (
    input.applicantId &&
    !(await mayRefer({
      collaboratorId: invite.collaboratorId,
      employer: { id: invite.posting.employerId, ownerId: invite.posting.ownerId },
      applicantId: input.applicantId,
      ownershipDays: gate.program.ownershipDays,
      now,
    }))
  )
    return null;
  const { tier } = await loadRank(invite.collaboratorId, now);
  return {
    kind: "HEADHUNT",
    collaboratorId: invite.collaboratorId,
    linkId: null,
    inviteId: invite.id,
    name: invite.collaboratorName,
    pitch: invite.pitch,
    review: !invite.posting.managed && reviewRequiredFor(tier, gate.cfg),
  };
}

/** Số lời mời còn hiệu lực + hồ sơ tuyển hộ chưa được trả lời của một người cho một việc (so với trần theo hạng). */
export async function pendingLoad(
  collaboratorId: string,
  postingId: string,
  now: Date,
  client: Prisma.TransactionClient = db,
): Promise<number> {
  const invites = await client.candidateInvite.count({
    where: { collaboratorId, postingId, status: "ACTIVE", expiresAt: { gt: now } },
  });
  const waiting = await client.referral.count({
    where: {
      collaboratorId,
      kind: "HEADHUNT",
      revokedAt: null,
      review: { not: "REJECTED" },
      application: { postingId, status: { in: ["SUBMITTED", "VIEWED"] } },
    },
  });
  return invites + waiting;
}

/** Người được mời đã nộp hồ sơ mà không tích ô: nhận xét về họ không còn lý do để giữ. */
export async function dropInvite(code: string | undefined, slug: string): Promise<void> {
  if (!code || !INVITE_CODE_RE.test(code)) return;
  await db.candidateInvite.updateMany({
    where: { code, status: "ACTIVE", posting: { slug } },
    data: { status: "DECLINED", respondedAt: new Date(), pitchEnc: null },
  });
}

/** Dọn lời mời không thành: hết hạn, bị từ chối hoặc bị huỷ quá `INVITE_PURGE_DAYS` ngày thì xoá hẳn. */
export async function purgeInvites(now: Date): Promise<number> {
  const before = new Date(now.getTime() - INVITE_PURGE_DAYS * DAY_MS);
  const res = await db.candidateInvite.deleteMany({
    where: {
      referralId: null,
      OR: [
        { status: "ACTIVE", expiresAt: { lt: before } },
        { status: { not: "ACTIVE" }, respondedAt: { lt: before } },
      ],
    },
  });
  return res.count;
}
