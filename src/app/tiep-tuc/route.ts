import { NextResponse, type NextRequest } from "next/server";
import { RESUME_COOKIE, RESUME_MAX_AGE, safeResumePath } from "@/lib/resume-path";
import { getAuthState } from "@/server/auth/session";

export const dynamic = "force-dynamic";

/** Chuyển tới trang cần đăng nhập; nếu chưa đăng nhập thì nhớ đích đến trong ít phút. */
export async function GET(req: NextRequest) {
  const path = safeResumePath(req.nextUrl.searchParams.get("den"));
  // Location tương đối: không phụ thuộc tên miền mà máy chủ nhìn thấy sau proxy
  const res = new NextResponse(null, { status: 303, headers: { Location: path ?? "/app" } });
  if (path && (await getAuthState()).state !== "user")
    res.cookies.set(RESUME_COOKIE, path, {
      // Trang đích tự xoá cookie bằng JavaScript nên không đặt httpOnly; giá trị chỉ là một đường dẫn nội bộ
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: RESUME_MAX_AGE,
      path: "/",
    });
  return res;
}
