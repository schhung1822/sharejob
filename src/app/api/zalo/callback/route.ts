import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { getViewer } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { audit } from "@/server/audit";
import { exchangeZaloCode } from "@/server/messaging/zns";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = new URL("/admin/kenh-gui", url);
  const jar = await cookies();
  const raw = jar.get("zalo_oauth")?.value;
  jar.delete({ name: "zalo_oauth", path: "/api/zalo" });
  const viewer = await getViewer();
  if (!viewer?.admin || !can(viewer.admin.role, "messaging.config")) {
    return NextResponse.redirect(new URL("/admin/khong-co-quyen", url));
  }
  let saved: { state: string; verifier: string; oaId: string; uid: string } | null = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }
  const code = url.searchParams.get("code");
  if (!saved || saved.uid !== viewer.id || url.searchParams.get("state") !== saved.state || !code) {
    back.searchParams.set("loi", "state");
    return NextResponse.redirect(back);
  }
  const oa = await db.zaloOa.findUnique({ where: { id: saved.oaId } });
  if (!oa) {
    back.searchParams.set("loi", "oa");
    return NextResponse.redirect(back);
  }
  try {
    await exchangeZaloCode(oa, code, saved.verifier);
    const oaId = url.searchParams.get("oa_id");
    if (oaId) await db.zaloOa.update({ where: { id: oa.id }, data: { oaId } });
    await audit({ actorId: viewer.id, action: "zaloOa.connected", targetType: "zaloOa", targetId: oa.id });
    back.searchParams.set("ok", "zalo");
  } catch (e) {
    console.error("[zalo-oauth]", e instanceof Error ? e.message : e);
    back.searchParams.set("loi", "token");
  }
  return NextResponse.redirect(back);
}
