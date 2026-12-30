import "server-only";
import type { Channel, MessagePurpose, MessageTemplate, ZnsTemplate, ZaloOa } from "@prisma/client";
import { db } from "@/lib/db";
import { emailHash, phoneHash } from "@/lib/crypto";
import { redactText } from "@/lib/redact";
import { isFilled } from "@/lib/setting-filled";
import { enqueue } from "@/server/queue";
import { getSetting } from "@/server/settings";
import { getContact } from "@/server/profile/repo";
import { appBaseUrl } from "@/server/mcp/url";
import { sendEmail } from "./email";
import { buildZnsData, firstNameOf, renderEmail, type RenderContext } from "./render";
import { unsubscribeUrls } from "./unsubscribe";
import { sendZns, type ZnsParam } from "./zns";
import { isWithinWindow, nextSendTime } from "./window";

/**
 * Lõi gửi tin. Nội dung được render tại thời điểm gửi (không lưu thân tin, không log PII).
 * MessageLog chỉ lưu hash người nhận + trạng thái.
 */

export type TemplateWithZns = MessageTemplate & { znsTemplate: (ZnsTemplate & { oa: ZaloOa }) | null };

export async function renderContext(): Promise<RenderContext> {
  const [site, company, messaging] = await Promise.all([
    getSetting("site"),
    getSetting("company"),
    getSetting("messaging"),
  ]);
  // Link trong tin gửi đi: không dùng Host của request (host-header injection)
  const url = ((await appBaseUrl()) || site.url).replace(/\/+$/, "");
  return {
    site: { name: site.name, url },
    company: {
      name: company.name,
      address: company.address,
      email: company.email,
      ...(isFilled(company.phone) ? { phone: company.phone.trim() } : {}),
    },
    marketingPrefix: messaging.marketingSubjectPrefix,
  };
}

/** Biến hệ thống lấy từ hồ sơ người nhận (giải mã tại thời điểm gửi). */
async function recipientVars(userId: string | null, contactName: string | null): Promise<Record<string, string>> {
  const vars: Record<string, string> = { name: contactName ?? "bạn", firstName: firstNameOf(contactName) || "bạn" };
  if (userId) {
    const f = await db.candidateField.findFirst({
      where: { profile: { userId } },
      include: { field: true },
    });
    if (f) vars.fieldLabel = f.field.name;
  }
  return vars;
}

export async function loadTemplate(where: { id?: string; key?: string }): Promise<TemplateWithZns | null> {
  if (!where.id && !where.key) return null;
  return db.messageTemplate.findFirst({
    where: where.id ? { id: where.id } : { key: where.key },
    include: { znsTemplate: { include: { oa: true } } },
  });
}

/**
 * Gửi 1 tin. Ném lỗi nếu gửi thất bại (người gọi tự ghi log).
 * `to` cho phép chỉ định người nhận (gửi thử / lời mời admin) thay vì lấy từ hồ sơ.
 */
