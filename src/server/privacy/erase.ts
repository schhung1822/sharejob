import "server-only";
import type { ConsentType } from "@prisma/client";
import { detachUserFromAnalytics } from "@/server/tracking/retention";
import { db } from "@/lib/db";
import { decryptOptional, emailHash, phoneHash, subjectRef } from "@/lib/crypto";
import { audit } from "@/server/audit";
import { enqueue, redisConnection } from "@/server/queue";
import { sendTransactional } from "@/server/messaging/transactional";
import { releaseOrphanedApplications } from "@/server/collaborator/release";
import { invalidateKeyCache } from "@/server/mcp/keys";
import { notifyEmployerOfWithdrawal, postingsWithOpenedApplications } from "@/server/jobapply/notify";

/**
 * Xoá tài khoản ứng viên.
 * - Xoá cứng User → cascade: hồ sơ, lĩnh vực/trường, JD, CV (kèm nội dung đã mã hoá), thẻ, quyền admin, công ty và
 *   tin tuyển dụng đã đăng (kèm logo, email nhận hồ sơ đã mã hoá), hồ sơ ứng tuyển đã nộp qua sharejob.vn (kèm bản PDF
 *   mã hoá của CV đã gửi: User → JobApplication → JobApplicationFile, ON DELETE CASCADE cả hai đầu) và, vì tin bị xoá,
 *   cả hồ sơ mà các ứng viên khác đã nộp cho những tin đó (JobPosting → JobApplication). Nhật ký doanh nghiệp mở/tải CV
 *   (JobApplicationAccess) xoá theo hồ sơ. Doanh nghiệp đã mở CV của người bị xoá được email nhắc xoá bản đã tải.
 * - Giữ lại (đã tách danh tính, userId = null, chỉ còn subjectRef): ConsentRecord, DataSubjectRequest, MessageLog, AuditLog
 *   (targetId user → subjectRef). Xoá: ContentFeedback (văn bản tự do). AnalyticsEvent bỏ userId.
 * - Không có file trên đĩa: PDF được dựng lại khi tải, nên xoá DB là đủ. Bản sao lưu hết hạn theo chu kỳ.
 */

export class EraseBlocked extends Error {}

