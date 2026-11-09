import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { randomToken } from "@/lib/crypto";
import { getViewer } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { pkcePair, zaloPermissionUrl } from "@/server/messaging/zns";

/** Uỷ quyền Zalo OA (OAuth v4 + PKCE) để lấy access/refresh token. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const viewer = await getViewer();
  if (!viewer?.admin || !can(viewer.admin.role, "messaging.config")) {
    return NextResponse.redirect(new URL("/admin/khong-co-quyen", url));
  }
  const oa = await db.zaloOa.findUnique({ where: { id: url.searchParams.get("oa") ?? "" } });
  if (!oa) {
    const back = new URL("/admin/kenh-gui", url);
    back.searchParams.set("loi", "oa");
    return NextResponse.redirect(back);
  }
  const { verifier, challenge } = pkcePair();
  const state = randomToken(24);
  const jar = await cookies();
  jar.set("zalo_oauth", JSON.stringify({ state, verifier, oaId: oa.id, uid: viewer.id }), {
    httpOnly: true,
    secure: url.protocol === "https:",
    sameSite: "lax",
    path: "/api/zalo",
    maxAge: 600,
  });
  return NextResponse.redirect(await zaloPermissionUrl(oa.appId, challenge, state));
}
