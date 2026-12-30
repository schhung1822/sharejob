"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin, assertReauth, assertUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import {
  candidateFilterSchema,
  hasInterestFilter,
  interestPurposeError,
  type CandidateFilter,
} from "@/server/candidates/filter";
import type { AdminRole } from "@prisma/client";
import { can } from "@/server/auth/rbac";
import { enqueue } from "@/server/queue";
import { getSetting } from "@/server/settings";
import { computeAudience } from "./campaign";
import { gmailConfigSchema, readGmailConfig, readSmtpConfig, smtpConfigSchema, writeConfig } from "./channels";
import { setInterestMarketingConsent, setMarketingConsent } from "./consent";
import { sendEmail } from "./email";
import { isOptInTemplate } from "./opt-in";
import { renderEmail, SAMPLE_VARS, validateTemplate } from "./render";
import { deliver, loadTemplate, renderContext } from "./send";
import { verifyUnsubscribeToken } from "./unsubscribe";
import { refreshZaloToken, syncZnsTemplates } from "./zns";
import { hitRateLimit } from "@/server/rate-limit";

/* ============ Chiến dịch ============ */

const channelEnum = z.enum(["EMAIL", "ZNS"]);
const purposeEnum = z.enum(["TRANSACTIONAL", "MARKETING"]);

const audienceInput = z.object({ channel: channelEnum, purpose: purposeEnum, filter: candidateFilterSchema });

/**
 * Điều kiện nhu cầu tìm việc (dữ liệu hành vi từ Kết nối AI): cần thêm quyền mcp.view, và không dùng cho tin giao
 * dịch (nội dung theo sở thích là tin quảng cáo).
 */
function assertInterestFilter(role: AdminRole, filter: CandidateFilter, purpose?: "TRANSACTIONAL" | "MARKETING") {
  if (!hasInterestFilter(filter)) return;
  if (!can(role, "mcp.view")) throw new ActionError("Bạn cần quyền xem Kết nối AI (MCP) để lọc theo nhu cầu tìm việc.");
  const err = purpose ? interestPurposeError(purpose, filter) : null;
  if (err) throw new ActionError(err);
}

export async function previewAudience(input: z.input<typeof audienceInput>) {
  return runAction(async () => {
    const admin = await assertAdmin("campaigns.send");
    const d = audienceInput.parse(input);
    assertInterestFilter(admin.admin.role, d.filter, d.purpose);
    const a = await computeAudience(d.channel, d.purpose, d.filter);
    return {
      matched: a.matched,
      consented: a.consented,
      noContact: a.noContact,
      suppressed: a.suppressed,
      overLimit: a.overLimit,
      final: a.final.length,
    };
  });
}

const campaignInput = z.object({
  name: z.string().trim().min(2, "Nhập tên chiến dịch").max(120),
  channel: channelEnum,
  purpose: purposeEnum,
  templateId: z.string().min(1, "Chọn mẫu tin"),
  filter: candidateFilterSchema,
  scheduledAt: z.string().datetime({ offset: true }).nullable().optional(),
  launch: z.boolean(),
  code: z.string().optional(),
});

async function validateCampaignTemplate(
  templateId: string,
  channel: "EMAIL" | "ZNS",
  purpose: "TRANSACTIONAL" | "MARKETING",
) {
  const t = await loadTemplate({ id: templateId });
  if (!t || !t.enabled) throw new ActionError("Mẫu tin không tồn tại hoặc đang tắt.");
  if (isOptInTemplate(t.key))
    throw new ActionError("Mẫu này dành cho email người dùng tự bật ở mục riêng, không dùng cho chiến dịch.");
  if (t.channel !== channel) throw new ActionError("Mẫu tin không cùng kênh với chiến dịch.");
  if (t.purpose !== purpose) throw new ActionError("Loại tin của mẫu không khớp loại tin chiến dịch.");
  if (t.channel === "ZNS" && !t.znsTemplate) throw new ActionError("Mẫu ZNS chưa chọn template Zalo đã duyệt.");
  return t;
}

