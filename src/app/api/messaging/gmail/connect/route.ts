import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { randomToken } from "@/lib/crypto";
import { getViewer } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { readGmailConfig } from "@/server/messaging/channels";
import { gmailAuthUrl } from "@/server/messaging/drivers/gmail";

/** Bắt đầu kết nối tài khoản Google cho kênh Gmail OAuth (scope gmail.send). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = new URL("/admin/kenh-gui", url);
  const viewer = await getViewer();
  if (!viewer?.admin || !can(viewer.admin.role, "messaging.config")) {
    return NextResponse.redirect(new URL("/admin/khong-co-quyen", url));
  }
  const channelId = url.searchParams.get("channel") ?? "";
  const ch = await db.emailChannel.findUnique({ where: { id: channelId } });
  if (!ch || ch.driver !== "GMAIL_OAUTH") {
    back.searchParams.set("loi", "kenh");
    return NextResponse.redirect(back);
  }
  const cfg = readGmailConfig(ch);
  const state = randomToken(24);
  const jar = await cookies();
  jar.set("gmail_oauth", JSON.stringify({ state, channelId: ch.id, uid: viewer.id }), {
    httpOnly: true,
    secure: url.protocol === "https:",
    sameSite: "lax",
    path: "/api/messaging/gmail",
    maxAge: 600,
  });
  return NextResponse.redirect(await gmailAuthUrl(cfg.clientId, state));
}
