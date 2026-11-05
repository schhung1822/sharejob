import "server-only";
import { cache } from "react";
import { z } from "zod";
import { db } from "@/lib/db";

/**
 * Cài đặt chung - lưu bảng Setting, admin sửa trong Admin › Cài đặt.
 * Giá trị dưới đây chỉ là mặc định khi chưa cấu hình.
 */
export const settingSchemas = {
  site: z.object({
    name: z.string().min(1).default("AI-CV"),
    tagline: z.string().default("CV đúng ý nhà tuyển dụng, đúng sự thật về bạn."),
    url: z.string().default("http://localhost:3000"),
    seoTitle: z.string().default("AI-CV by noti.vn - Tạo CV phù hợp JD"),
    seoDescription: z
      .string()
      .default(
        "Dán JD, chọn mẫu và tạo CV phù hợp vị trí ứng tuyển. AI chỉ đọc JD, không nhận dữ liệu cá nhân của bạn.",
      ),
    supportEmail: z.string().default("support@noti.vn"),
  }),
  company: z.object({
    name: z.string().default("[Tên pháp nhân]"),
    taxCode: z.string().default("[Mã số thuế]"),
    address: z.string().default("[Địa chỉ trụ sở]"),
    email: z.string().default("support@noti.vn"),
    phone: z.string().default("[Số điện thoại]"),
    representative: z.string().default("[Người đại diện]"),
    dpoName: z.string().default("[Đầu mối bảo vệ dữ liệu]"),
    dpoEmail: z.string().default("privacy@noti.vn"),
  }),
  messaging: z.object({
    windowStart: z.string().default("08:00"),
    windowEnd: z.string().default("21:00"),
    maxMarketingPerDay: z.number().int().min(0).default(1),
    maxMarketingPerWeek: z.number().int().min(0).default(3),
    ratePerMinute: z.number().int().min(1).default(60),
    marketingSubjectPrefix: z.string().default("[QC]"),
  }),
  retention: z.object({
    inactiveMonths: z.number().int().min(1).default(24),
    consentYears: z.number().int().min(1).default(5),
    securityLogMonths: z.number().int().min(1).default(12),
    messageLogMonths: z.number().int().min(1).default(12),
    backupDays: z.number().int().min(1).default(30),
  }),
  ai: z.object({
    providerListPublic: z.string().default("DeepSeek, Anthropic (Claude), OpenAI"),
    maxJdChars: z.number().int().min(500).default(15000),
    circuitFailures: z.number().int().min(1).default(5),
    circuitWindowMin: z.number().int().min(1).default(2),
    circuitCooldownMin: z.number().int().min(1).default(5),
    cacheDays: z.number().int().min(0).default(30),
    maxCvPerDay: z.number().int().min(1).default(20),
    shareItemCounts: z.boolean().default(true),
  }),
  data: z.object({
    location: z.string().default("Việt Nam"),
    hostingVendor: z.string().default("[Nhà cung cấp máy chủ]"),
    smtpVendor: z.string().default("[Nhà cung cấp email]"),
    billingSummary: z.string().default("Dịch vụ hiện được cung cấp miễn phí"),
  }),
  features: z.object({
    allowSignup: z.boolean().default(true),
    maintenanceMessage: z.string().default(""),
  }),
} as const;

export type SettingKey = keyof typeof settingSchemas;
export type Settings<K extends SettingKey> = z.infer<(typeof settingSchemas)[K]>;

export const getSetting = cache(async <K extends SettingKey>(key: K): Promise<Settings<K>> => {
  const row = await db.setting.findUnique({ where: { key } });
  const schema = settingSchemas[key];
  const parsed = schema.safeParse(row?.value ?? {});
  return (parsed.success ? parsed.data : schema.parse({})) as Settings<K>;
});

export async function getAllSettings() {
  const keys = Object.keys(settingSchemas) as SettingKey[];
  const entries = await Promise.all(keys.map(async (k) => [k, await getSetting(k)] as const));
  return Object.fromEntries(entries) as { [K in SettingKey]: Settings<K> };
}

export async function setSetting<K extends SettingKey>(key: K, value: unknown, updatedBy?: string) {
  const parsed = settingSchemas[key].parse(value);
  await db.setting.upsert({
    where: { key },
    create: { key, value: parsed as object, updatedBy },
    update: { value: parsed as object, updatedBy },
  });
  return parsed as Settings<K>;
}

/** Thay {{company.name}}, {{site.url}}, {{retention.backupDays}}... trong văn bản chính sách. */
export async function interpolateLegal(content: string, extra: Record<string, string> = {}) {
  const all = await getAllSettings();
  const flat: Record<string, string> = { ...extra };
  for (const [group, obj] of Object.entries(all)) {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) flat[`${group}.${k}`] = String(v);
  }
  flat["ai.providerList"] = all.ai.providerListPublic;
  flat["data.location"] = all.data.location;
  flat["vendor.hosting"] = all.data.hostingVendor;
  flat["vendor.smtp"] = all.data.smtpVendor;
  flat["billing.summary"] = all.data.billingSummary;
  flat["messaging.maxMarketingPerWeek"] = String(all.messaging.maxMarketingPerWeek);
  return content.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, key: string) => flat[key] ?? m);
}