export async function deliver(input: {
  template: TemplateWithZns;
  userId: string | null;
  purpose: MessagePurpose;
  vars?: Record<string, string>;
  to?: { email?: string; phone?: string; name?: string | null };
  trackingId?: string;
  /** Email theo đăng ký riêng: link tắt và chữ chân thư của mục đó thay cho link huỷ tin giới thiệu (xem `sendOptInEmail`) */
  optIn?: OptInMail;
  /** Chủ tài khoản của email tự chọn: để chân thư có thêm link từ chối MỌI email giới thiệu của người đó */
  optInUserId?: string;
}): Promise<{ providerMsgId: string; toHash: string }> {
  const { template } = input;
  const contact = input.userId && !input.to ? await getContact(input.userId) : { email: null, phone: null, name: null };
  const email = input.to?.email ?? contact.email;
  const phone = input.to?.phone ?? contact.phone;
  const name = input.to?.name ?? contact.name;
  const base = await recipientVars(input.to ? null : input.userId, name);
  const vars = { ...base, ...(input.vars ?? {}) };
  const ctx = await renderContext();

  if (template.channel === "EMAIL") {
    if (!email) throw new Error("Người nhận không có email");
    if (!template.subject || !template.bodyHtml) throw new Error("Mẫu email thiếu tiêu đề hoặc nội dung");
    const unsub = input.optIn
      ? input.optIn.off
      : input.purpose === "MARKETING"
        ? input.userId
          ? unsubscribeUrls(ctx.site.url, input.userId, "EMAIL")
          : { page: `${ctx.site.url}/app/thong-bao`, oneClick: `${ctx.site.url}/app/thong-bao` }
        : null;
    const rendered = renderEmail({
      subject: template.subject,
      bodyHtml: template.bodyHtml,
      purpose: input.purpose,
      vars,
      ctx,
      unsubscribe: unsub,
      ...(input.optIn
        ? {
            manageUrl: input.optIn.manageUrl,
            optIn: {
              reason: input.optIn.reason,
              offLabel: input.optIn.offLabel,
              manageLabel: input.optIn.manageLabel,
              ...(input.optInUserId
                ? { allOffUrl: unsubscribeUrls(ctx.site.url, input.optInUserId, "EMAIL").page }
                : {}),
            },
          }
        : {}),
    });
    const r = await sendEmail({ to: email, ...rendered });
    return { providerMsgId: r.messageId, toHash: emailHash(email) };
  }

  // ZNS
  if (!phone) throw new Error("Người nhận không có số điện thoại");
  const zt = template.znsTemplate;
  if (!zt) throw new Error("Mẫu ZNS chưa chọn template Zalo");
  if (!zt.oa.enabled) throw new Error("Zalo OA đang tắt");
  const data = buildZnsData(
    (template.paramMapping ?? {}) as Record<string, string>,
    vars,
    (zt.params ?? []) as unknown as ZnsParam[],
  );
  const msgId = await sendZns(zt.oa, {
    phone,
    templateId: zt.templateId,
    data,
    trackingId: input.trackingId ?? `t${Date.now()}`,
  });
  return { providerMsgId: msgId, toHash: phoneHash(phone) };
}

function safeError(e: unknown): string {
  return redactText(e instanceof Error ? e.message : String(e)).slice(0, 500);
}

export type OptInMail = {
  /** Trang tắt (không cần đăng nhập) và địa chỉ tắt một chạm cho header List-Unsubscribe */
  off: { page: string; oneClick: string };
  /** Trang quản lý mục đăng ký này trong tài khoản */
  manageUrl: string;
  /** Câu nêu vì sao người nhận có email này */
  reason: string;
  offLabel: string;
  manageLabel: string;
};

/**
 * Email theo một ĐĂNG KÝ RIÊNG mà người nhận tự bật (không phải chiến dịch, không phải tin giao dịch): gửi NGAY tới đúng
 * địa chỉ nơi gọi đưa vào (địa chỉ nêu trong câu đồng ý của mục đó, không lấy email liên hệ trong hồ sơ), dùng khuôn của
 * thư giới thiệu - nhãn đầu tiêu đề theo cài đặt, chân thư nêu lý do nhận kèm link tắt, header List-Unsubscribe - và ghi
 * `MessageLog` với mục đích MARKETING. Nơi gọi tự kiểm tra đồng ý, trạng thái tài khoản, danh sách chặn và khung giờ gửi
 * ngay trước khi gọi; hàm này không xếp hàng nên không có khoảng trễ giữa lúc kiểm tra và lúc gửi.
 */
export async function sendOptInEmail(input: {
  userId: string;
  toEmail: string;
  key: string;
  vars: Record<string, string>;
  optIn: OptInMail;
}): Promise<"sent" | "failed" | "skipped"> {
  const template = await loadTemplate({ key: input.key });
  if (!template || !template.enabled || template.channel !== "EMAIL") {
    console.warn(`[messaging] mẫu "${input.key}" chưa có hoặc đang tắt - bỏ qua`);
    return "skipped";
  }
  const log = await db.messageLog.create({
    data: {
      userId: input.userId,
      channel: "EMAIL",
      purpose: "MARKETING",
      templateKey: input.key,
      toHash: emailHash(input.toEmail),
      status: "sending",
    },
  });
  try {
    const { name } = await getContact(input.userId);
    const r = await deliver({
      template,
      userId: null,
      purpose: "MARKETING",
      vars: input.vars,
      to: { email: input.toEmail, name },
      optIn: input.optIn,
      optInUserId: input.userId,
      trackingId: log.id,
    });
    await db.messageLog.update({
      where: { id: log.id },
      data: { status: "sent", providerMsgId: r.providerMsgId, sentAt: new Date() },
    });
    return "sent";
  } catch (e) {
    await db.messageLog.update({ where: { id: log.id }, data: { status: "failed", error: safeError(e) } });
    return "failed";
  }
}