export async function saveCampaign(input: z.input<typeof campaignInput>) {
  return runAction(
    async () => {
      const admin = await assertAdmin("campaigns.send");
      const d = campaignInput.parse(input);
      assertInterestFilter(admin.admin.role, d.filter, d.purpose);
      await validateCampaignTemplate(d.templateId, d.channel, d.purpose);
      const scheduledAt = d.scheduledAt ? new Date(d.scheduledAt) : null;
      if (scheduledAt && scheduledAt.getTime() < Date.now() - 60_000) throw new ActionError("Thời điểm gửi đã qua.");
      // Mã 2FA dùng 1 lần → kiểm tra sau cùng, khi dữ liệu đã hợp lệ
      if (d.launch) await assertReauth(admin.id, d.code);
      const c = await db.campaign.create({
        data: {
          name: d.name,
          channel: d.channel,
          purpose: d.purpose,
          templateId: d.templateId,
          filter: d.filter as object,
          status: d.launch ? "SCHEDULED" : "DRAFT",
          scheduledAt,
          createdBy: admin.id,
        },
      });
      if (d.launch) {
        const delay = scheduledAt ? Math.max(0, scheduledAt.getTime() - Date.now()) : 0;
        await enqueue("campaign.dispatch", { campaignId: c.id }, { delay });
      }
      await audit({
        actorId: admin.id,
        action: d.launch ? "campaign.launch" : "campaign.draft",
        targetType: "campaign",
        targetId: c.id,
        meta: { channel: d.channel, purpose: d.purpose, scheduled: Boolean(scheduledAt) },
      });
      revalidatePath("/admin/chien-dich");
      return { id: c.id };
    },
    input.launch ? "Đã lên lịch chiến dịch." : "Đã lưu nháp.",
  );
}

const launchInput = z.object({
  id: z.string().min(1),
  code: z.string().optional(),
  scheduledAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export async function launchCampaign(input: z.input<typeof launchInput>) {
  return runAction(async () => {
    const admin = await assertAdmin("campaigns.send");
    const d = launchInput.parse(input);
    const c = await db.campaign.findUnique({ where: { id: d.id } });
    if (!c || c.status !== "DRAFT") throw new ActionError("Chỉ phát được chiến dịch đang ở trạng thái nháp.");
    const filter = candidateFilterSchema.safeParse(c.filter ?? {});
    if (!filter.success) throw new ActionError("Điều kiện lọc của chiến dịch không hợp lệ. Bạn tạo lại chiến dịch.");
    assertInterestFilter(admin.admin.role, filter.data, c.purpose);
    await validateCampaignTemplate(c.templateId, c.channel, c.purpose);
    const scheduledAt = d.scheduledAt ? new Date(d.scheduledAt) : c.scheduledAt;
    if (d.scheduledAt && scheduledAt && scheduledAt.getTime() < Date.now() - 60_000)
      throw new ActionError("Thời điểm gửi đã qua.");
    // Mã 2FA dùng 1 lần → kiểm tra sau cùng, khi dữ liệu đã hợp lệ
    await assertReauth(admin.id, d.code);
    // Chuyển DRAFT → SCHEDULED nguyên tử: bấm hai lần không xếp hai job phát
    const moved = await db.campaign.updateMany({
      where: { id: c.id, status: "DRAFT" },
      data: { status: "SCHEDULED", scheduledAt },
    });
    if (moved.count === 0) throw new ActionError("Chiến dịch đã được phát.");
    await enqueue(
      "campaign.dispatch",
      { campaignId: c.id },
      { delay: scheduledAt ? Math.max(0, scheduledAt.getTime() - Date.now()) : 0 },
    );
    await audit({ actorId: admin.id, action: "campaign.launch", targetType: "campaign", targetId: c.id });
    revalidatePath(`/admin/chien-dich/${c.id}`);
    return null;
  }, "Đã lên lịch chiến dịch.");
}

export async function cancelCampaign(input: { id: string; code?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("campaigns.send");
    await assertReauth(admin.id, input.code);
    const id = z.string().parse(input.id);
    const r = await db.campaign.updateMany({
      where: { id, status: { in: ["DRAFT", "SCHEDULED", "SENDING"] } },
      data: { status: "CANCELLED", finishedAt: new Date() },
    });
    if (!r.count) throw new ActionError("Chiến dịch không thể huỷ ở trạng thái hiện tại.");
    await audit({ actorId: admin.id, action: "campaign.cancel", targetType: "campaign", targetId: id });
    revalidatePath(`/admin/chien-dich/${id}`);
    return null;
  }, "Đã huỷ chiến dịch. Các tin chưa gửi sẽ bị bỏ qua.");
}

export async function deleteCampaign(input: { id: string; code?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("campaigns.send");
    await assertReauth(admin.id, input.code);
    const id = z.string().parse(input.id);
    const c = await db.campaign.findUnique({ where: { id } });
    if (!c) throw new ActionError("Không tìm thấy chiến dịch.");
    if (!["DRAFT", "CANCELLED"].includes(c.status)) throw new ActionError("Chỉ xoá được chiến dịch nháp hoặc đã huỷ.");
    await db.campaign.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "campaign.delete", targetType: "campaign", targetId: id });
    revalidatePath("/admin/chien-dich");
    return null;
  }, "Đã xoá chiến dịch.");
}

