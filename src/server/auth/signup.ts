"use server";

import { googleImageUrl } from "@/lib/avatar";
import { z } from "zod";
import { db } from "@/lib/db";
import { emailHash, encrypt, encryptOptional } from "@/lib/crypto";
import { ActionError, runAction } from "@/lib/action";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { clientIp } from "@/lib/client-ip";
import { addAttempt } from "@/server/auth/attempts";
import { signIn, unstable_update } from "@/auth";
import { getAuthState, getViewer } from "@/server/auth/session";
import { getPublishedDoc, needsReconsent, recordConsent } from "@/server/legal";
import { audit } from "@/server/audit";
import { getSetting } from "@/server/settings";
import { ensureAdminBootstrap } from "@/server/auth/login";
import { recordAcquisition } from "@/server/tracking/acquisition";
import { loadSignupPartnerOffer } from "@/server/partners/consent";
import { trackServerEvent } from "@/server/tracking/server-events";

const signupSchema = z.object({
  acceptTerms: z.literal(true, { error: "Bạn cần đồng ý Điều khoản dịch vụ và Chính sách bảo mật." }),
  confirmAge: z.literal(true, { error: "Bạn cần xác nhận đủ 16 tuổi." }),
  /** Mã băm câu đồng ý được tính cho đối tác, chỉ có khi người đăng ký tự tích ô tuỳ chọn đó */
  partnerConsent: z.string().max(100).optional(),
});

export async function completeSignup(input: z.input<typeof signupSchema>) {
  return runAction(async () => {
    const st = await getAuthState();
    if (st.state !== "pending") throw new ActionError("Phiên đăng ký không hợp lệ. Bạn đăng nhập lại nhé.");
    const features = await getSetting("features");
    if (!features.allowSignup) throw new ActionError("Hệ thống đang tạm dừng nhận đăng ký mới.");
    const { partnerConsent } = signupSchema.parse(input);
    const [terms, privacy] = await Promise.all([getPublishedDoc("TERMS"), getPublishedDoc("PRIVACY")]);
    if (!terms || !privacy) throw new ActionError("Hệ thống chưa công bố điều khoản. Bạn thử lại sau nhé.");

    const hash = emailHash(st.email);
    const exists = await db.user.findUnique({ where: { emailHash: hash } });
    // Tài khoản cũ đang chờ job xoá (status DELETED): KHÔNG xoá tắt ở đây - job privacy.erase còn phải tách
    // danh tính bản ghi đồng ý/yêu cầu dữ liệu, gửi xác nhận và đóng yêu cầu xoá. Job chạy xong thì đăng ký lại được.
    if (exists?.status === "DELETED")
      throw new ActionError("Tài khoản cũ của email này đang được xoá. Bạn thử đăng ký lại sau ít phút nhé.");
    if (exists) throw new ActionError("Email này đã có tài khoản. Bạn đăng nhập lại nhé.");

    const partner = partnerConsent ? await loadSignupPartnerOffer() : null;
    if (partnerConsent && partner?.hash !== partnerConsent)
      throw new ActionError("Nội dung vừa thay đổi. Bạn tải lại trang rồi đọc lại nhé.");

    // Đăng nhập Google / link một lần gửi qua email = email đã được xác minh (dùng cho tính năng MCP)
    const verification = await getSetting("verification");
    const emailProven = st.authSub?.startsWith("google:") || st.authSub?.startsWith("link:");
    const user = await db.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          emailVerifiedAt: verification.trustSignInEmail && emailProven ? new Date() : null,
          googleSub: st.authSub?.startsWith("google:") ? st.authSub : null,
          emailHash: hash,
          emailEnc: encrypt(st.email.toLowerCase()),
          nameEnc: encryptOptional(st.name),
          imageUrl: googleImageUrl(st.image),
          // Theo quyết định của chủ dịch vụ: đồng ý Điều khoản (mục 7.2) bao gồm nhận email/ZNS giới thiệu.
          // Người dùng huỷ từng kênh tại /app/thong-bao hoặc liên kết huỷ trong tin.
          marketingEmail: true,
          marketingZns: true,
          lastLoginAt: new Date(),
        },
      });
      await recordConsent(u.id, "TERMS", true, terms, tx);
      await recordConsent(u.id, "PRIVACY", true, privacy, tx);
      await recordConsent(u.id, "AGE_16", true, null, tx);
      // Bằng chứng: đồng ý nhận tin gắn với đúng phiên bản Điều khoản đã chấp nhận
      await recordConsent(u.id, "MARKETING_EMAIL", true, terms, tx);
      await recordConsent(u.id, "MARKETING_ZNS", true, terms, tx);
      return u;
    });
    await ensureAdminBootstrap(user.id, st.email);
    await audit({ actorId: user.id, action: "user.signup", targetType: "user", targetId: user.id });
    await recordAcquisition(user.id);
    // Sự đồng ý gắn vào bản ghi nguồn đăng ký; không ghi được nguồn thì không ghi đồng ý
    if (partner) {
      const { count } = await db.acquisition.updateMany({
        where: { userId: user.id },
        data: { partnerConsentSlug: partner.slug },
      });
      if (count)
        await recordConsent(
          user.id,
          "PARTNER_STATS",
          true,
          { version: partner.privacyVersion, contentHash: partner.hash },
          db,
          partner.slug,
        );
    }
    // Cùng eventId cho first-party, CAPI (server) và pixel (client) để khử trùng lặp
    const eventId = await trackServerEvent("sign_up", { userId: user.id, path: "/dang-ky/hoan-tat" });
    await unstable_update({});
    // Bước tiếp theo: chọn vai trò. Trang đó đọc cookie để gợi ý vai trò và quay lại việc đang dở.
    return { redirectTo: "/chon-vai-tro", eventId };
  });
}