/** Tin giao dịch: tạo MessageLog rồi đưa vào hàng đợi (hoặc gửi ngay nếu có `toEmail`). */
export async function queueTransactional(
  userId: string,
  key: string,
  vars: Record<string, string>,
  opts: { toEmail?: string },
): Promise<void> {
  const template = await loadTemplate({ key });
  if (!template || !template.enabled) {
    console.warn(`[messaging] mẫu "${key}" chưa có hoặc đang tắt - bỏ qua`);
    return;
  }
  if (opts.toEmail) {
    const log = await db.messageLog.create({
      data: {
        userId: (await db.user.findUnique({ where: { id: userId }, select: { id: true } })) ? userId : null,
        channel: template.channel,
        purpose: "TRANSACTIONAL",
        templateKey: key,
        toHash: emailHash(opts.toEmail),
        status: "queued",
      },
    });
    try {
      const r = await deliver({ template, userId: null, purpose: "TRANSACTIONAL", vars, to: { email: opts.toEmail } });
      await db.messageLog.update({
        where: { id: log.id },
        data: { status: "sent", providerMsgId: r.providerMsgId, sentAt: new Date() },
      });
    } catch (e) {
      await db.messageLog.update({ where: { id: log.id }, data: { status: "failed", error: safeError(e) } });
    }
    return;
  }
  const contact = await getContact(userId);
  const target = template.channel === "EMAIL" ? contact.email : contact.phone;
  const log = await db.messageLog.create({
    data: {
      userId,
      channel: template.channel,
      purpose: "TRANSACTIONAL",
      templateKey: key,
      toHash: target ? (template.channel === "EMAIL" ? emailHash(target) : phoneHash(target)) : "none",
      status: target ? "queued" : "skipped",
      error: target ? null : "Không có thông tin liên hệ",
    },
  });
  if (target) await enqueue("message.send", { logId: log.id, vars });
}

async function isSuppressed(channel: Channel, toHash: string): Promise<boolean> {
  return Boolean(await db.suppression.findUnique({ where: { channel_valueHash: { channel, valueHash: toHash } } }));
}

/** Hash địa chỉ nhận tin HIỆN TẠI của người dùng (có thể đã đổi email/SĐT sau lúc xếp hàng). */
async function currentTargetHash(userId: string, channel: Channel): Promise<string | null> {
  const c = await getContact(userId);
  if (channel === "EMAIL") return c.email ? emailHash(c.email) : null;
  return c.phone ? phoneHash(c.phone) : null;
}

/** Tin marketing rơi ra ngoài khung giờ (do giãn tốc độ gửi): dời sang đầu khung kế tiếp, rải trong 15 phút. */
const WINDOW_JITTER_MS = 15 * 60_000;

/**
 * Job "message.send": gửi tin đã xếp hàng. Không ném lỗi sau khi đã gọi nhà cung cấp (tránh gửi trùng khi retry).
 * Chuyển trạng thái queued → sending nguyên tử: job chạy lại (stalled/retry) không gửi lần hai.
 */
