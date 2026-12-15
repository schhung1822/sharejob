import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { preferredHome } from "@/lib/account-role";
import { RESUME_COOKIE, safeResumePath } from "@/lib/resume-path";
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
  // Đang dở một việc (tạo CV theo tin, đăng tin) trước khi đăng nhập thì quay lại đó
  const resume = safeResumePath((await cookies()).get(RESUME_COOKIE)?.value);
  if (resume) redirect(resume);
  if (viewer.admin || (await isNowAdmin(viewer.id))) redirect("/admin");
  redirect(preferredHome(viewer.roles, viewer.activeRole) ?? "/chon-vai-tro");
}

async function isNowAdmin(userId: string) {
  const { db } = await import("@/lib/db");
  return Boolean(await db.adminMember.findUnique({ where: { userId }, select: { id: true } }));
}
