"use server";

import { randomInt } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { clientIp } from "@/lib/client-ip";
import { encrypt, hmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { COLLABORATOR_SAVED_MAX } from "@/lib/collaborator";
import { formatDateTime } from "@/lib/format";
import {
  INVITE_CODE_LENGTH,
  INVITE_CODE_RE,
  INVITE_MAX_DAYS,
  INVITE_PLEDGE,
  inviteInputSchema,
  inviteLimit,
  inviteState,
  opensAt,
  pendingCapFor,
} from "@/lib/headhunt";
import { RECONSENT_MESSAGE } from "@/lib/job-application";
import { audit } from "@/server/audit";
import { assertUser } from "@/server/auth/session";
import { getPublishedDoc, hashContent, needsReconsent, recordConsent } from "@/server/legal";
import { appBaseUrl } from "@/server/mcp/url";
import { hitRateLimit } from "@/server/rate-limit";
import { loadRank } from "./data";
import { loadHeadhuntGate } from "./headhunt-gate";
import { pendingLoad } from "./invite";
import { releaseApplication } from "./release";
import { wipeReferralTrace } from "./trace";

/**
 * Kênh Tuyển hộ: thao tác của cộng tác viên (nhận việc, lời mời riêng), của người được mời (không quan tâm) và của ứng
 * viên (nộp trực tiếp khi sharejob.vn chưa chuyển hồ sơ). Mọi hàm export là endpoint công khai, tự kiểm tra quyền.
 */

const CLOSED = "Kênh Tuyển hộ hiện chưa mở.";
/** Trần chống gửi tràn lan; trần theo việc và hạng nằm trong cài đặt. */
const INVITES_PER_DAY = 30;
/** Trần số việc lưu của một người, chống lạm dụng. */
const HOUR_MS = 3_600_000;
const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const newCode = () =>
  Array.from({ length: INVITE_CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
const cuid = z.string().regex(/^[a-z0-9]{10,40}$/i, "Mã không hợp lệ.");

const refresh = () => revalidatePath("/app/cong-tac-vien", "layout");

/** Cộng tác viên đang hoạt động, kênh đang mở. */
async function openHeadhunt() {
  const viewer = await assertUser();
  if (!viewer.roles.includes("COLLABORATOR")) throw new ActionError("Chức năng này dành cho tài khoản Cộng tác viên.");
  const gate = await loadHeadhuntGate();
  if (!gate.open) throw new ActionError(CLOSED);
  if ((await needsReconsent(viewer.id)).length) throw new ActionError(RECONSENT_MESSAGE);
  const me = await db.collaborator.findUnique({ where: { userId: viewer.id }, select: { status: true } });
  if (me?.status !== "ACTIVE") throw new ActionError("Hồ sơ cộng tác viên của bạn chưa được duyệt.");
  return { viewer, gate };
}

/** Việc đang mở cho đúng người này (đã tới giờ của hạng, hoặc được mời đích danh). */
async function openJob(ctx: Awaited<ReturnType<typeof openHeadhunt>>, postingId: string, now: Date) {
  const posting = await db.jobPosting.findUnique({
    where: { id: postingId },
    select: {
      status: true,
      deadline: true,
      employer: { select: { ownerId: true } },
      referralJob: { select: { plan: true, openedAt: true, closedAt: true, headhunt: true } },
      headhuntClaims: { where: { collaboratorId: ctx.viewer.id }, select: { source: true } },
    },
  });
  const job = posting?.referralJob;
  if (
    posting?.status !== "PUBLISHED" ||
    (posting.deadline && posting.deadline <= now) ||
    !job ||
    job.closedAt ||
    !job.headhunt ||
    posting.employer.ownerId === ctx.viewer.id
  )
    throw new ActionError("Việc này không còn nhận tuyển hộ. Bạn chọn việc khác nhé.");
  const { tier } = await loadRank(ctx.viewer.id, now);
  const at = opensAt(job, tier, ctx.gate.cfg, posting.headhuntClaims[0]?.source === "INVITED");
  if (at > now) throw new ActionError(`Việc này mở cho hạng của bạn lúc ${formatDateTime(at)}.`);
  return { cap: pendingCapFor(tier, ctx.gate.cfg) };
}

const claim = (collaboratorId: string, postingId: string) => ({
  where: { collaboratorId_postingId: { collaboratorId, postingId } },
  create: { collaboratorId, postingId },
  update: {},
});

export async function claimJobAction(postingId: string) {
  return runAction(async () => {
    const ctx = await openHeadhunt();
    const id = cuid.parse(postingId);
    await openJob(ctx, id, new Date());
    await db.headhuntClaim.upsert(claim(ctx.viewer.id, id));
    refresh();
  }, "Đã nhận tuyển việc này. Bạn tạo lời mời cho người phù hợp nhé.");
}

/** Trả lại việc: hồ sơ đã giới thiệu vẫn là của bạn; còn lời mời đang chờ thì phải huỷ trước. */
export async function unclaimJobAction(postingId: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const id = cuid.parse(postingId);
    const waiting = await db.candidateInvite.count({
      where: { collaboratorId: viewer.id, postingId: id, status: "ACTIVE", expiresAt: { gt: new Date() } },
    });
    if (waiting) throw new ActionError(`Bạn còn ${waiting} lời mời đang chờ cho việc này. Bạn huỷ lời mời trước nhé.`);
    const res = await db.headhuntClaim.deleteMany({ where: { collaboratorId: viewer.id, postingId: id } });
    if (!res.count) throw new ActionError("Bạn chưa nhận tuyển việc này.");
    refresh();
  }, "Đã trả lại việc.");
}

const saveInput = z.object({ postingId: cuid, saved: z.boolean() });

/** Lưu việc để xem sau. Lưu được cả việc chưa tới giờ mở cho hạng của mình; bỏ lưu luôn làm được, kể cả khi kênh đóng. */
export async function setHeadhuntSavedAction(input: unknown) {
  return runAction(async () => {
    const { postingId, saved } = saveInput.parse(input);
    if (!saved) {
      const viewer = await assertUser();
      await db.headhuntSave.deleteMany({ where: { collaboratorId: viewer.id, postingId } });
    } else {
      const { viewer } = await openHeadhunt();
      const job = await db.referralJob.count({
        where: { postingId, closedAt: null, headhunt: true, posting: { status: "PUBLISHED" } },
      });
      if (!job) throw new ActionError("Việc này không còn nhận tuyển hộ.");
      if ((await db.headhuntSave.count({ where: { collaboratorId: viewer.id } })) >= COLLABORATOR_SAVED_MAX)
        throw new ActionError(`Bạn lưu tối đa ${COLLABORATOR_SAVED_MAX} việc. Bạn bỏ bớt việc cũ nhé.`);
      await db.headhuntSave.upsert({
        where: { collaboratorId_postingId: { collaboratorId: viewer.id, postingId } },
        create: { collaboratorId: viewer.id, postingId },
        update: {},
      });
    }
    refresh();
  });
}

/** Khoá hàng cộng tác viên rồi mới đếm, để hai lần bấm cùng lúc không cùng lọt qua trần. */
async function underCap<T>(
  collaboratorId: string,
  postingId: string,
  cap: number,
  now: Date,
  write: (tx: Parameters<Parameters<typeof db.$transaction>[0]>[0]) => Promise<T>,
): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Collaborator" WHERE "userId" = ${collaboratorId} FOR UPDATE`;
    if ((await pendingLoad(collaboratorId, postingId, now, tx)) >= cap)
      throw new ActionError(
        `Hạng của bạn có tối đa ${cap} lời mời và hồ sơ đang chờ cho mỗi việc. Bạn chờ phản hồi hoặc huỷ bớt lời mời nhé.`,
      );
    return write(tx);
  });
}

