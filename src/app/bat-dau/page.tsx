import { redirect } from "next/navigation";
import { getAuthState, getViewer } from "@/server/auth/session";
import { touchLogin } from "@/server/auth/login";

export const dynamic = "force-dynamic";

/** Điểm điều hướng sau đăng nhập (trang, không phải route handler, để router client đi theo redirect). */
export default async function AfterLoginPage() {
  const st = await getAuthState();
  if (st.state === "anonymous") redirect("/dang-nhap");
  if (st.state === "locked") redirect("/dang-nhap?error=locked");
  if (st.state === "pending") redirect("/dang-ky/hoan-tat");
  const viewer = await getViewer();
  if (!viewer) redirect("/dang-nhap");
  await touchLogin(viewer.id, viewer.email);
  redirect(viewer.admin || (await isNowAdmin(viewer.id)) ? "/admin" : "/app");
}

async function isNowAdmin(userId: string) {
  const { db } = await import("@/lib/db");
  return Boolean(await db.adminMember.findUnique({ where: { userId }, select: { id: true } }));
}
