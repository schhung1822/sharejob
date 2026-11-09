import "server-only";
import nodemailer from "nodemailer";
import { appBaseUrl } from "@/server/mcp/url";
import type { GmailConfig } from "../channels";
import type { OutgoingEmail } from "../email";

/** Gmail API: scope tối thiểu gmail.send (+ openid email để biết tài khoản đã kết nối). */
export const GMAIL_SCOPES = ["https://www.googleapis.com/auth/gmail.send", "openid", "email"];

export async function gmailRedirectUri(): Promise<string> {
  return `${(await appBaseUrl()) || "http://localhost:3000"}/api/messaging/gmail/callback`;
}

export async function gmailAuthUrl(clientId: string, state: string): Promise<string> {
  const p = new URLSearchParams({
    client_id: clientId,
    redirect_uri: await gmailRedirectUri(),
    response_type: "code",
    scope: GMAIL_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`;
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body).toString(),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    id_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !json.access_token) {
    throw new Error(`Google OAuth lỗi: ${json.error_description ?? json.error ?? res.status}`);
  }
  return json;
}

export async function exchangeGmailCode(cfg: Pick<GmailConfig, "clientId" | "clientSecret">, code: string) {
  const t = await tokenRequest({
    code,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: await gmailRedirectUri(),
    grant_type: "authorization_code",
  });
  let accountEmail: string | undefined;
  if (t.id_token) {
    try {
      const payload = JSON.parse(Buffer.from(t.id_token.split(".")[1] ?? "", "base64url").toString("utf8")) as {
        email?: string;
      };
      accountEmail = payload.email;
    } catch {
      accountEmail = undefined;
    }
  }
  return { refreshToken: t.refresh_token, accountEmail };
}

async function accessToken(cfg: GmailConfig): Promise<string> {
  if (!cfg.refreshToken) throw new Error("Kênh Gmail chưa được kết nối tài khoản Google");
  const t = await tokenRequest({
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    refresh_token: cfg.refreshToken,
    grant_type: "refresh_token",
  });
  return t.access_token as string;
}

/** Dựng thư RFC 2822 bằng nodemailer (stream transport) rồi gửi qua users.messages.send. */
export async function sendViaGmail(cfg: GmailConfig, from: string, msg: OutgoingEmail): Promise<string> {
  const composer = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "windows" });
  const built = await composer.sendMail({
    from,
    to: msg.to,
    subject: msg.subject,
    html: msg.html,
    text: msg.text,
    headers: msg.headers,
  });
  const raw = Buffer.isBuffer(built.message) ? built.message : Buffer.from(String(built.message));
  const token = await accessToken(cfg);
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ raw: raw.toString("base64url") }),
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!res.ok) throw new Error(`Gmail API lỗi (${res.status}): ${json.error?.message ?? "không rõ"}`);
  return json.id ?? "";
}
