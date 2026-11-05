import "server-only";
import { detachUserFromAnalytics } from "@/server/tracking/retention";
import { db } from "@/lib/db";
import { decryptOptional, emailHash, phoneHash, subjectRef } from "@/lib/crypto";
import { audit } from "@/server/audit";
import { enqueue } from "@/server/queue";
import { sendTransactional } from "@/server/messaging/transactional";

/**
 * Xoá tài khoản ứng viên.
 * - Xoá cứng User → cascade: hồ sơ, lĩnh vực/trường, JD, CV (kèm nội dung đã mã hoá), thẻ, quyền admin.
 * - Giữ lại (đã tách danh tính, userId = null, chỉ còn subjectRef): ConsentRecord, DataSubjectRequest, MessageLog, AuditLog.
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
    for (const v of values) {
      await db.suppression.upsert({
        where: { channel_valueHash: { channel: v.channel, valueHash: v.valueHash } },
        create: { ...v, reason: "erase_do_not_contact" },
        update: {},
      });
    }
  }
  await db.user.update({ where: { id: userId }, data: { status: "DELETED", deletedAt: new Date() } });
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

export async function eraseUserJob(userId: string, requestId?: string): Promise<void> {
  const user = await db.user.findUnique({ where: { id: userId }, include: { profile: true } });
  if (!user) return;
  const ref = subjectRef(userId);
  const email = decryptOptional(user.emailEnc);

  // Đảm bảo bản ghi được giữ lại đều có subjectRef trước khi cắt liên kết.
  await db.consentRecord.updateMany({ where: { userId }, data: { subjectRef: ref } });
  await db.dataSubjectRequest.updateMany({ where: { userId }, data: { subjectRef: ref } });

  // Gửi xác nhận trước khi xoá (địa chỉ truyền thẳng vì sau đó không còn dữ liệu liên hệ).
  if (email) await sendTransactional(userId, "account_deleted", {}, { toEmail: email });

  await detachUserFromAnalytics(userId);
  await db.user.delete({ where: { id: userId } });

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
