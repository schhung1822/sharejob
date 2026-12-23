"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { encrypt } from "@/lib/crypto";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { appBaseUrl } from "@/server/mcp/url";
import { TRACKING_ID_HINT, isTrackingId, pickTrackingId, type TrackingIdKind } from "@/lib/tracking-ids";
import { getServerSecrets, getTrackingConfig, recordSendStatus, saveTrackingConfig } from "./config";
import { newId } from "./collect";
import { sendMetaEvent } from "./meta-capi";
import { sendTiktokEvent } from "./tiktok";

/**
 * Ô mã kết nối: nhận mã trần hoặc cả đoạn mã nhúng của nền tảng, chỉ giữ lại mã định danh (`pickTrackingId`).
 * Đoạn mã được dán không bao giờ được lưu hay chạy.
 */
const idOrEmpty = (kind: TrackingIdKind) =>
  z
    .string()
    .max(6000, "Đoạn mã dài quá. Bạn chỉ dán mã định danh nhé.")
    .transform((raw, ctx) => {
      const id = pickTrackingId(kind, raw);
      if (raw.trim() !== "" && !isTrackingId(kind, id)) {
        ctx.addIssue({ code: "custom", message: TRACKING_ID_HINT[kind] });
        return z.NEVER;
      }
      return id;
    });

const generalSchema = z
  .object({
    firstPartyEnabled: z.boolean(),
    ga4Enabled: z.boolean(),
    ga4Id: idOrEmpty("ga4"),
    gtmEnabled: z.boolean(),
    gtmId: idOrEmpty("gtm"),
    metaEnabled: z.boolean(),
    metaPixelId: idOrEmpty("meta"),
    metaCapiEnabled: z.boolean(),
    metaTestEventCode: z.string().trim().max(40),
    metaApiVersion: z
      .string()
      .trim()
      .regex(/^v\d{2}\.\d$/, "Phiên bản Graph API dạng v23.0"),
    tiktokEnabled: z.boolean(),
    tiktokPixelId: idOrEmpty("tiktok"),
    tiktokApiEnabled: z.boolean(),
    tiktokTestEventCode: z.string().trim().max(40),
    sendHashedIdentifiers: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.ga4Enabled && !v.ga4Id) ctx.addIssue({ code: "custom", path: ["ga4Id"], message: "Nhập mã đo lường để bật" });
    // GTM thường đã chứa thẻ GA4: chạy cả hai thì mọi lượt xem và sự kiện bị đếm đôi
    if (v.ga4Enabled && v.gtmEnabled)
      ctx.addIssue({
        code: "custom",
        path: ["ga4Id"],
        message: "Chỉ bật một trong hai: GA4 gắn trực tiếp hoặc Google Tag Manager (đặt thẻ GA4 trong GTM).",
      });
    if (v.gtmEnabled && !v.gtmId) ctx.addIssue({ code: "custom", path: ["gtmId"], message: "Nhập GTM ID để bật" });
    if (v.metaEnabled && !v.metaPixelId)
      ctx.addIssue({ code: "custom", path: ["metaPixelId"], message: "Nhập Pixel ID để bật" });
    if (v.tiktokEnabled && !v.tiktokPixelId)
      ctx.addIssue({ code: "custom", path: ["tiktokPixelId"], message: "Nhập Pixel ID để bật" });
  });

export async function saveTrackingGeneral(input: z.input<typeof generalSchema>) {
  return runAction(async () => {
    const viewer = await assertAdmin("settings.manage");
    const data = generalSchema.parse(input);
    const current = await getTrackingConfig();
    const next = { ...current, ...data };
    await saveTrackingConfig(next, viewer.id);
    await audit({
      actorId: viewer.id,
      action: "tracking.config.update",
      targetType: "setting",
      targetId: "tracking",
      meta: {
        ga4Enabled: data.ga4Enabled,
        gtmEnabled: data.gtmEnabled,
        metaEnabled: data.metaEnabled,
        metaCapiEnabled: data.metaCapiEnabled,
        tiktokEnabled: data.tiktokEnabled,
        tiktokApiEnabled: data.tiktokApiEnabled,
        sendHashedIdentifiers: data.sendHashedIdentifiers,
        hashedChanged: current.sendHashedIdentifiers !== data.sendHashedIdentifiers,
      },
    });
    revalidatePath("/", "layout");
    return null;
  }, "Đã lưu cấu hình theo dõi.");
}