export async function sendMessageJob(logId: string, vars: Record<string, string> = {}): Promise<void> {
  const log = await db.messageLog.findUnique({
    where: { id: logId },
    include: { campaign: true, user: { select: { status: true, marketingEmail: true, marketingZns: true } } },
  });
  if (!log || log.status !== "queued") return;

  // NĐ 91/2020: kiểm tra khung giờ tại thời điểm gửi, không chỉ lúc phát chiến dịch.
  if (log.purpose === "MARKETING") {
    const s = await getSetting("messaging");
    const now = new Date();
    if (!isWithinWindow(now, s.windowStart, s.windowEnd)) {
      const at = nextSendTime(now, s.windowStart, s.windowEnd);
      const delay = at.getTime() - now.getTime() + Math.floor(Math.random() * WINDOW_JITTER_MS);
      await enqueue("message.send", { logId, vars }, { delay });
      return;
    }
  }

  const claimed = await db.messageLog.updateMany({
    where: { id: log.id, status: "queued" },
    data: { status: "sending" },
  });
  if (claimed.count === 0) return;

  const finish = async (
    status: "sent" | "failed" | "skipped",
    extra: { error?: string; providerMsgId?: string } = {},
  ) => {
    await db.messageLog.update({
      where: { id: log.id },
      data: {
        status,
        error: extra.error ?? null,
        providerMsgId: extra.providerMsgId ?? null,
        sentAt: status === "sent" ? new Date() : null,
      },
    });
    if (log.campaignId) await bumpCampaign(log.campaignId, status);
  };

  let template: TemplateWithZns | null;
  try {
    if (log.campaign?.status === "CANCELLED") return await finish("skipped", { error: "Chiến dịch đã huỷ" });
    if (!log.userId || !log.user || log.user.status !== "ACTIVE")
      return await finish("skipped", { error: "Tài khoản không còn hoạt động" });
    if (log.purpose === "MARKETING") {
      const consented = log.channel === "EMAIL" ? log.user.marketingEmail : log.user.marketingZns;
      if (!consented) return await finish("skipped", { error: "Người nhận đã rút đồng ý" });
      const current = await currentTargetHash(log.userId, log.channel);
      if (
        (await isSuppressed(log.channel, log.toHash)) ||
        (current && current !== log.toHash && (await isSuppressed(log.channel, current)))
      )
        return await finish("skipped", { error: "Đã huỷ đăng ký" });
    }
    template = log.campaign
      ? await loadTemplate({ id: log.campaign.templateId })
      : await loadTemplate({ key: log.templateKey ?? undefined });
  } catch (e) {
    // Lỗi trước khi gửi (DB tạm lỗi): trả về hàng đợi để BullMQ thử lại.
    await db.messageLog.updateMany({ where: { id: log.id, status: "sending" }, data: { status: "queued" } });
    throw e;
  }
  if (!template) return finish("failed", { error: "Không tìm thấy mẫu tin" });

  try {
    const r = await deliver({ template, userId: log.userId, purpose: log.purpose, vars, trackingId: log.id });
    await finish("sent", { providerMsgId: r.providerMsgId });
  } catch (e) {
    await finish("failed", { error: safeError(e) });
  }
}

/** Tin ở trạng thái "sending" lâu hơn mốc này coi như tiến trình gửi bị gián đoạn. */
export const STUCK_SENDING_MS = 3 * 86_400_000;

/**
 * Bảo trì: tin kẹt "sending" (worker chết giữa lúc gửi) → "failed", KHÔNG gửi lại tự động (có thể đã tới người nhận).
 * MessageLog không có updatedAt nên dùng createdAt với mốc rộng (chiến dịch lớn có thể giãn nhiều giờ).
 */
export async function failStuckSending(now = new Date()): Promise<number> {
  const stuck = await db.messageLog.findMany({
    where: { status: "sending", createdAt: { lt: new Date(now.getTime() - STUCK_SENDING_MS) } },
    select: { id: true, campaignId: true },
    take: 5000,
  });
  for (const l of stuck) {
    const r = await db.messageLog.updateMany({
      where: { id: l.id, status: "sending" },
      data: { status: "failed", error: "Tiến trình gửi bị gián đoạn - không rõ tin đã tới người nhận hay chưa" },
    });
    if (r.count && l.campaignId) await bumpCampaign(l.campaignId, "failed");
  }
  return stuck.length;
}

async function bumpCampaign(campaignId: string, status: "sent" | "failed" | "skipped") {
  const c = await db.campaign.update({
    where: { id: campaignId },
    data:
      status === "sent"
        ? { sent: { increment: 1 } }
        : status === "failed"
          ? { failed: { increment: 1 } }
          : { skipped: { increment: 1 } },
  });
  if (c.status === "SENDING" && c.sent + c.failed + c.skipped >= c.total) {
    await db.campaign.updateMany({
      where: { id: campaignId, status: "SENDING" },
      data: { status: "DONE", finishedAt: new Date() },
    });
  }
}