export async function createInviteAction(input: unknown) {
  return runAction(async () => {
    const ctx = await openHeadhunt();
    const value = inviteInputSchema.parse(input);
    const now = new Date();
    const { cap } = await openJob(ctx, value.postingId, now);
    const quota = await hitRateLimit(`hh-invite:${ctx.viewer.id}`, "day", INVITES_PER_DAY);
    if (!quota.ok) throw new ActionError("Bạn tạo quá nhiều lời mời hôm nay. Bạn quay lại vào ngày mai nhé.");
    const code = newCode();
    await underCap(ctx.viewer.id, value.postingId, cap, now, async (tx) => {
      await tx.headhuntClaim.upsert(claim(ctx.viewer.id, value.postingId));
      await tx.candidateInvite.create({
        data: {
          code,
          collaboratorId: ctx.viewer.id,
          postingId: value.postingId,
          labelEnc: encrypt(value.label),
          pitchEnc: encrypt(value.pitch),
          expiresAt: new Date(now.getTime() + ctx.gate.cfg.inviteHours * HOUR_MS),
          pledgeHash: hashContent(INVITE_PLEDGE),
          termsVersion: ctx.gate.termsVersion,
        },
      });
    });
    // Nhật ký chỉ có mã tin: không biệt danh, nhận xét hay mã lời mời
    await audit({
      actorId: ctx.viewer.id,
      action: "headhunt.invite",
      targetType: "jobPosting",
      targetId: value.postingId,
    });
    refresh();
    return { url: `${await appBaseUrl()}/moi/${code}` };
  }, "Đã tạo lời mời. Bạn gửi link này cho đúng một người nhé.");
}

export async function cancelInviteAction(id: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const res = await db.candidateInvite.updateMany({
      where: { id: cuid.parse(id), collaboratorId: viewer.id, status: "ACTIVE" },
      data: { status: "CANCELLED", respondedAt: new Date(), pitchEnc: null },
    });
    if (!res.count) throw new ActionError("Lời mời này đã được trả lời hoặc đã huỷ.");
    refresh();
  }, "Đã huỷ lời mời. Link không dùng được nữa.");
}

