import "server-only";
import type { VerificationChannel } from "@prisma/client";
import { db } from "@/lib/db";
import { ActionError } from "@/lib/action";
import { redactText } from "@/lib/redact";
import { formatNumber } from "@/lib/format";
import { deliver, loadTemplate } from "@/server/messaging/send";
import { otpTarget } from "./otp";
import { otpTemplateProblem } from "./template-check";

/**
 * Gửi OTP ĐỒNG BỘ - không qua hàng đợi để mã không nằm trong Redis.
 * MessageLog chỉ có templateKey, hash người nhận, trạng thái; KHÔNG có mã.
 */

export const OTP_TEMPLATE_KEYS: Record<VerificationChannel, string> = {
  EMAIL: "email_otp",
  ZNS: "phone_otp",
};

const NOT_CONFIGURED: Record<VerificationChannel, string> = {
  EMAIL: "Hệ thống chưa cấu hình gửi mã qua email. Bạn thử lại sau hoặc liên hệ hỗ trợ.",
  ZNS: "Hệ thống chưa cấu hình gửi mã qua Zalo. Bạn thử lại sau hoặc liên hệ hỗ trợ.",
};

const SEND_FAILED: Record<VerificationChannel, string> = {
  EMAIL: "Không gửi được mã tới email của bạn. Bạn thử lại sau ít phút nhé.",
  ZNS: "Không gửi được mã qua Zalo. Bạn kiểm tra số điện thoại đã dùng Zalo chưa rồi thử lại nhé.",
};

function isDev() {
  return process.env.NODE_ENV !== "production";
}

/** Chỉ môi trường dev: in mã ra console server để test khi chưa cấu hình kênh gửi. */
function devPrint(channel: VerificationChannel, code: string) {
  console.info(`[otp:dev] ${channel} ${code}`);
}

export async function deliverOtp(input: {
  userId: string;
  channel: VerificationChannel;
  target: string;
  code: string;
  ttlMinutes: number;
}): Promise<void> {
  const key = OTP_TEMPLATE_KEYS[input.channel];
  const template = await loadTemplate({ key });
  const { value, hash } = otpTarget(input.channel, input.target);
  const problem = otpTemplateProblem(template, input.channel);
  if (problem || !template) {
    // Lý do cho admin (Admin › Nhật ký gửi tin + log server) - không có SĐT/email/mã.
    console.warn(`[otp] mẫu "${key}" chưa dùng được: ${problem}`);
    await db.messageLog.create({
      data: {
        userId: input.userId,
        channel: input.channel,
        purpose: "TRANSACTIONAL",
        templateKey: key,
        toHash: hash,
        status: "failed",
        error: problem,
      },
    });
    if (isDev()) return devPrint(input.channel, input.code);
    throw new ActionError(NOT_CONFIGURED[input.channel]);
  }

  // Tin GIAO DỊCH: không xét đồng ý marketing hay danh sách Suppression (deliver() không kiểm tra - chỉ job
  // marketing mới kiểm tra), nên người đã huỷ nhận tin quảng cáo vẫn nhận được mã xác minh.
  const log = await db.messageLog.create({
    data: {
      userId: input.userId,
      channel: input.channel,
      purpose: "TRANSACTIONAL",
      templateKey: key,
      toHash: hash,
      status: "queued",
    },
    select: { id: true },
  });

  try {
    const r = await deliver({
      template,
      userId: null,
      purpose: "TRANSACTIONAL",
      vars: { otp: input.code, otpMinutes: formatNumber(input.ttlMinutes) },
      to: input.channel === "EMAIL" ? { email: value } : { phone: value },
      trackingId: log.id,
    });
    await db.messageLog.update({
      where: { id: log.id },
      data: { status: "sent", providerMsgId: r.providerMsgId, sentAt: new Date() },
    });
  } catch (e) {
    // Thông báo lỗi nhà cung cấp có thể chứa SĐT/email → redact; mã OTP không nằm trong lỗi.
    const raw = (e instanceof Error ? e.message : String(e)).split(input.code).join("******");
    const error = redactText(raw).slice(0, 500);
    await db.messageLog.update({ where: { id: log.id }, data: { status: "failed", error } });
    if (isDev()) return devPrint(input.channel, input.code);
    throw new ActionError(SEND_FAILED[input.channel]);
  }
}