/** Đánh dấu xoá ngay (khoá phiên đăng nhập) rồi xếp job xoá cứng. */
export async function scheduleErase(
  userId: string,
  opts: { requestId?: string; doNotContact?: boolean; actorId?: string | null; reason?: string },
) {
  const user = await db.user.findUnique({ where: { id: userId }, include: { admin: true, profile: true } });
  if (!user) return;
  if (user.admin?.role === "OWNER") {
    const owners = await db.adminMember.count({ where: { role: "OWNER" } });
    if (owners <= 1) throw new EraseBlocked("Không thể xoá chủ sở hữu duy nhất của hệ thống.");
  }
  if (opts.doNotContact) {
    const values: Array<{ channel: "EMAIL" | "ZNS"; valueHash: string }> = [
      { channel: "EMAIL", valueHash: user.emailHash },
    ];
    const workEmail = decryptOptional(user.profile?.workEmailEnc);
    if (workEmail) values.push({ channel: "EMAIL", valueHash: emailHash(workEmail) });
    const phone = decryptOptional(user.profile?.phoneEnc);
    if (phone) values.push({ channel: "ZNS", valueHash: phoneHash(phone) });
    if (user.verifiedPhoneHash && user.verifiedPhoneHash !== values.find((v) => v.channel === "ZNS")?.valueHash)
      values.push({ channel: "ZNS", valueHash: user.verifiedPhoneHash });
    for (const v of values) {
      await db.suppression.upsert({
        where: { channel_valueHash: { channel: v.channel, valueHash: v.valueHash } },
        create: { ...v, reason: "erase_do_not_contact" },
        update: {},
      });
    }
  }
  const now = new Date();
  // Dữ liệu CCCD (số, mã băm của chủ hộ; họ tên và số của cộng tác viên) xoá NGAY khi lên lịch xoá, không chờ job xoá
  // cứng: tài khoản đã khoá nhưng job có thể chậm hoặc lỗi, mà số giấy tờ không được nằm lại chờ hàng đợi. Mỗi loại có dữ
  // liệu được ghi một bản rút đồng ý kênh "system" (bằng chứng không dừng ở "đã đồng ý").
  const heldHouseholds = await db.employer.findMany({
    where: {
      ownerId: userId,
      OR: [
        { idNumberEnc: { not: null } },
        { idHash: { not: null } },
        { idSubmittedAt: { not: null } },
        { idCheckedAt: { not: null } },
      ],
    },
    select: { id: true },
  });
  // Trang giới thiệu công ty: gỡ khỏi web và xoá ngay cả chữ lẫn ảnh
  const companyPages = await db.companyProfile.findMany({
    where: { employer: { ownerId: userId }, submittedAt: { not: null } },
    select: { employerId: true },
  });
  const heldCollaborator = await db.collaboratorIdentity.findUnique({ where: { userId }, select: { userId: true } });
  const joinedProgram = await db.collaborator.findUnique({ where: { userId }, select: { userId: true } });
  // Tài khoản ngân hàng nhận hoa hồng: xoá ngay như số giấy tờ, yêu cầu rút đang chờ bị huỷ (không còn nơi nhận)
  const heldPayee = await db.collaboratorPayee.findUnique({ where: { userId }, select: { userId: true } });
  // Email báo việc mới (cộng tác viên tự bật): xoá tiêu chí theo dõi ngay và ghi bản rút đồng ý
  const emailAlert = await db.collaboratorJobAlert.findFirst({
    where: { collaboratorId: userId, email: true },
    select: { consentHash: true },
  });
  // Kho ứng viên: ra khỏi kho ngay (không chờ job xoá cứng) và ghi bản rút đồng ý
  const inPool = await db.talentPoolEntry.findUnique({ where: { userId }, select: { consentHash: true } });
  const withdrawals: Array<{ type: ConsentType; refId: string; contentHash?: string | null }> = [
    ...(inPool ? [{ type: "TALENT_POOL" as const, refId: "talent-pool", contentHash: inPool.consentHash }] : []),
    ...(joinedProgram ? [{ type: "COLLABORATOR_PROGRAM" as const, refId: "program" }] : []),
    // Nối với câu đã đồng ý bằng mã băm, như mọi bản rút khác của mục này
    ...(emailAlert
      ? [{ type: "COLLABORATOR_JOB_ALERT" as const, refId: "job-alert", contentHash: emailAlert.consentHash }]
      : []),
    ...heldHouseholds.map((e) => ({ type: "HOUSEHOLD_ID" as const, refId: e.id })),
    ...companyPages.map((p) => ({ type: "COMPANY_PAGE_PUBLIC" as const, refId: p.employerId })),
    ...(heldCollaborator ? [{ type: "COLLABORATOR_ID" as const, refId: "collaborator" }] : []),
    ...(heldPayee ? [{ type: "COLLABORATOR_PAYEE" as const, refId: "payee" }] : []),
  ];
  // Khoá MCP ngừng hoạt động ngay (không chờ job xoá cứng); bỏ SĐT đã xác minh để số được dùng lại.
  // Nhu cầu tìm việc (JobInterest) xoá ngay - job xoá cứng còn cascade theo User.
  await db.$transaction([
    db.mcpKey.updateMany({
      where: { userId, status: { not: "REVOKED" } },
      data: { status: "REVOKED", statusChangedBy: "system", statusReason: "Tài khoản bị xoá", statusChangedAt: now },
    }),
    db.jobInterest.deleteMany({ where: { userId } }),
    // Việc đã lưu xoá ngay cùng tài khoản (Chính sách bảo mật mục 7)
    db.savedJob.deleteMany({ where: { userId } }),
    db.talentPoolEntry.deleteMany({ where: { userId } }),
    // Ảnh đại diện tự tải lên và địa chỉ ảnh Google xoá ngay, không chờ job xoá cứng
    db.userAvatar.deleteMany({ where: { userId } }),
    db.headhuntSave.deleteMany({ where: { collaboratorId: userId } }),
    db.collaboratorJobAlert.deleteMany({ where: { collaboratorId: userId } }),
    db.collaborator.updateMany({ where: { userId }, data: { heldTier: null, belowSince: null } }),
    db.companyProfile.deleteMany({ where: { employer: { ownerId: userId } } }),
    db.employer.updateMany({
      where: { ownerId: userId },
      data: { idNumberEnc: null, idHash: null, idSubmittedAt: null, idCheckedAt: null, idExpiresAt: null },
    }),
    db.collaboratorIdentity.deleteMany({ where: { userId } }),
    db.placementMilestone.updateMany({
      where: { withdrawal: { collaboratorId: userId, status: "PENDING" }, paidAt: null },
      data: { withdrawalId: null },
    }),
    db.withdrawal.updateMany({
      where: { collaboratorId: userId, status: "PENDING" },
      data: { status: "CANCELLED", decidedAt: now },
    }),
    // Chứng từ đã chi được giữ (ẩn danh khi xoá cứng) nhưng không còn gợi ý ngân hàng và bốn số cuối
    db.withdrawal.updateMany({ where: { collaboratorId: userId }, data: { payeeHint: null } }),
    // Khoản hoa hồng của người từng giới thiệu tài khoản này vẫn giữ, không còn mã băm trỏ về đây
    db.placement.updateMany({ where: { candidateRef: subjectRef(userId) }, data: { candidateRef: null } }),
    db.collaboratorPayee.deleteMany({ where: { userId } }),
    db.consentRecord.createMany({
      data: withdrawals.map((w) => ({
        userId,
        subjectRef: subjectRef(userId),
        type: w.type,
        granted: false,
        refId: w.refId,
        ...(w.contentHash ? { contentHash: w.contentHash } : {}),
        channel: "system",
      })),
    }),
    db.user.update({
      where: { id: userId },
      data: {
        status: "DELETED",
        deletedAt: now,
        phoneVerifiedAt: null,
        verifiedPhoneEnc: null,
        verifiedPhoneHash: null,
        jobSeekingAt: null,
        grantedRoles: [],
        imageUrl: null,
        avatarAt: null,
      },
    }),
  ]);
  await invalidateKeyCache({ userId });
  await audit({
    actorId: opts.actorId ?? null,
    actorLabel: opts.actorId ? undefined : "self",
    action: "privacy.erase.scheduled",
    targetType: "user",
    targetId: userId,
    meta: { requestId: opts.requestId ?? null, doNotContact: Boolean(opts.doNotContact), reason: opts.reason ?? null },
  });
  await enqueue("privacy.erase", { userId, requestId: opts.requestId });
}

