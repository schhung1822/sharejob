import "server-only";
import type { Channel } from "@prisma/client";
import { db } from "@/lib/db";
import { phoneHash } from "@/lib/crypto";
import { getContact } from "@/server/profile/repo";
import { recordConsent } from "@/server/legal";

/** Hash của mọi địa chỉ nhận tin của người dùng theo kênh (email công việc + email đăng nhập; SĐT). */
export async function contactHashes(userId: string, channel: Channel): Promise<string[]> {
  const u = await db.user.findUnique({
    where: { id: userId },
    include: { profile: { select: { workEmailHash: true, phoneHash: true } } },
  });
  if (!u) return [];
  if (channel === "EMAIL") return [u.emailHash, u.profile?.workEmailHash].filter((x): x is string => Boolean(x));
  if (u.profile?.phoneHash) return [u.profile.phoneHash];
  const c = await getContact(userId);
  return c.phone ? [phoneHash(c.phone)] : [];
}

/** Lý do chặn do chính người dùng rút đồng ý - được gỡ khi họ đồng ý lại. */
export const USER_OPT_OUT_REASONS = ["web", "unsubscribe", "zalo"] as const;

/** Một địa chỉ email (đã băm) có nằm trong danh sách chặn không, kèm lý do và thời điểm bị chặn. */
export function emailSuppression(valueHash: string): Promise<{ reason: string; createdAt: Date } | null> {
  return db.suppression.findUnique({
    where: { channel_valueHash: { channel: "EMAIL", valueHash } },
    select: { reason: true, createdAt: true },
  });
}

/**
 * Đồng ý riêng "Gợi ý theo nhu cầu tìm việc" (MARKETING_PERSONALIZED): chiến dịch lọc theo nhu cầu tìm việc ghi nhận
 * từ Kết nối AI chỉ gửi cho người đã bật. Mặc định tắt. Mỗi thay đổi ghi ConsentRecord theo bản MARKETING hiện hành.
 */
export async function setInterestMarketingConsent(userId: string, enabled: boolean): Promise<boolean> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { interestMarketing: true } });
  if (!user) throw new Error("Không tìm thấy người dùng");
  if (user.interestMarketing === enabled) return enabled;
  const doc = await db.legalDocument.findFirst({
    where: { type: "MARKETING", status: "PUBLISHED" },
    orderBy: { publishedAt: "desc" },
  });
  await recordConsent(userId, "MARKETING_PERSONALIZED", enabled, doc);
  const updated = await db.user.update({
    where: { id: userId },
    data: { interestMarketing: enabled },
    select: { interestMarketing: true },
  });
  return updated.interestMarketing;
}

/**
 * Đổi trạng thái đồng ý nhận tin marketing. Mỗi thay đổi ghi ConsentRecord theo phiên bản
 * văn bản MARKETING hiện hành; rút đồng ý → thêm Suppression; đồng ý lại → gỡ Suppression.
 */
export async function setMarketingConsent(
  userId: string,
  next: { email?: boolean; zns?: boolean },
  reason: "web" | "unsubscribe" | "zalo" = "web",
): Promise<{ email: boolean; zns: boolean }> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error("Không tìm thấy người dùng");
  const doc = await db.legalDocument.findFirst({
    where: { type: "MARKETING", status: "PUBLISHED" },
    orderBy: { publishedAt: "desc" },
  });
  const changes: Array<{ channel: Channel; granted: boolean }> = [];
  if (next.email !== undefined && next.email !== user.marketingEmail)
    changes.push({ channel: "EMAIL", granted: next.email });
  if (next.zns !== undefined && next.zns !== user.marketingZns) changes.push({ channel: "ZNS", granted: next.zns });
  for (const ch of changes) {
    await recordConsent(userId, ch.channel === "EMAIL" ? "MARKETING_EMAIL" : "MARKETING_ZNS", ch.granted, doc);
    const hashes = await contactHashes(userId, ch.channel);
    if (ch.granted) {
      // Chỉ gỡ chặn do người dùng tự huỷ đăng ký; giữ chặn do bounce/khiếu nại/yêu cầu xoá "không liên hệ lại"
      // (địa chỉ có thể của người khác - email công việc không được xác minh).
      await db.suppression.deleteMany({
        where: { channel: ch.channel, valueHash: { in: hashes }, reason: { in: [...USER_OPT_OUT_REASONS] } },
      });
    } else {
      for (const h of hashes) {
        await db.suppression.upsert({
          where: { channel_valueHash: { channel: ch.channel, valueHash: h } },
          create: { channel: ch.channel, valueHash: h, reason },
          update: {},
        });
      }
    }
  }
  // Huỷ email khi cờ đã tắt từ trước (bấm lại link huỷ trong thư cũ, rút đồng ý lần nữa): vẫn là một lời từ chối MỚI.
  // Làm mới mốc của dòng chặn để các mục email tự chọn bật sau lần huỷ cũ (email báo việc của cộng tác viên) cũng ngừng.
  if (next.email === false && !user.marketingEmail) {
    const hashes = await contactHashes(userId, "EMAIL");
    for (const h of hashes) {
      await db.suppression.upsert({
        where: { channel_valueHash: { channel: "EMAIL", valueHash: h } },
        create: { channel: "EMAIL", valueHash: h, reason },
        update: {},
      });
    }
    // Chỉ dời mốc của dòng chặn do chính người dùng tạo; dòng chặn vì lý do khác giữ nguyên
    await db.suppression.updateMany({
      where: { channel: "EMAIL", valueHash: { in: hashes }, reason: { in: [...USER_OPT_OUT_REASONS] } },
      data: { createdAt: new Date() },
    });
  }
  const updated = await db.user.update({
    where: { id: userId },
    data: {
      ...(next.email !== undefined ? { marketingEmail: next.email } : {}),
      ...(next.zns !== undefined ? { marketingZns: next.zns } : {}),
    },
  });
  return { email: updated.marketingEmail, zns: updated.marketingZns };
}
