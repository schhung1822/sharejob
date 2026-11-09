"use server";

import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { googleConfigSummary, saveGoogleConfig } from "@/server/auth/google-config";

const schema = z.object({
  clientId: z
    .string()
    .trim()
    .regex(/^[\w-]+\.apps\.googleusercontent\.com$/, "Client ID có dạng ...apps.googleusercontent.com"),
  clientSecret: z.string().trim().max(200).optional().default(""),
  enabled: z.boolean(),
  code: z.string().max(10).optional(),
});

/** Lưu cấu hình đăng nhập Google. Lần đầu (chưa có cấu hình nào) không cần 2FA; thay cấu hình đang chạy thì cần 2FA. */
export async function saveGoogleAuthAction(input: z.input<typeof schema>) {
  return runAction(async () => {
    const admin = await assertAdmin("settings.manage");
    const data = schema.parse(input);
    const current = await googleConfigSummary();
    if (!current.hasSecret && !data.clientSecret)
      throw new ActionError("Nhập Client Secret.", { clientSecret: "Nhập Client Secret" });
    if (data.clientSecret && !/^[\w-]{10,}$/.test(data.clientSecret))
      throw new ActionError("Client Secret chưa đúng định dạng.", {
        clientSecret: "Client Secret chưa đúng định dạng",
      });
    // Đã có cấu hình đang chạy (trong Admin hoặc .env) thì mọi thay đổi đều cần 2FA
    if (
      (current.hasSecret || current.envConfigured) &&
      (data.clientSecret || data.clientId !== current.clientId || data.enabled !== current.enabled)
    ) {
      await assertReauth(admin.id, data.code);
    }
    await saveGoogleConfig(
      { clientId: data.clientId, clientSecret: data.clientSecret || null, enabled: data.enabled },
      admin.id,
    );
    await audit({
      actorId: admin.id,
      action: "settings.google_auth.save",
      meta: { enabled: data.enabled, secretChanged: Boolean(data.clientSecret) },
    });
    return { ok: true };
  }, "Đã lưu cấu hình đăng nhập Google.");
}