/* ============ Xem trước / gửi thử ============ */

const draftInput = z.object({
  subject: z.string().max(300).default(""),
  bodyHtml: z.string().max(100_000).default(""),
  purpose: purposeEnum,
});

export async function previewEmailDraft(input: z.input<typeof draftInput>) {
  return runAction(async () => {
    await assertAdmin("messaging.config");
    const d = draftInput.parse(input);
    const ctx = await renderContext();
    const r = renderEmail({
      subject: d.subject || "(chưa có tiêu đề)",
      bodyHtml: d.bodyHtml,
      purpose: d.purpose,
      vars: SAMPLE_VARS,
      ctx,
      unsubscribe: { page: `${ctx.site.url}/huy-dang-ky?t=mau`, oneClick: `${ctx.site.url}/api/unsubscribe?t=mau` },
    });
    return { subject: r.subject, html: r.html };
  });
}

export async function previewTemplate(input: { templateId: string }) {
  return runAction(async () => {
    await assertAdmin("campaigns.send");
    const t = await loadTemplate({ id: z.string().parse(input.templateId) });
    if (!t) throw new ActionError("Không tìm thấy mẫu tin.");
    if (t.channel === "EMAIL") {
      const ctx = await renderContext();
      const r = renderEmail({
        subject: t.subject ?? "",
        bodyHtml: t.bodyHtml ?? "",
        purpose: t.purpose,
        vars: SAMPLE_VARS,
        ctx,
        unsubscribe: { page: `${ctx.site.url}/huy-dang-ky?t=mau`, oneClick: `${ctx.site.url}/api/unsubscribe?t=mau` },
      });
      return { channel: "EMAIL" as const, subject: r.subject, html: r.html, zns: null };
    }
    const mapping = (t.paramMapping ?? {}) as Record<string, string>;
    return {
      channel: "ZNS" as const,
      subject: t.znsTemplate?.name ?? t.name,
      html: null,
      zns: {
        templateName: t.znsTemplate?.name ?? "",
        templateId: t.znsTemplate?.templateId ?? "",
        status: t.znsTemplate?.status ?? "",
        tag: t.znsTemplate?.tag ?? null,
        previewUrl: t.znsTemplate?.previewUrl ?? null,
        params: Object.entries(mapping).map(([param, source]) => ({
          param,
          source,
          sample: source.startsWith("=") ? source.slice(1) : (SAMPLE_VARS[source] ?? ""),
        })),
      },
    };
  });
}

/** Gửi thử: tối đa mỗi ngày cho mỗi quản trị viên (ZNS tốn phí, gửi được tới số bất kỳ). */
const TEST_SEND_PER_DAY = 20;

