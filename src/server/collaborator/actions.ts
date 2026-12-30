"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { COLLABORATOR_SAVED_MAX, collaboratorTermsText, joinInputSchema, linkInputSchema } from "@/lib/collaborator";
import { encrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { audit } from "@/server/audit";
import { assertUser, type Viewer } from "@/server/auth/session";
import { getPublishedDoc, hashContent, needsReconsent, recordConsent } from "@/server/legal";
import { hitRateLimit } from "@/server/rate-limit";
import { loadCollaboratorGate } from "./gate";
import { releaseOrphanedApplications } from "./release";
import { wipeReferralTrace } from "./trace";

/**
 * Thao tác của cộng tác viên (đăng ký chương trình, link) và của ứng viên (rút đồng ý chia sẻ với người giới thiệu).
 * Mọi hàm export là endpoint công khai: đều bắt đầu bằng assertUser và validate dữ liệu.
 */

const CLOSED = "Chương trình cộng tác viên hiện chưa mở.";
const idSchema = z.string().min(1).max(40);
const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const newCode = () => Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

async function assertCollaboratorRole(): Promise<Viewer> {
  const viewer = await assertUser();
  if (!viewer.roles.includes("COLLABORATOR")) throw new ActionError("Chức năng này dành cho tài khoản Cộng tác viên.");
  return viewer;
}

export async function joinProgramAction(input: unknown) {
  return runAction(async () => {
    const viewer = await assertCollaboratorRole();
    const value = joinInputSchema.parse(input);
    const gate = await loadCollaboratorGate();
    if (!gate.open) throw new ActionError(CLOSED);
    if ((await needsReconsent(viewer.id)).length > 0)
      throw new ActionError("Bạn đồng ý bản Điều khoản và Chính sách bảo mật mới nhất trước nhé.");
    // Máy chủ dựng lại câu từ đúng tên vừa nhập: khác bản người dùng đọc thì không ghi nhận đồng ý
    const terms = collaboratorTermsText(value.displayName);
    if (value.termsText !== terms) throw new ActionError("Nội dung quy tắc vừa thay đổi. Bạn đọc lại rồi tích ô nhé.");
    const hash = hashContent(terms);
    const status = gate.cfg.requireApproval ? "PENDING" : "ACTIVE";
    try {
      await db.$transaction(async (tx) => {
        await tx.collaborator.create({
          data: { userId: viewer.id, status, displayNameEnc: encrypt(value.displayName), termsHash: hash },
        });
        await recordConsent(
          viewer.id,
          "COLLABORATOR_PROGRAM",
          true,
          { version: gate.privacyVersion, contentHash: hash },
          tx,
          "program",
        );
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
        throw new ActionError("Bạn đã đăng ký chương trình rồi.");
      throw e;
    }
    await audit({ actorId: viewer.id, action: "collaborator.join", targetType: "user", targetId: viewer.id });
    revalidatePath("/app/cong-tac-vien");
  }, "Đã đăng ký. Bạn xem trạng thái ở trang Tổng quan.");
}

export async function createLinkAction(input: unknown) {
  return runAction(async () => {
    const viewer = await assertCollaboratorRole();
    const value = linkInputSchema.parse(input);
    const gate = await loadCollaboratorGate();
    if (!gate.open) throw new ActionError(CLOSED);
    const me = await db.collaborator.findUnique({ where: { userId: viewer.id }, select: { status: true } });
    if (me?.status !== "ACTIVE") throw new ActionError("Hồ sơ cộng tác viên của bạn chưa được duyệt.");
    const posting = await db.jobPosting.findUnique({
      where: { id: value.postingId },
      select: {
        status: true,
        deadline: true,
        referralJob: { select: { closedAt: true, affiliate: true } },
        employer: { select: { ownerId: true } },
      },
    });
    const open =
      posting?.status === "PUBLISHED" &&
      (!posting.deadline || posting.deadline.getTime() > Date.now()) &&
      posting.referralJob &&
      !posting.referralJob.closedAt &&
      posting.referralJob.affiliate;
    if (!open || posting.employer.ownerId === viewer.id)
      throw new ActionError("Tin này không nhận giới thiệu. Bạn chọn tin khác nhé.");
    const quota = await hitRateLimit(`ref-link:${viewer.id}`, "day", 100);
    if (!quota.ok) throw new ActionError("Bạn tạo quá nhiều link hôm nay. Bạn quay lại vào ngày mai nhé.");
    const count = await db.referralLink.count({ where: { collaboratorId: viewer.id, postingId: value.postingId } });
    if (count >= gate.cfg.linksPerJob)
      throw new ActionError(`Mỗi tin tối đa ${gate.cfg.linksPerJob} link. Bạn xoá link không dùng rồi tạo lại.`);
    try {
      await db.referralLink.create({
        data: { code: newCode(), collaboratorId: viewer.id, postingId: value.postingId, label: value.label },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
        throw new ActionError("Bạn đã có link cho kênh này.", { label: "Đặt tên kênh khác." });
      throw e;
    }
    revalidatePath("/app/cong-tac-vien/viec-lam");
    revalidatePath("/app/cong-tac-vien/link");
  }, "Đã tạo link.");
}

/** Xoá link: hồ sơ đã ghi nhận qua link này vẫn tính cho bạn, chỉ link không dùng được nữa. */
export async function deleteLinkAction(id: string) {
  return runAction(async () => {
    const viewer = await assertCollaboratorRole();
    const removed = await db.referralLink.deleteMany({
      where: { id: idSchema.parse(id), collaboratorId: viewer.id },
    });
    if (!removed.count) throw new ActionError("Không tìm thấy link này.");
    revalidatePath("/app/cong-tac-vien/viec-lam");
    revalidatePath("/app/cong-tac-vien/link");
  }, "Đã xoá link.");
}

const saveInput = z.object({ postingId: idSchema, saved: z.boolean() });

/**
 * Lưu việc ở kênh Chia sẻ link để xem sau (dùng chung danh sách với kênh Tuyển hộ). Bỏ lưu luôn làm được, kể cả khi
 * chương trình đóng: danh sách này là dữ liệu của người dùng.
 */
export async function setMarketSavedAction(input: unknown) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { postingId, saved } = saveInput.parse(input);
    if (!saved) {
      await db.headhuntSave.deleteMany({ where: { collaboratorId: viewer.id, postingId } });
    } else {
      if (!viewer.roles.includes("COLLABORATOR"))
        throw new ActionError("Chức năng này dành cho tài khoản Cộng tác viên.");
      if (!(await loadCollaboratorGate()).open) throw new ActionError(CLOSED);
      const me = await db.collaborator.findUnique({ where: { userId: viewer.id }, select: { status: true } });
      if (me?.status !== "ACTIVE") throw new ActionError("Hồ sơ cộng tác viên của bạn chưa được duyệt.");
      const job = await db.referralJob.count({
        where: { postingId, closedAt: null, affiliate: true, posting: { status: "PUBLISHED" } },
      });
      if (!job) throw new ActionError("Việc này không còn nhận giới thiệu.");
      if ((await db.headhuntSave.count({ where: { collaboratorId: viewer.id } })) >= COLLABORATOR_SAVED_MAX)
        throw new ActionError(`Bạn lưu tối đa ${COLLABORATOR_SAVED_MAX} việc. Bạn bỏ bớt việc cũ nhé.`);
      await db.headhuntSave.upsert({
        where: { collaboratorId_postingId: { collaboratorId: viewer.id, postingId } },
        create: { collaboratorId: viewer.id, postingId },
        update: {},
      });
    }
    revalidatePath("/app/cong-tac-vien/viec-lam");
    revalidatePath("/app/cong-tac-vien/tuyen-ho");
  });
}

/**
 * Ứng viên rút đồng ý chia sẻ với người giới thiệu (hồ sơ vẫn nộp). Luôn làm được, kể cả khi chương trình đã đóng.
 * Khoản đã chốt trước đó vẫn giữ làm chứng từ, không gắn thông tin của ứng viên. Hồ sơ tuyển hộ đang chờ duyệt thì không
 * còn gì để duyệt: chuyển ngay cho nhà tuyển dụng như hồ sơ tự nộp (trang Việc đã ứng tuyển dùng nút "Nộp trực tiếp").
 */
export async function revokeReferralAction(applicationId: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const id = idSchema.parse(applicationId);
    const privacy = await getPublishedDoc("PRIVACY");
    await db.$transaction(async (tx) => {
      const where = { applicationId: id, revokedAt: null, application: { applicantId: viewer.id } };
      const shared = await tx.referral.findFirst({ where, select: { consentHash: true } });
      const res = shared ? await tx.referral.updateMany({ where, data: { revokedAt: new Date() } }) : null;
      if (!shared || !res?.count) throw new ActionError("Hồ sơ này không còn chia sẻ với người giới thiệu.");
      await recordConsent(
        viewer.id,
        "REFERRAL_SHARE",
        false,
        privacy ? { version: privacy.version, contentHash: shared.consentHash } : null,
        tx,
        id,
      );
      await wipeReferralTrace(tx, id);
    });
    await releaseOrphanedApplications();
    await audit({ actorId: viewer.id, action: "referral.revoke", targetType: "jobApplication", targetId: id });
    revalidatePath("/app/ung-tuyen");
  }, "Đã ngừng chia sẻ với người giới thiệu.");
}
