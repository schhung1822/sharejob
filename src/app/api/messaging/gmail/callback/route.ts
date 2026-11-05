import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { getViewer } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { audit } from "@/server/audit";
import { readGmailConfig, writeConfig } from "@/server/messaging/channels";
import { exchangeGmailCode } from "@/server/messaging/drivers/gmail";

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = new URL("/admin/kenh-gui", url);
  const jar = await cookies();
  const raw = jar.get("gmail_oauth")?.value;
  jar.delete({ name: "gmail_oauth", path: "/api/messaging/gmail" });
  const viewer = await getViewer();
  if (!viewer?.admin || !can(viewer.admin.role, "messaging.config")) {
    return NextResponse.redirect(new URL("/admin/khong-co-quyen", url));
  }
  let saved: { state: string; channelId: string; uid: string } | null = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }
  const state = url.searchParams.get("state") ?? "";
  if (!saved || !state || !same(saved.state, state) || saved.uid !== viewer.id) {
    back.searchParams.set("loi", "state");
    return NextResponse.redirect(back);
  }
  if (url.searchParams.get("error")) {
    back.searchParams.set("loi", "huy");
    return NextResponse.redirect(back);
  }
  const code = url.searchParams.get("code");
  const ch = await db.emailChannel.findUnique({ where: { id: saved.channelId } });
  if (!code || !ch || ch.driver !== "GMAIL_OAUTH") {
    back.searchParams.set("loi", "kenh");
    return NextResponse.redirect(back);
  }
  try {
    const cfg = readGmailConfig(ch);
    const t = await exchangeGmailCode(cfg, code);
    if (!t.refreshToken) throw new Error("Google không trả refresh token");
    await db.emailChannel.update({
      where: { id: ch.id },
      data: {
        configEnc: writeConfig({
          ...cfg,
          refreshToken: t.refreshToken,
          accountEmail: t.accountEmail,
          connectedAt: new Date().toISOString(),
        }),
        lastError: null,
      },
    });
    await audit({
      actorId: viewer.id,
      action: "emailChannel.gmailConnected",
      targetType: "emailChannel",
      targetId: ch.id,
    });
    back.searchParams.set("ok", "gmail");
  } catch (e) {
    console.error("[gmail-oauth]", e instanceof Error ? e.message : e);
    back.searchParams.set("loi", "token");
  }
  return NextResponse.redirect(back);
}
