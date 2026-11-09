"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { encrypt } from "@/lib/crypto";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { appBaseUrl } from "@/server/mcp/url";
import {
  GTM_ID_RE,
  META_PIXEL_RE,
  TIKTOK_PIXEL_RE,
  getServerSecrets,
  getTrackingConfig,
  recordSendStatus,
  saveTrackingConfig,
} from "./config";
import { newId } from "./collect";
import { sendMetaEvent } from "./meta-capi";
import { sendTiktokEvent } from "./tiktok";

const idOrEmpty = (re: RegExp, msg: string) =>
  z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || re.test(v), msg);

const generalSchema = z
  .object({
    firstPartyEnabled: z.boolean(),
    gtmEnabled: z.boolean(),
    gtmId: idOrEmpty(GTM_ID_RE, "GTM ID dạng GTM-XXXXXXX"),
    metaEnabled: z.boolean(),
    metaPixelId: z
      .string()
      .trim()
      .refine((v) => v === "" || META_PIXEL_RE.test(v), "Meta Pixel ID gồm 8-20 chữ số"),
    metaCapiEnabled: z.boolean(),
    metaTestEventCode: z.string().trim().max(40),
    metaApiVersion: z
      .string()
      .trim()
      .regex(/^v\d{2}\.\d$/, "Phiên bản Graph API dạng v23.0"),
    tiktokEnabled: z.boolean(),
    tiktokPixelId: idOrEmpty(TIKTOK_PIXEL_RE, "TikTok Pixel ID gồm 10-30 ký tự chữ in hoa và số"),
    tiktokApiEnabled: z.boolean(),
    tiktokTestEventCode: z.string().trim().max(40),
    sendHashedIdentifiers: z.boolean(),
  })
  .superRefine((v, ctx) => {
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
