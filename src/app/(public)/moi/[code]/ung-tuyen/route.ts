import { NextResponse, type NextRequest } from "next/server";
import { INVITE_COOKIE, INVITE_MAX_DAYS, writeInviteCookie } from "@/lib/headhunt";
import { resumeHref } from "@/lib/resume-path";
import { hasDatabase } from "@/lib/runtime";
import { loadHeadhuntGate } from "@/server/collaborator/headhunt-gate";
import { readInvite } from "@/server/collaborator/invite";

export const dynamic = "force-dynamic";

/**
 * Nút "Ứng tuyển" của lời mời riêng: nhớ mã trong cookie httpOnly rồi tới trang nộp hồ sơ. Mã không đi tiếp trên địa chỉ
 * trang nên công cụ đo lường không thấy, và người được mời tạo CV xong quay lại vẫn còn lời mời.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const go = (location: string) =>
    new NextResponse(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });
  const invite = hasDatabase() && (await loadHeadhuntGate()).open ? await readInvite(code) : null;
  if (!invite || invite.state !== "ACTIVE") return go(`/moi/${encodeURIComponent(code)}`);
  const response = go(resumeHref(`/app/ung-tuyen/${invite.posting.slug}`));
  response.cookies.set(
    INVITE_COOKIE,
    writeInviteCookie(request.cookies.get(INVITE_COOKIE)?.value, invite.posting.slug, code),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: INVITE_MAX_DAYS * 86_400,
    },
  );
  return response;
}