const tokenSchema = z.object({
  kind: z.enum(["meta", "tiktok"]),
  token: z.string().trim().max(1000),
  code: z.string().optional(),
});

function hint(token: string) {
  return token.length > 8 ? `••••${token.slice(-4)}` : "••••";
}

/** Đặt / xoá token CAPI hoặc Events API - cần mã 2FA. */
export async function saveTrackingToken(input: z.input<typeof tokenSchema>) {
  return runAction(
    async () => {
      const viewer = await assertAdmin("settings.manage");
      const data = tokenSchema.parse(input);
      await assertReauth(viewer.id, data.code);
      if (data.token && data.token.length < 20) throw new ActionError("Token có vẻ không hợp lệ (quá ngắn).");
      const current = await getTrackingConfig();
      const next =
        data.kind === "meta"
          ? {
              ...current,
              metaCapiTokenEnc: data.token ? encrypt(data.token) : null,
              metaCapiTokenHint: data.token ? hint(data.token) : null,
              metaCapiEnabled: data.token ? current.metaCapiEnabled : false,
            }
          : {
              ...current,
              tiktokAccessTokenEnc: data.token ? encrypt(data.token) : null,
              tiktokAccessTokenHint: data.token ? hint(data.token) : null,
              tiktokApiEnabled: data.token ? current.tiktokApiEnabled : false,
            };
      await saveTrackingConfig(next, viewer.id);
      await audit({
        actorId: viewer.id,
        action: data.token ? "tracking.token.set" : "tracking.token.remove",
        targetType: "setting",
        targetId: `tracking.${data.kind}`,
      });
      return null;
    },
    input.token ? "Đã lưu token." : "Đã xoá token.",
  );
}

/** Gửi sự kiện thử (dùng test event code nếu có) để kiểm tra kết nối. */
export async function sendTrackingTestEvent(input: { kind: "meta" | "tiktok" }) {
  return runAction(async () => {
    const viewer = await assertAdmin("settings.manage");
    const kind = z.enum(["meta", "tiktok"]).parse(input.kind);
    const { config, metaToken, tiktokToken } = await getServerSecrets();
    const origin = (await appBaseUrl()) || "http://localhost:3000";
    const event = {
      eventId: `test_${newId()}`,
      eventTime: Math.floor(Date.now() / 1000),
      url: `${origin}/`,
      ip: "203.113.0.1",
      userAgent: "Mozilla/5.0 (AI-CV test event)",
    };
    let r: { ok: boolean; error?: string };
    let name: string;
    if (kind === "meta") {
      const token = metaToken ?? null;
      if (!config.metaPixelId || !token)
        throw new ActionError("Cần Pixel ID, token CAPI và bật Conversions API trước khi gửi thử.");
      name = "PageView";
      r = await sendMetaEvent({
        pixelId: config.metaPixelId,
        token,
        apiVersion: config.metaApiVersion,
        event: { ...event, eventName: name },
        testEventCode: config.metaTestEventCode || null,
      });
    } else {
      const token = tiktokToken ?? null;
      if (!config.tiktokPixelId || !token)
        throw new ActionError("Cần Pixel ID, access token và bật Events API trước khi gửi thử.");
      name = "ViewContent";
      r = await sendTiktokEvent({
        pixelId: config.tiktokPixelId,
        token,
        event: { ...event, eventName: name },
        testEventCode: config.tiktokTestEventCode || null,
      });
    }
    await recordSendStatus(kind, {
      at: new Date().toISOString(),
      ok: r.ok,
      event: name,
      error: r.error ?? null,
      test: true,
    });
    await audit({
      actorId: viewer.id,
      action: "tracking.test",
      targetType: "setting",
      targetId: `tracking.${kind}`,
      meta: { ok: r.ok },
    });
    if (!r.ok) throw new ActionError(`Gửi thử thất bại: ${r.error ?? "không rõ lỗi"}`);
    return null;
  }, "Đã gửi sự kiện thử. Kiểm tra mục Test Events trong trình quản lý quảng cáo.");
}