export async function sendTestMessage(input: { templateId: string; phone?: string; code?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("campaigns.send");
    await assertReauth(admin.id, input.code);
    const rl = await hitRateLimit(`msgtest:${admin.id}`, "day", TEST_SEND_PER_DAY, { refundOnReject: true });
    if (!rl.ok) throw new ActionError(`Bạn đã gửi thử ${TEST_SEND_PER_DAY} lần hôm nay. Bạn thử lại vào ngày mai nhé.`);
    const t = await loadTemplate({ id: z.string().parse(input.templateId) });
    if (!t) throw new ActionError("Không tìm thấy mẫu tin.");
    let to: { email?: string; phone?: string; name?: string | null };
    if (t.channel === "EMAIL") to = { email: admin.email, name: admin.name };
    else {
      const phone = z
        .string()
        .trim()
        .regex(/^(?:\+?84|0)\d{9,10}$/, "Nhập số điện thoại nhận tin thử")
        .parse(input.phone ?? "");
      to = { phone, name: admin.name };
    }
    try {
      await deliver({
        template: t,
        userId: admin.id,
        purpose: t.purpose,
        vars: SAMPLE_VARS,
        to,
        trackingId: `test${Date.now()}`,
      });
    } catch (e) {
      throw new ActionError(`Gửi thử thất bại: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
    }
    await audit({ actorId: admin.id, action: "message.test", targetType: "messageTemplate", targetId: t.id });
    return null;
  }, "Đã gửi tin thử.");
}

/* ============ Phân khúc ============ */

const segmentInput = z.object({
  id: z.string().optional(),
  code: z.string().optional(),
  name: z.string().trim().min(2, "Nhập tên phân khúc").max(100),
  filter: candidateFilterSchema,
});

export async function saveSegment(input: z.input<typeof segmentInput>) {
  return runAction(async () => {
    const admin = await assertAdmin("campaigns.send");
    const d = segmentInput.parse(input);
    assertInterestFilter(admin.admin.role, d.filter);
    await assertReauth(admin.id, d.code);
    const s = d.id
      ? await db.segment.update({ where: { id: d.id }, data: { name: d.name, filter: d.filter as object } })
      : await db.segment.create({ data: { name: d.name, filter: d.filter as object, createdBy: admin.id } });
    await audit({
      actorId: admin.id,
      action: d.id ? "segment.update" : "segment.create",
      targetType: "segment",
      targetId: s.id,
    });
    revalidatePath("/admin/phan-khuc");
    return { id: s.id };
  }, "Đã lưu phân khúc.");
}

export async function deleteSegment(input: { id: string; code?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("campaigns.send");
    await assertReauth(admin.id, input.code);
    const id = z.string().parse(input.id);
    await db.segment.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "segment.delete", targetType: "segment", targetId: id });
    revalidatePath("/admin/phan-khuc");
    return null;
  }, "Đã xoá phân khúc.");
}

export async function countSegment(input: { filter: unknown }) {
  return runAction(async () => {
    const admin = await assertAdmin("campaigns.send");
    const filter = candidateFilterSchema.parse(input.filter ?? {});
    assertInterestFilter(admin.admin.role, filter);
    const a = await computeAudience("EMAIL", "TRANSACTIONAL", filter);
    const mk = await computeAudience("EMAIL", "MARKETING", filter);
    const zns = await computeAudience("ZNS", "MARKETING", filter);
    return { matched: a.matched, emailConsented: mk.consented, znsConsented: zns.consented };
  });
}

/* ============ Mẫu tin ============ */

const templateInput = z
  .object({
    id: z.string().optional(),
    name: z.string().trim().min(2, "Nhập tên mẫu").max(120),
    channel: channelEnum,
    purpose: purposeEnum,
    subject: z.string().trim().max(250).default(""),
    bodyHtml: z.string().max(100_000).default(""),
    znsTemplateRefId: z.string().nullable().default(null),
    paramMapping: z.record(z.string(), z.string().max(200)).default({}),
    enabled: z.boolean().default(true),
    code: z.string().optional(),
  })
  .superRefine((d, ctx) => {
    if (d.channel === "EMAIL") {
      if (!d.subject) ctx.addIssue({ code: "custom", path: ["subject"], message: "Nhập tiêu đề email" });
      if (!d.bodyHtml.trim()) ctx.addIssue({ code: "custom", path: ["bodyHtml"], message: "Nhập nội dung email" });
      for (const [k, v] of [
        ["subject", d.subject],
        ["bodyHtml", d.bodyHtml],
      ] as const) {
        const err = validateTemplate(v);
        if (err) ctx.addIssue({ code: "custom", path: [k], message: `Lỗi cú pháp biến: ${err}` });
      }
    } else if (!d.znsTemplateRefId) {
      ctx.addIssue({ code: "custom", path: ["znsTemplateRefId"], message: "Chọn template ZNS" });
    }
  });

export async function saveMessageTemplate(input: z.input<typeof templateInput>) {
  return runAction(async () => {
    const admin = await assertAdmin("messaging.config");
    const d = templateInput.parse(input);
    // Mẫu giao dịch tự gửi tới mọi người dùng - sửa nội dung cần xác thực lại (chống lừa đảo khi lộ phiên admin).
    // Kiểm tra mã sau khi dữ liệu hợp lệ: mã 2FA chỉ dùng được 1 lần mỗi 30 giây.
    await assertReauth(admin.id, input.code);
    const data = {
      name: d.name,
      subject: d.channel === "EMAIL" ? d.subject : null,
      bodyHtml: d.channel === "EMAIL" ? d.bodyHtml : null,
      znsTemplateRefId: d.channel === "ZNS" ? d.znsTemplateRefId : null,
      paramMapping: d.channel === "ZNS" ? (d.paramMapping as object) : undefined,
      enabled: d.enabled,
    };
    let id = d.id;
    if (d.id) {
      const existing = await db.messageTemplate.findUnique({ where: { id: d.id } });
      if (!existing) throw new ActionError("Không tìm thấy mẫu tin.");
      // Mẫu hệ thống: giữ nguyên kênh và loại tin
      await db.messageTemplate.update({
        where: { id: d.id },
        data: existing.isSystem ? data : { ...data, channel: d.channel, purpose: d.purpose },
      });
    } else {
      id = (await db.messageTemplate.create({ data: { ...data, channel: d.channel, purpose: d.purpose } })).id;
    }
    await audit({
      actorId: admin.id,
      action: d.id ? "messageTemplate.update" : "messageTemplate.create",
      targetType: "messageTemplate",
      targetId: id,
    });
    revalidatePath("/admin/mau-tin");
    return { id: id as string };
  }, "Đã lưu mẫu tin.");
}

export async function deleteMessageTemplate(input: { id: string; code?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("messaging.config");
    await assertReauth(admin.id, input.code);
    const t = await db.messageTemplate.findUnique({
      where: { id: z.string().parse(input.id) },
      include: { _count: { select: { campaigns: true } } },
    });
    if (!t) throw new ActionError("Không tìm thấy mẫu tin.");
    if (t.isSystem) throw new ActionError("Không xoá được mẫu hệ thống. Bạn có thể tắt hoặc sửa nội dung.");
    if (t._count.campaigns > 0)
      throw new ActionError("Mẫu đã dùng trong chiến dịch nên không xoá được. Bạn có thể tắt mẫu.");
    await db.messageTemplate.delete({ where: { id: t.id } });
    await audit({ actorId: admin.id, action: "messageTemplate.delete", targetType: "messageTemplate", targetId: t.id });
    revalidatePath("/admin/mau-tin");
    return null;
  }, "Đã xoá mẫu tin.");
}

/* ============ Kênh email ============ */

const emailChannelInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Nhập tên kênh").max(80),
  driver: z.enum(["SMTP", "GMAIL_OAUTH"]),
  fromName: z.string().trim().min(1, "Nhập tên người gửi").max(80),
  fromEmail: z.string().trim().toLowerCase().email("Email gửi chưa đúng định dạng"),
  enabled: z.boolean().default(true),
  smtp: smtpConfigSchema.partial().optional(),
  gmail: gmailConfigSchema.pick({ clientId: true, clientSecret: true }).partial().optional(),
  code: z.string().optional(),
});

export async function saveEmailChannel(input: z.input<typeof emailChannelInput>) {
  return runAction(async () => {
    const admin = await assertAdmin("messaging.config");
    await assertReauth(admin.id, input.code);
    const d = emailChannelInput.parse(input);
    const existing = d.id ? await db.emailChannel.findUnique({ where: { id: d.id } }) : null;
    if (d.id && !existing) throw new ActionError("Không tìm thấy kênh.");
    let configEnc: string;
    if (d.driver === "SMTP") {
      const prev = existing?.driver === "SMTP" ? readSmtpConfig(existing) : null;
      const cfg = smtpConfigSchema.parse({ ...prev, ...d.smtp, pass: d.smtp?.pass ? d.smtp.pass : (prev?.pass ?? "") });
      configEnc = writeConfig(cfg);
    } else {
      const prev = existing?.driver === "GMAIL_OAUTH" ? readGmailConfig(existing) : null;
      const clientId = d.gmail?.clientId || prev?.clientId;
      const clientSecret = d.gmail?.clientSecret || prev?.clientSecret || "";
      if (!clientId) throw new ActionError("Nhập OAuth Client ID.", { "gmail.clientId": "Nhập OAuth Client ID" });
      if (!clientSecret)
        throw new ActionError("Nhập OAuth Client Secret.", { "gmail.clientSecret": "Nhập OAuth Client Secret" });
      const sameClient = prev && prev.clientId === clientId;
      configEnc = writeConfig({
        clientId,
        clientSecret,
        refreshToken: sameClient ? prev.refreshToken : undefined,
        accountEmail: sameClient ? prev.accountEmail : undefined,
        connectedAt: sameClient ? prev.connectedAt : undefined,
      });
    }
    const count = await db.emailChannel.count();
    const data = {
      name: d.name,
      driver: d.driver,
      fromName: d.fromName,
      fromEmail: d.fromEmail,
      enabled: d.enabled,
      configEnc,
    };
    const ch = existing
      ? await db.emailChannel.update({ where: { id: existing.id }, data })
      : await db.emailChannel.create({ data: { ...data, isDefault: count === 0, priority: count } });
    await audit({
      actorId: admin.id,
      action: existing ? "emailChannel.update" : "emailChannel.create",
      targetType: "emailChannel",
      targetId: ch.id,
      meta: { driver: d.driver },
    });
    revalidatePath("/admin/kenh-gui");
    return { id: ch.id, needsConnect: d.driver === "GMAIL_OAUTH" && !readGmailConfig(ch).refreshToken };
  }, "Đã lưu kênh email.");
}

async function normalizeChannelOrder(orderedIds: string[]) {
  await db.$transaction(orderedIds.map((id, i) => db.emailChannel.update({ where: { id }, data: { priority: i } })));
}

export async function setDefaultEmailChannel(input: { id: string; code?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("messaging.config");
    await assertReauth(admin.id, input.code);
    const id = z.string().parse(input.id);
    await db.$transaction([
      db.emailChannel.updateMany({ data: { isDefault: false } }),
      db.emailChannel.update({ where: { id }, data: { isDefault: true, enabled: true } }),
    ]);
    await audit({ actorId: admin.id, action: "emailChannel.setDefault", targetType: "emailChannel", targetId: id });
    revalidatePath("/admin/kenh-gui");
    return null;
  }, "Đã đặt làm kênh mặc định.");
}

export async function moveEmailChannel(input: { id: string; direction: "up" | "down"; code?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("messaging.config");
    await assertReauth(admin.id, input.code);
    const list = await db.emailChannel.findMany({ orderBy: [{ priority: "asc" }, { createdAt: "asc" }] });
    const i = list.findIndex((c) => c.id === input.id);
    const j = input.direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= list.length) return null;
    [list[i], list[j]] = [list[j], list[i]];
    await normalizeChannelOrder(list.map((c) => c.id));
    await audit({ actorId: admin.id, action: "emailChannel.reorder", targetType: "emailChannel", targetId: input.id });
    revalidatePath("/admin/kenh-gui");
    return null;
  });
}

export async function toggleEmailChannel(input: { id: string; enabled: boolean; code?: string }) {
  return runAction(
    async () => {
      const admin = await assertAdmin("messaging.config");
      await assertReauth(admin.id, input.code);
      await db.emailChannel.update({
        where: { id: z.string().parse(input.id) },
        data: { enabled: Boolean(input.enabled) },
      });
      await audit({
        actorId: admin.id,
        action: input.enabled ? "emailChannel.enable" : "emailChannel.disable",
        targetType: "emailChannel",
        targetId: input.id,
      });
      revalidatePath("/admin/kenh-gui");
      return null;
    },
    input.enabled ? "Đã bật kênh." : "Đã tắt kênh.",
  );
}

export async function deleteEmailChannel(input: { id: string; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("messaging.config");
    await assertReauth(admin.id, input.code);
    const id = z.string().parse(input.id);
    await db.emailChannel.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "emailChannel.delete", targetType: "emailChannel", targetId: id });
    revalidatePath("/admin/kenh-gui");
    return null;
  }, "Đã xoá kênh email.");
}

export async function testEmailChannel(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("messaging.config");
    const id = z.string().parse(input.id);
    const site = await getSetting("site");
    try {
      await sendEmail(
        {
          to: admin.email,
          subject: `[${site.name}] Email thử từ kênh gửi`,
          html: `<p>Xin chào,</p><p>Đây là email thử từ trang quản trị ${site.name}. Kênh gửi của bạn hoạt động bình thường.</p>`,
          text: `Đây là email thử từ trang quản trị ${site.name}. Kênh gửi của bạn hoạt động bình thường.`,
        },
        { channelId: id },
      );
    } catch (e) {
      await db.emailChannel.update({ where: { id }, data: { lastTestAt: new Date() } });
      throw new ActionError(`Gửi thử thất bại: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
    }
    await db.emailChannel.update({ where: { id }, data: { lastTestAt: new Date(), lastError: null } });
    await audit({ actorId: admin.id, action: "emailChannel.test", targetType: "emailChannel", targetId: id });
    revalidatePath("/admin/kenh-gui");
    return null;
  }, "Đã gửi email thử tới hộp thư của bạn.");
}