const reconsentSchema = z.object({ accept: z.literal(true, { error: "Bạn cần đồng ý để tiếp tục sử dụng dịch vụ." }) });

export async function acceptReconsent(input: { accept: boolean }) {
  return runAction(async () => {
    const viewer = await getViewer();
    if (!viewer) throw new ActionError("Phiên đăng nhập đã hết hạn.");
    reconsentSchema.parse(input);
    const pending = await needsReconsent(viewer.id);
    for (const p of pending) {
      const doc = await getPublishedDoc(p.type);
      if (doc) await recordConsent(viewer.id, p.type, true, doc);
    }
    await audit({ actorId: viewer.id, action: "user.reconsent", targetType: "user", targetId: viewer.id });
    return { redirectTo: viewer.admin ? "/admin" : "/app" };
  });
}

export async function googleSignIn() {
  await signIn("google", { redirectTo: "/bat-dau" });
}

export async function devSignIn(formData: FormData) {
  await signIn("dev", {
    email: String(formData.get("email") ?? ""),
    name: String(formData.get("name") ?? ""),
    redirectTo: "/bat-dau",
  });
}

export async function loginLinkSignIn(formData: FormData) {
  try {
    await signIn("login-link", { token: String(formData.get("token") ?? "").slice(0, 100), redirectTo: "/bat-dau" });
  } catch (e) {
    // Link sai/đã dùng/hết hạn: về trang đăng nhập kèm thông báo thay vì lỗi 500
    if (e instanceof AuthError) redirect("/dang-nhap?error=CredentialsSignin");
    throw e;
  }
}

const PW_ERRORS = new Set(["invalid", "totp_required", "totp_invalid", "locked"]);
/** Giới hạn theo IP cho form đăng nhập mật khẩu (bổ sung cho khoá theo tài khoản): chống dò nhiều email và tải CPU scrypt. */
const PW_IP_LIMIT = 30;
const PW_IP_WINDOW_SEC = 15 * 60;

/**
 * Đăng nhập quản trị bằng email + mật khẩu (+ mã 2FA). Thành công → chuyển tới /admin;
 * lỗi → trả mã lỗi để form giữ nguyên email/mật khẩu và hỏi thêm mã 2FA khi cần.
 */
export async function adminPasswordSignIn(input: {
  email: string;
  password: string;
  code?: string;
}): Promise<{ error: string }> {
  const ip = clientIp(await headers()) ?? "unknown";
  if ((await addAttempt(`auth:pw:ip:${ip}`, PW_IP_WINDOW_SEC)) > PW_IP_LIMIT) return { error: "rate_limited" };
  try {
    await signIn("admin-password", {
      email: String(input?.email ?? "").slice(0, 200),
      password: String(input?.password ?? "").slice(0, 200),
      code: String(input?.code ?? "").slice(0, 10),
      redirectTo: "/bat-dau", // ghi lần đăng nhập rồi chuyển tới /admin
    });
  } catch (e) {
    if (e instanceof AuthError) {
      const code = (e as AuthError & { code?: string }).code ?? "invalid";
      return { error: PW_ERRORS.has(code) ? code : "invalid" };
    }
    throw e; // NEXT_REDIRECT khi đăng nhập thành công
  }
  return { error: "invalid" };
}