/** Xoá dữ liệu MCP tạm trong Redis (đếm IP theo ngày, bộ đếm hạn mức) của các khoá thuộc user. Dùng SCAN, không KEYS. */
async function purgeMcpRedis(keyIds: string[]) {
  const redis = redisConnection();
  if (!redis || keyIds.length === 0) return;
  const patterns = keyIds.flatMap((id) => [`mcp:ips:${id}:*`, `mcp:rl:*:${id}:*`]);
  for (const match of patterns) {
    try {
      let cursor = "0";
      do {
        const [next, found] = await redis.scan(cursor, "MATCH", match, "COUNT", 200);
        cursor = next;
        if (found.length) await redis.del(...found);
      } while (cursor !== "0");
    } catch {
      /* Redis lỗi: dữ liệu tạm vẫn tự hết hạn (TTL) - không chặn việc xoá tài khoản */
    }
  }
}

export async function eraseUserJob(userId: string, requestId?: string): Promise<void> {
  const user = await db.user.findUnique({ where: { id: userId }, include: { profile: true } });
  if (!user) return;
  const ref = subjectRef(userId);
  const email = decryptOptional(user.emailEnc);

  // Đảm bảo bản ghi được giữ lại đều có subjectRef trước khi cắt liên kết.
  await db.consentRecord.updateMany({ where: { userId }, data: { subjectRef: ref } });
  await db.dataSubjectRequest.updateMany({ where: { userId }, data: { subjectRef: ref } });

  // Gửi xác nhận trước khi xoá (địa chỉ truyền thẳng vì sau đó không còn dữ liệu liên hệ).
  // Job có thể chạy lại (retry) sau khi đã gửi - không gửi trùng.
  const notified = await db.messageLog.findFirst({
    where: { userId, templateKey: "account_deleted" },
    select: { id: true },
  });
  if (email && !notified) await sendTransactional(userId, "account_deleted", {}, { toEmail: email });

  await detachUserFromAnalytics(userId);
  // Phản hồi nội dung là văn bản tự do người dùng viết (có thể chứa dữ liệu cá nhân) - FK chỉ SetNull nên xoá tay.
  await db.contentFeedback.deleteMany({ where: { userId } });
  // Nhật ký kiểm toán giữ lại nhưng thay userId (đối tượng) bằng pseudonym.
  await db.auditLog.updateMany({
    where: { targetType: "user", targetId: userId },
    data: { targetType: "subject", targetId: ref },
  });
  const mcpKeys = await db.mcpKey.findMany({ where: { userId }, select: { id: true } });
  await invalidateKeyCache({ userId });
  await purgeMcpRedis(mcpKeys.map((k) => k.id));
  // Doanh nghiệp đã mở xem hoặc tải CV của người này thì sau khi xoá phải được nhắc xoá bản đã tải (Điều khoản mục 4b.7).
  // Lấy danh sách tin TRƯỚC khi xoá (hồ sơ bị xoá theo tài khoản), gửi SAU khi xoá xong.
  const openedBy = await postingsWithOpenedApplications(userId);
  await db.user.delete({ where: { id: userId } });
  // Người bị xoá là cộng tác viên: hồ sơ tuyển hộ đang chờ duyệt của họ không còn người giới thiệu thì chuyển đi luôn
  await releaseOrphanedApplications();
  for (const n of openedBy) await notifyEmployerOfWithdrawal(n.postingId, n.applicationId);

  if (requestId) {
    await db.dataSubjectRequest.updateMany({
      where: { id: requestId, status: { notIn: ["COMPLETED", "REJECTED"] } },
      data: { status: "COMPLETED", completedAt: new Date(), resolutionNote: "Đã xoá toàn bộ dữ liệu tài khoản" },
    });
  }
  await audit({
    actorLabel: "system",
    action: "privacy.erase.done",
    targetType: "subject",
    targetId: ref,
    meta: { requestId },
  });
}
