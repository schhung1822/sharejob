import "server-only";
import { cache } from "react";
import { z } from "zod";
import { db } from "@/lib/db";
import { decryptOptional } from "@/lib/crypto";

/**
 * Cấu hình theo dõi (Setting key "tracking"). Token CAPI/Events API lưu mã hoá.
 * Không nằm trong settingSchemas chung để trang Cài đặt không hiển thị bí mật.
 */
export const TRACKING_KEY = "tracking";
export const TRACKING_STATUS_KEY = "trackingStatus";

export const trackingConfigSchema = z.object({
  gtmEnabled: z.boolean().default(false),
  gtmId: z.string().trim().default(""),
  metaEnabled: z.boolean().default(false),
  metaPixelId: z.string().trim().default(""),
  metaCapiEnabled: z.boolean().default(false),
  metaCapiTokenEnc: z.string().nullable().default(null),
  metaCapiTokenHint: z.string().nullable().default(null),
  metaTestEventCode: z.string().trim().default(""),
  metaApiVersion: z.string().trim().default("v23.0"),
  tiktokEnabled: z.boolean().default(false),
  tiktokPixelId: z.string().trim().default(""),
  tiktokApiEnabled: z.boolean().default(false),
  tiktokAccessTokenEnc: z.string().nullable().default(null),
  tiktokAccessTokenHint: z.string().nullable().default(null),
  tiktokTestEventCode: z.string().trim().default(""),
  sendHashedIdentifiers: z.boolean().default(false),
  firstPartyEnabled: z.boolean().default(true),
});
export type TrackingConfig = z.infer<typeof trackingConfigSchema>;

export const GTM_ID_RE = /^GTM-[A-Z0-9]{4,12}$/;
export const META_PIXEL_RE = /^\d{8,20}$/;
export const TIKTOK_PIXEL_RE = /^[A-Z0-9]{10,30}$/;

export const getTrackingConfig = cache(async (): Promise<TrackingConfig> => {
  const row = await db.setting.findUnique({ where: { key: TRACKING_KEY } });
  const parsed = trackingConfigSchema.safeParse(row?.value ?? {});
  return parsed.success ? parsed.data : trackingConfigSchema.parse({});
});

export async function saveTrackingConfig(next: TrackingConfig, updatedBy?: string) {
  const value = trackingConfigSchema.parse(next);
  await db.setting.upsert({
    where: { key: TRACKING_KEY },
    create: { key: TRACKING_KEY, value: value as object, updatedBy },
    update: { value: value as object, updatedBy },
  });
  return value;
}

export type PublicTrackingConfig = {
  gtmId: string | null;
  metaPixelId: string | null;
  tiktokPixelId: string | null;
  firstParty: boolean;
};

/** Chỉ id công khai - an toàn để gửi xuống client. */
export async function getPublicTrackingConfig(): Promise<PublicTrackingConfig> {
  const c = await getTrackingConfig();
  return {
    gtmId: c.gtmEnabled && GTM_ID_RE.test(c.gtmId) ? c.gtmId : null,
    metaPixelId: c.metaEnabled && META_PIXEL_RE.test(c.metaPixelId) ? c.metaPixelId : null,
    tiktokPixelId: c.tiktokEnabled && TIKTOK_PIXEL_RE.test(c.tiktokPixelId) ? c.tiktokPixelId : null,
    firstParty: c.firstPartyEnabled,
  };
}

/** Token đã giải mã - chỉ dùng phía server khi gửi sự kiện. */
export async function getServerSecrets() {
  const c = await getTrackingConfig();
  return {
    config: c,
    metaToken: c.metaCapiEnabled ? decryptOptional(c.metaCapiTokenEnc) : null,
    tiktokToken: c.tiktokApiEnabled ? decryptOptional(c.tiktokAccessTokenEnc) : null,
  };
}

export type SendStatus = { at: string; ok: boolean; event: string; error?: string | null; test?: boolean };
export type TrackingStatus = { meta?: SendStatus; tiktok?: SendStatus };

export async function getTrackingStatus(): Promise<TrackingStatus> {
  const row = await db.setting.findUnique({ where: { key: TRACKING_STATUS_KEY } });
  return (row?.value as TrackingStatus | undefined) ?? {};
}

export async function recordSendStatus(kind: "meta" | "tiktok", status: SendStatus) {
  try {
    const current = await getTrackingStatus();
    const value = { ...current, [kind]: status };
    await db.setting.upsert({
      where: { key: TRACKING_STATUS_KEY },
      create: { key: TRACKING_STATUS_KEY, value },
      update: { value },
    });
  } catch {
    /* không chặn luồng chính */
  }
}