/* ============ Zalo OA ============ */

const zaloInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Nhập tên OA").max(80),
  appId: z.string().trim().min(3, "Nhập App ID").max(60),
  oaId: z.string().trim().max(60).optional(),
  secretKey: z.string().trim().max(200).optional(),
  webhookSecret: z.string().trim().max(200).optional(),
  refreshToken: z.string().trim().max(2000).optional(),
  enabled: z.boolean().default(true),
  code: z.string().optional(),
});

export async function saveZaloOa(input: z.input<typeof zaloInput>) {
  return runAction(async () => {
    const admin = await assertAdmin("messaging.config");
    await assertReauth(admin.id, input.code);
    const d = zaloInput.parse(input);
    if (!d.id && !d.secretKey)
      throw new ActionError("Nhập Secret key của ứng dụng Zalo.", { secretKey: "Nhập Secret key" });
    const data = {
      name: d.name,
      appId: d.appId,
      oaId: d.oaId || null,
      enabled: d.enabled,
      ...(d.secretKey ? { secretKeyEnc: encrypt(d.secretKey) } : {}),
      ...(d.webhookSecret ? { webhookSecretEnc: encrypt(d.webhookSecret) } : {}),
      ...(d.refreshToken
        ? { refreshTokenEnc: encrypt(d.refreshToken), accessTokenEnc: null, tokenExpiresAt: null }
        : {}),
    };
    const oa = d.id
      ? await db.zaloOa.update({ where: { id: d.id }, data })
      : await db.zaloOa.create({ data: { ...data, secretKeyEnc: encrypt(d.secretKey as string) } });
    await audit({
      actorId: admin.id,
      action: d.id ? "zaloOa.update" : "zaloOa.create",
      targetType: "zaloOa",
      targetId: oa.id,
    });
    revalidatePath("/admin/kenh-gui");
    return { id: oa.id };
  }, "Đã lưu Zalo OA.");
}

