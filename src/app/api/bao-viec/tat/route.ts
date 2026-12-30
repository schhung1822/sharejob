import { NextResponse } from "next/server";
import { stopAlertEmailByLink } from "@/server/collaborator/job-alert-core";
import { ALERT_OFF_PAGE, verifyAlertOffToken } from "@/server/collaborator/job-alert-off";

/**
 * Tắt email báo việc một chạm (RFC 8058): hộp thư gửi POST "List-Unsubscribe=One-Click" tới địa chỉ trong header
 * List-Unsubscribe của email báo việc. GET (người bấm link, hoặc bộ quét thư mở thử) chỉ chuyển về trang xác nhận, không
 * đổi gì.
 */
export async function POST(req: Request) {
  const userId = verifyAlertOffToken(new URL(req.url).searchParams.get("t"));
  if (!userId) return NextResponse.json({ ok: false, error: "Liên kết không hợp lệ" }, { status: 400 });
  await stopAlertEmailByLink(userId);
  return NextResponse.json({ ok: true });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const target = new URL(ALERT_OFF_PAGE, url);
  const t = url.searchParams.get("t");
  if (t) target.searchParams.set("t", t);
  return NextResponse.redirect(target);
}
