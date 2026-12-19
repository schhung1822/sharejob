"use server";

import { headers } from "next/headers";
import { ActionError, runAction } from "@/lib/action";
import { clientIp } from "@/lib/client-ip";
import { encrypt, encryptJson, hmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { addDays, formatNumber } from "@/lib/format";
import { ORDER_LIMITS, ORDER_PLAN_LABELS, orderMinHeads, serviceOrderSchema } from "@/lib/service-order";
import { requestMeta } from "@/server/audit";
import { getJobCatalog } from "@/server/jobboard";
import { hashContent } from "@/server/legal";
import { appBaseUrl } from "@/server/mcp/url";
import { sendEmail } from "@/server/messaging/email";
import { loadOrderGate } from "@/server/orders/gate";
import { hitRateLimit, refundRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";

const DONE = "Đã nhận đơn. Chúng tôi sẽ liên hệ với bạn.";

/**
 * Ai cũng gửi được (không cần đăng nhập). Lưu đơn (thông tin liên hệ mã hoá) cùng bằng chứng đồng ý, rồi báo email hỗ
 * trợ - email chỉ có nhóm, số người, tỉnh/thành và link quản trị, không mang thông tin liên hệ.
 */
export async function submitServiceOrderAction(input: unknown) {
  return runAction(async () => {
    const value = serviceOrderSchema.parse(input);
    // Bot điền ô ẩn: trả như thành công để nó không dò được, nhưng không lưu gì
    if (value.website) return null;
    const gate = await loadOrderGate();
    if (!gate.open) throw new ActionError("Form đặt đơn đang đóng. Bạn liên hệ chúng tôi qua Zalo hoặc email nhé.");
    if (value.consentText !== gate.consentText)
      throw new ActionError("Nội dung đồng ý vừa được cập nhật. Bạn tải lại trang rồi gửi lại nhé.");
    const min = orderMinHeads(value.plan, { workerMinHeads: gate.minHeads.worker, technicianMinHeads: gate.minHeads.technician });
    if (value.headcount < min) {
      const message = `${ORDER_PLAN_LABELS[value.plan]}: đơn tối thiểu ${formatNumber(min)} người.`;
      throw new ActionError(message, { headcount: message });
    }
    const province = (await getJobCatalog()).provinces.find((p) => p.slug === value.provinceSlug && !p.isRemote);
    if (!province) throw new ActionError("Chọn lại tỉnh/thành nhé.", { provinceSlug: "Chọn tỉnh/thành." });

    const ip = clientIp(await headers());
    const limits = [
      { key: `service-order:ip:${ip ? hmac(`ip:${ip}`).slice(0, 32) : "unknown"}`, limit: ORDER_LIMITS.perIpPerDay },
      { key: "service-order:all", limit: ORDER_LIMITS.perDay },
    ];
    const taken: string[] = [];
    for (const l of limits) {
      const r = await hitRateLimit(l.key, "day", l.limit, { refundOnReject: true });
      if (!r.ok) {
        for (const k of taken) await refundRateLimit(k, "day");
        throw new ActionError("Hôm nay đã nhận nhiều đơn. Bạn gửi lại vào ngày mai hoặc liên hệ qua email nhé.");
      }
      taken.push(l.key);
    }

    const meta = await requestMeta();
    const contentHash = hashContent(gate.consentText);
    await db.$transaction(async (tx) => {
      const order = await tx.serviceOrder.create({
        data: {
          plan: value.plan,
          companyName: value.companyName,
          headcount: value.headcount,
          provinceSlug: value.provinceSlug,
          contactEnc: encryptJson({ name: value.contactName, phone: value.phone, email: value.email }),
          detailEnc: value.detail ? encrypt(value.detail) : null,
          privacyVersion: gate.privacyVersion,
          expiresAt: addDays(new Date(), gate.retentionDays),
        },
        select: { id: true },
      });
      await tx.consentRecord.create({
        data: {
          userId: null,
          subjectRef: `order:${order.id}`,
          type: "SERVICE_ORDER",
          granted: true,
          documentVersion: gate.privacyVersion,
          contentHash,
          refId: order.id,
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
    });

    // Báo cho đội vận hành: lỗi gửi không làm hỏng đơn đã lưu
    try {
      const to = (await getSetting("site")).supportEmail.trim();
      if (to) {
        const line = `${ORDER_PLAN_LABELS[value.plan]} · ${formatNumber(value.headcount)} người · ${province.name}`;
        const url = `${await appBaseUrl()}/admin/dat-don`;
        await sendEmail({
          to,
          subject: "Có đơn đặt tuyển dụng khu công nghiệp mới",
          text: `${line}\nXem và liên hệ: ${url}`,
          html: `<p>${line.replace(/[<>&]/g, "")}</p><p><a href="${url}">Xem và liên hệ</a></p>`,
        });
      }
    } catch {
      console.error("[service-order] không gửi được email báo đơn mới");
    }
    return null;
  }, DONE);
}