export async function deleteZaloOa(input: { id: string; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("messaging.config");
    await assertReauth(admin.id, input.code);
    const id = z.string().parse(input.id);
    await db.zaloOa.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "zaloOa.delete", targetType: "zaloOa", targetId: id });
    revalidatePath("/admin/kenh-gui");
    return null;
  }, "Đã xoá Zalo OA.");
}

export async function testZaloOa(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("messaging.config");
    const oa = await db.zaloOa.findUnique({ where: { id: z.string().parse(input.id) } });
    if (!oa) throw new ActionError("Không tìm thấy OA.");
    try {
      await refreshZaloToken(oa);
    } catch (e) {
      throw new ActionError(`Không làm mới được token: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
    }
    await audit({ actorId: admin.id, action: "zaloOa.test", targetType: "zaloOa", targetId: oa.id });
    revalidatePath("/admin/kenh-gui");
    return null;
  }, "Token Zalo OA hợp lệ.");
}

export async function syncZaloTemplates(input: { id: string; code?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("messaging.config");
    await assertReauth(admin.id, input.code);
    const id = z.string().parse(input.id);
    let r: { synced: number };
    try {
      r = await syncZnsTemplates(id);
    } catch (e) {
      throw new ActionError(`Đồng bộ thất bại: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
    }
    await audit({
      actorId: admin.id,
      action: "zaloOa.syncTemplates",
      targetType: "zaloOa",
      targetId: id,
      meta: { count: r.synced },
    });
    revalidatePath("/admin/kenh-gui");
    return r;
  }, "Đã đồng bộ template ZNS.");
}

