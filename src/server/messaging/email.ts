import "server-only";
import type { EmailChannel } from "@prisma/client";
import { db } from "@/lib/db";
import { redactText } from "@/lib/redact";
import { readGmailConfig, readSmtpConfig } from "./channels";
import { sendViaGmail } from "./drivers/gmail";
import { sendViaSmtp } from "./drivers/smtp";

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
};

function fromHeader(ch: EmailChannel): string {
  const name = ch.fromName.replace(/["\r\n]/g, "");
  return `"${name}" <${ch.fromEmail}>`;
}

async function sendWith(ch: EmailChannel, msg: OutgoingEmail): Promise<string> {
  if (ch.driver === "SMTP") return sendViaSmtp(readSmtpConfig(ch), fromHeader(ch), msg);
  return sendViaGmail(readGmailConfig(ch), fromHeader(ch), msg);
}

/**
 * Gửi email: thử kênh mặc định trước, lỗi thì chuyển lần lượt kênh backup (priority tăng dần).
 * `channelId` chỉ định một kênh (dùng cho nút "Kiểm tra").
 */
export async function sendEmail(
  msg: OutgoingEmail,
  opts: { channelId?: string } = {},
): Promise<{ messageId: string; channelId: string; channelName: string }> {
  const channels = await db.emailChannel.findMany({
    where: opts.channelId ? { id: opts.channelId } : { enabled: true },
    orderBy: [{ isDefault: "desc" }, { priority: "asc" }, { createdAt: "asc" }],
  });
  if (!channels.length) throw new Error("Chưa cấu hình kênh gửi email nào");
  const errors: string[] = [];
  for (const ch of channels) {
    try {
      const messageId = await sendWith(ch, msg);
      await db.emailChannel.update({ where: { id: ch.id }, data: { lastError: null } });
      return { messageId, channelId: ch.id, channelName: ch.name };
    } catch (e) {
      const err = redactText(e instanceof Error ? e.message : String(e)).slice(0, 300);
      errors.push(`${ch.name}: ${err}`);
      await db.emailChannel.update({ where: { id: ch.id }, data: { lastError: err } });
    }
  }
  throw new Error(errors.join(" | ").slice(0, 500));
}
