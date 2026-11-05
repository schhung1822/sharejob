import { NextResponse } from "next/server";
import { getAuthState, getViewer } from "@/server/auth/session";
import { touchLogin } from "@/server/auth/login";

/** Điểm điều hướng sau đăng nhập. */
export async function GET(req: Request) {
  const base = new URL(req.url);
  const st = await getAuthState();
  if (st.state === "anonymous") return NextResponse.redirect(new URL("/dang-nhap", base));
  if (st.state === "locked") return NextResponse.redirect(new URL("/dang-nhap?error=locked", base));
  if (st.state === "pending") return NextResponse.redirect(new URL("/dang-ky/hoan-tat", base));
  const viewer = await getViewer();
  if (!viewer) return NextResponse.redirect(new URL("/dang-nhap", base));
  await touchLogin(viewer.id, viewer.email);
  const fresh = await getViewer();
  return NextResponse.redirect(new URL(fresh?.admin ? "/admin" : "/app", base));
}
