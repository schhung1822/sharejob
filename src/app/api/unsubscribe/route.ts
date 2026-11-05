import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyUnsubscribeToken } from "@/server/messaging/unsubscribe";
import { setMarketingConsent } from "@/server/messaging/consent";
import { audit } from "@/server/audit";

/**
 * Huỷ đăng ký một chạm (RFC 8058): hộp thư gửi POST "List-Unsubscribe=One-Click" tới URL trong header List-Unsubscribe.
 * GET chuyển về trang xác nhận /huy-dang-ky.
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const t = verifyUnsubscribeToken(url.searchParams.get("t"));
  if (!t) return NextResponse.json({ ok: false, error: "Liên kết không hợp lệ" }, { status: 400 });
  const user = await db.user.findUnique({ where: { id: t.userId }, select: { id: true, status: true } });
  if (user && user.status !== "DELETED") {
    await setMarketingConsent(
      user.id,
      t.channel === "ALL" ? { email: false, zns: false } : t.channel === "EMAIL" ? { email: false } : { zns: false },
      "unsubscribe",
    );
    await audit({
      actorId: user.id,
      action: "user.unsubscribe.oneClick",
      targetType: "user",
      targetId: user.id,
      meta: { channel: t.channel },
    });
  }
  return NextResponse.json({ ok: true });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const target = new URL("/huy-dang-ky", url);
  const t = url.searchParams.get("t");
  if (t) target.searchParams.set("t", t);
  return NextResponse.redirect(target);
}