/* ============ Ứng viên: tuỳ chọn nhận tin ============ */

export async function updateMyMarketingPrefs(input: { email: boolean; zns: boolean }) {
  return runAction(async () => {
    const viewer = await assertUser();
    const d = z.object({ email: z.boolean(), zns: z.boolean() }).parse(input);
    const r = await setMarketingConsent(viewer.id, d, "web");
    await audit({
      actorId: viewer.id,
      action: "user.marketingPrefs",
      targetType: "user",
      targetId: viewer.id,
      meta: r,
    });
    revalidatePath("/app/thong-bao");
    return r;
  }, "Đã cập nhật tuỳ chọn nhận tin.");
}

/** Bật/tắt "Gợi ý theo nhu cầu tìm việc" (đồng ý riêng, mặc định tắt). */
export async function updateMyInterestMarketing(input: { enabled: boolean }) {
  return runAction(async () => {
    const viewer = await assertUser();
    const d = z.object({ enabled: z.boolean() }).parse(input);
    const enabled = await setInterestMarketingConsent(viewer.id, d.enabled);
    await audit({
      actorId: viewer.id,
      action: "user.interestMarketing",
      targetType: "user",
      targetId: viewer.id,
      meta: { enabled },
    });
    revalidatePath("/app/thong-bao");
    return { enabled };
  }, "Đã cập nhật tuỳ chọn nhận tin.");
}

/* ============ Công khai: huỷ đăng ký qua link ============ */

export async function confirmUnsubscribe(input: { token: string; email: boolean; zns: boolean }) {
  return runAction(async () => {
    const d = z.object({ token: z.string().max(400), email: z.boolean(), zns: z.boolean() }).parse(input);
    const t = verifyUnsubscribeToken(d.token);
    if (!t) throw new ActionError("Liên kết huỷ đăng ký không hợp lệ.");
    const user = await db.user.findUnique({ where: { id: t.userId } });
    if (!user || user.status === "DELETED") return { email: false, zns: false };
    if (!d.email && !d.zns) throw new ActionError("Chọn ít nhất một loại tin cần huỷ.");
    const r = await setMarketingConsent(
      user.id,
      { ...(d.email ? { email: false } : {}), ...(d.zns ? { zns: false } : {}) },
      "unsubscribe",
    );
    await audit({
      actorId: user.id,
      action: "user.unsubscribe",
      targetType: "user",
      targetId: user.id,
      meta: { email: d.email, zns: d.zns },
    });
    return r;
  }, "Bạn đã huỷ đăng ký thành công.");
}
