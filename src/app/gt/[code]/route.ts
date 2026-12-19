import { NextResponse, type NextRequest } from "next/server";
import { LINK_CODE_RE, REFERRAL_COOKIE } from "@/lib/collaborator";
import { clientIp } from "@/lib/client-ip";
import { hmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";
import { getViewer } from "@/server/auth/session";
import { loadCollaboratorGate } from "@/server/collaborator/gate";
import { writeReferralCookie } from "@/server/collaborator/referral";
import { appBaseUrl } from "@/server/mcp/url";
import { hitRateLimit } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Link giới thiệu ngắn: /gt/<mã> → nhớ mã cho đúng tin đó rồi chuyển tới trang tin. Chỉ đếm lượt bấm (mỗi địa chỉ một
 * lần một ngày, không lưu địa chỉ); lượt bấm của chính người tạo link không tính. Mã sai thì về danh sách việc làm.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const base = await appBaseUrl();
  const fallback = NextResponse.redirect(new URL("/viec-lam", base));
  if (!hasDatabase() || !LINK_CODE_RE.test(code)) return fallback;
  const link = await db.referralLink.findUnique({
    where: { code },
    select: { id: true, collaboratorId: true, posting: { select: { slug: true } } },
  });
  if (!link) return fallback;

  const response = NextResponse.redirect(new URL(`/viec-lam/${link.posting.slug}`, base));
  response.headers.set("Cache-Control", "no-store");
  const gate = await loadCollaboratorGate();
  if (!gate.open) return response;

  response.cookies.set(
    REFERRAL_COOKIE,
    writeReferralCookie(request.cookies.get(REFERRAL_COOKIE)?.value, link.posting.slug, code, gate.cfg.attributionDays),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: base.startsWith("https://"),
      path: "/",
      maxAge: gate.cfg.attributionDays * 86_400,
    },
  );
  const viewer = await getViewer();
  if (viewer?.id !== link.collaboratorId) {
    const ip = clientIp(request.headers) ?? "unknown";
    const once = await hitRateLimit(`ref-click:${link.id}:${hmac(ip)}`, "day", 1);
    if (once.ok) await db.referralLink.update({ where: { id: link.id }, data: { clicks: { increment: 1 } } });
  }
  return response;
}