/** Mời lại: mở thêm một kỳ cho lời mời đã hết hạn, giữ nguyên link và nhận xét. Lời mời bị từ chối thì không mời lại. */
export async function renewInviteAction(id: string) {
  return runAction(async () => {
    const ctx = await openHeadhunt();
    const now = new Date();
    const invite = await db.candidateInvite.findFirst({
      where: { id: cuid.parse(id), collaboratorId: ctx.viewer.id },
      select: { id: true, postingId: true, status: true, expiresAt: true, createdAt: true },
    });
    if (!invite || inviteState(invite, now) !== "EXPIRED")
      throw new ActionError("Chỉ mời lại được lời mời đã hết hạn.");
    const limit = inviteLimit(invite.createdAt);
    if (limit <= now)
      throw new ActionError(
        `Lời mời chỉ mời lại được trong ${INVITE_MAX_DAYS} ngày kể từ lúc tạo. Bạn tạo lời mời mới nhé.`,
      );
    const expiresAt = new Date(Math.min(now.getTime() + ctx.gate.cfg.inviteHours * HOUR_MS, limit.getTime()));
    const { cap } = await openJob(ctx, invite.postingId, now);
    const quota = await hitRateLimit(`hh-invite:${ctx.viewer.id}`, "day", INVITES_PER_DAY);
    if (!quota.ok) throw new ActionError("Bạn tạo quá nhiều lời mời hôm nay. Bạn quay lại vào ngày mai nhé.");
    await underCap(ctx.viewer.id, invite.postingId, cap, now, (tx) =>
      tx.candidateInvite.updateMany({
        where: { id: invite.id, status: "ACTIVE" },
        data: { expiresAt },
      }),
    );
    refresh();
  }, "Đã gia hạn lời mời. Link cũ dùng lại được.");
}

/**
 * Người nhận bấm "Không quan tâm" hoặc "Xoá nhận xét về tôi" (không cần đăng nhập): xoá ngay lời nhận xét về họ, kể cả khi
 * lời mời đã hết hạn hoặc kênh đã đóng. Không lưu gì về người bấm.
 */
export async function declineInviteAction(code: string) {
  return runAction(async () => {
    const value = z.string().regex(INVITE_CODE_RE, "Lời mời không hợp lệ.").parse(code);
    const ip = clientIp(await headers()) ?? "unknown";
    const quota = await hitRateLimit(`hh-decline:${hmac(ip)}`, "day", 50);
    if (!quota.ok) throw new ActionError("Bạn thao tác quá nhiều lần. Bạn thử lại vào ngày mai nhé.");
    await db.candidateInvite.updateMany({
      where: { code: value, status: "ACTIVE" },
      data: { status: "DECLINED", respondedAt: new Date(), pitchEnc: null },
    });
    revalidatePath(`/moi/${value}`);
    refresh();
  }, "Đã ghi nhận. Lời nhận xét về bạn đã được xoá.");
}

/**
 * Ứng viên có hồ sơ đang giữ (chờ duyệt hoặc chưa được chuyển) chọn nộp trực tiếp: rút đồng ý với người giới thiệu và
 * chuyển hồ sơ cho nhà tuyển dụng như hồ sơ tự nộp. Luôn làm được, kể cả khi kênh Tuyển hộ đã đóng.
 */
export async function applyDirectlyAction(applicationId: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const id = cuid.parse(applicationId);
    const app = await db.jobApplication.findFirst({
      where: { id, applicantId: viewer.id, heldAt: { not: null }, status: { not: "WITHDRAWN" } },
      select: { referral: { select: { revokedAt: true, consentHash: true } } },
    });
    if (!app) throw new ActionError("Hồ sơ này đã tới nhà tuyển dụng hoặc đã rút.");
    const { referral } = app;
    if (referral && !referral.revokedAt) {
      const privacy = await getPublishedDoc("PRIVACY");
      await db.$transaction(async (tx) => {
        const res = await tx.referral.updateMany({
          where: { applicationId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        if (!res.count) return;
        await wipeReferralTrace(tx, id);
        await recordConsent(
          viewer.id,
          "REFERRAL_SHARE",
          false,
          privacy ? { version: privacy.version, contentHash: referral.consentHash } : null,
          tx,
          id,
        );
      });
    }
    if (!(await releaseApplication(id))) throw new ActionError("Hồ sơ này đã tới nhà tuyển dụng hoặc đã rút.");
    await audit({ actorId: viewer.id, action: "jobapply.direct", targetType: "jobApplication", targetId: id });
    revalidatePath("/app/ung-tuyen");
    refresh();
  }, "Đã nộp trực tiếp cho nhà tuyển dụng.");
}
