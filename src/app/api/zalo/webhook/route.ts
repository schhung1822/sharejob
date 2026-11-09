import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { verifyZaloSignature } from "@/server/messaging/zns";
import { setMarketingConsent } from "@/server/messaging/consent";

/**
 * Webhook Zalo OA.
 * - Xác thực chữ ký X-ZEvent-Signature với secret của OA (app_id trong payload).
 * - user_received_message (ZNS): cập nhật MessageLog theo msg_id → delivered.
 * - Sự kiện từ chối/chặn nhận tin: rút đồng ý ZNS marketing + Suppression cho người nhận tương ứng.
 * Không lưu nội dung payload.
 */
type ZaloEvent = {
  app_id?: string;
  event_name?: string;
  timestamp?: string | number;
  message?: { msg_id?: string; tracking_id?: string };
  msg_id?: string;
  tracking_id?: string;
};

const REJECT_EVENTS = /reject|block|unfollow|refuse|opt_out|optout/i;

const MAX_BYTES = 200_000;

export async function POST(req: Request) {
  // Chặn body lớn trước khi đọc vào bộ nhớ (endpoint công khai, chưa xác thực chữ ký).
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES)
    return NextResponse.json({ ok: false }, { status: 413 });
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return NextResponse.json({ ok: false }, { status: 413 });
  let ev: ZaloEvent;
  try {
    ev = JSON.parse(raw) as ZaloEvent;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const oa = ev.app_id ? await db.zaloOa.findFirst({ where: { appId: String(ev.app_id) } }) : null;
  if (!oa) return NextResponse.json({ ok: false, error: "unknown app" }, { status: 401 });
  const valid = verifyZaloSignature({
    header: req.headers.get("x-zevent-signature"),
    appId: oa.appId,
    rawBody: raw,
    timestamp: String(ev.timestamp ?? ""),
    // Zalo ký webhook bằng "OA Secret Key" (mục Webhook); bản cũ chưa nhập thì thử Secret key của ứng dụng
    secret: decrypt(oa.webhookSecretEnc ?? oa.secretKeyEnc),
  });
  if (!valid) return NextResponse.json({ ok: false, error: "bad signature" }, { status: 401 });

  const msgId = ev.message?.msg_id ?? ev.msg_id;
  const trackingId = ev.message?.tracking_id ?? ev.tracking_id;
  const log = msgId
    ? await db.messageLog.findFirst({ where: { providerMsgId: String(msgId), channel: "ZNS" } })
    : trackingId
      ? await db.messageLog.findUnique({ where: { id: String(trackingId) } })
      : null;
  const name = ev.event_name ?? "";

  if (log && name === "user_received_message") {
    await db.messageLog.update({ where: { id: log.id }, data: { status: "delivered" } });
  } else if (log?.userId && REJECT_EVENTS.test(name)) {
    await setMarketingConsent(log.userId, { zns: false }, "zalo");
  }
  return NextResponse.json({ ok: true });
}
