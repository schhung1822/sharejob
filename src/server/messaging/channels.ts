import "server-only";
import { z } from "zod";
import type { EmailChannel } from "@prisma/client";
import { decryptJson, encryptJson } from "@/lib/crypto";

/** Cấu hình kênh email (lưu mã hoá trong EmailChannel.configEnc). */
export const smtpConfigSchema = z.object({
  host: z.string().trim().min(1, "Nhập máy chủ SMTP").max(200),
  port: z.coerce.number().int().min(1).max(65535),
  secure: z.boolean().default(false),
  user: z.string().trim().max(200).default(""),
  pass: z.string().max(500).default(""),
});
export type SmtpConfig = z.infer<typeof smtpConfigSchema>;

export const gmailConfigSchema = z.object({
  clientId: z.string().trim().min(1, "Nhập OAuth Client ID").max(300),
  clientSecret: z.string().max(300).default(""),
  refreshToken: z.string().max(1000).optional(),
  accountEmail: z.string().max(200).optional(),
  connectedAt: z.string().optional(),
});
export type GmailConfig = z.infer<typeof gmailConfigSchema>;

export function readSmtpConfig(row: Pick<EmailChannel, "configEnc">): SmtpConfig {
  return smtpConfigSchema.parse(decryptJson(row.configEnc) ?? {});
}

export function readGmailConfig(row: Pick<EmailChannel, "configEnc">): GmailConfig {
  return gmailConfigSchema.parse(decryptJson(row.configEnc) ?? {});
}

export function writeConfig(cfg: SmtpConfig | GmailConfig): string {
  return encryptJson(cfg);
}

/** Thông tin hiển thị an toàn (không lộ mật khẩu/secret). */
export function describeChannel(row: EmailChannel): { summary: string; connected: boolean; hasSecret: boolean } {
  try {
    if (row.driver === "SMTP") {
      const c = readSmtpConfig(row);
      return {
        summary: `${c.host}:${c.port}${c.secure ? " · SSL" : ""}${c.user ? ` · ${c.user}` : ""}`,
        connected: true,
        hasSecret: Boolean(c.pass),
      };
    }
    const g = readGmailConfig(row);
    return {
      summary: g.accountEmail ? `Gmail API · ${g.accountEmail}` : "Gmail API · chưa kết nối",
      connected: Boolean(g.refreshToken),
      hasSecret: Boolean(g.clientSecret),
    };
  } catch {
    return { summary: "Cấu hình lỗi", connected: false, hasSecret: false };
  }
}

export function maskSecret(s: string | null | undefined): string {
  if (!s) return "";
  return s.length <= 6 ? "••••" : `••••${s.slice(-4)}`;
}
