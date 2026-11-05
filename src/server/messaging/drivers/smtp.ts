import "server-only";
import nodemailer from "nodemailer";
import type { SmtpConfig } from "../channels";
import type { OutgoingEmail } from "../email";

export async function sendViaSmtp(cfg: SmtpConfig, from: string, msg: OutgoingEmail): Promise<string> {
  const transport = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });
  try {
    const info = await transport.sendMail({
      from,
      to: msg.to,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      headers: msg.headers,
    });
    return String(info.messageId ?? "");
  } finally {
    transport.close();
  }
}
