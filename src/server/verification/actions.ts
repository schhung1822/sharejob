"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { decrypt, maskEmail, maskPhone, normalizePhone, phoneHash } from "@/lib/crypto";
import { ActionError, runAction } from "@/lib/action";
import { clientIp } from "@/lib/client-ip";
import { assertUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { invalidateKeyCache } from "@/server/mcp/keys";
import { getPublishedDoc, recordConsent } from "@/server/legal";
import { getSetting } from "@/server/settings";
import { checkOtp, discardOtp, isVietnamMobile, issueOtp } from "./otp";
import { deliverOtp } from "./deliver";

/** Xác minh email + SĐT cho tính năng Kết nối AI (MCP). Mọi action tự kiểm tra đăng nhập. */

const PAGE = "/app/ket-noi-ai";

export type OtpSent = { target: string; resendInSec: number; ttlMinutes: number };

async function requestIp(): Promise<string | null> {
  try {
    return clientIp(await headers());
  } catch {
    return null;
  }
}

async function sendOtp(userId: string, channel: "EMAIL" | "ZNS", target: string): Promise<OtpSent> {
  // Xác minh chỉ phục vụ Kết nối AI - tắt tính năng thì không gửi tin (tránh tốn phí ZNS).
  if (!(await getSetting("mcp")).enabled) throw new ActionError("Tính năng Kết nối AI đang tạm tắt.");
  const issued = await issueOtp({ userId, channel, target, ip: await requestIp() });
  try {
    await deliverOtp({ userId, channel, target, code: issued.code, ttlMinutes: issued.ttlMinutes });
  } catch (e) {
    await discardOtp(issued.id);
    throw e;
  }
  return {
    target: channel === "EMAIL" ? maskEmail(target) : maskPhone(target),
    resendInSec: issued.cooldownSec,
    ttlMinutes: issued.ttlMinutes,
  };
}

const codeSchema = z.object({
  code: z
    .string()
    .transform((s) => s.replace(/\D/g, ""))
    .pipe(z.string().regex(/^\d{4,8}$/, "Mã xác minh gồm các chữ số trong tin bạn nhận được.")),
});

const phoneSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(1, "Nhập số điện thoại.")
    .max(20, "Số điện thoại cần 10 chữ số, bắt đầu bằng 0.")
    .transform((s) => normalizePhone(s))
    .refine(isVietnamMobile, "Số điện thoại cần 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09."),
  /** Đồng ý riêng cho việc xử lý SĐT để xác minh (Luật BVDLCN 91/2025) - ô không tích sẵn. */
  consent: z.literal(true, { error: "Bạn cần đồng ý để chúng tôi xử lý số điện thoại cho việc xác minh." }),
});

/** Ghi đồng ý xử lý SĐT (gắn phiên bản Chính sách bảo mật đang công bố, có IP/UA). Không ghi trùng khi đang còn hiệu lực. */
async function ensurePhoneConsent(userId: string) {
  const last = await db.consentRecord.findFirst({
    where: { userId, type: "PHONE_VERIFICATION" },
    orderBy: { createdAt: "desc" },
    select: { granted: true },
  });
  if (last?.granted) return;
  await recordConsent(userId, "PHONE_VERIFICATION", true, await getPublishedDoc("PRIVACY"));
}

/* ---------------- Email ---------------- */

export async function sendEmailOtp() {
  return runAction(async () => {
    const viewer = await assertUser();
    const user = await db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { emailVerifiedAt: true } });
    if (user.emailVerifiedAt) throw new ActionError("Email của bạn đã được xác minh.");
    return sendOtp(viewer.id, "EMAIL", viewer.email);
  }, "Đã gửi mã xác minh tới email của bạn.");
}

export async function verifyEmailOtp(input: z.input<typeof codeSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { code } = codeSchema.parse(input);
    const res = await checkOtp({ userId: viewer.id, channel: "EMAIL", code });
    const current = await db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { emailHash: true } });
    if (res.targetHash !== current.emailHash)
      throw new ActionError("Email đăng nhập đã thay đổi. Bạn gửi lại mã mới nhé.");
    await db.user.update({ where: { id: viewer.id }, data: { emailVerifiedAt: new Date() } });
    await invalidateKeyCache({ userId: viewer.id });
    await audit({ actorId: viewer.id, action: "verification.email", targetType: "user", targetId: viewer.id });
    revalidatePath(PAGE);
    return { verified: true };
  }, "Đã xác minh email.");
}

/* ---------------- SĐT (OTP qua Zalo ZNS) ---------------- */

export async function sendPhoneOtp(input: z.input<typeof phoneSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { phone } = phoneSchema.parse(input);
    // Chỉ báo khi là SĐT của chính tài khoản này. KHÔNG báo "đã xác minh ở tài khoản khác" ở bước gửi:
    // bước này chưa chứng minh người dùng giữ số, nên sẽ thành công cụ dò SĐT nào đã đăng ký dịch vụ.
    // Số trùng bị chặn ở bước nhập mã (ràng buộc unique → thông báo sau khi đã chứng minh giữ số).
    const mine = await db.user.findFirst({
      where: { id: viewer.id, verifiedPhoneHash: phoneHash(phone) },
      select: { id: true },
    });
    if (mine) throw new ActionError("Số điện thoại này đã được xác minh cho tài khoản của bạn.");
    await ensurePhoneConsent(viewer.id);
    return sendOtp(viewer.id, "ZNS", phone);
  }, "Đã gửi mã xác minh qua Zalo.");
}

export async function verifyPhoneOtp(input: z.input<typeof codeSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { code } = codeSchema.parse(input);
    const res = await checkOtp({ userId: viewer.id, channel: "ZNS", code });
    // targetHash luôn tính từ số đã chuẩn hoá - kiểm tra lại cho chắc trước khi ghi.
    if (phoneHash(decrypt(res.targetEnc)) !== res.targetHash) throw new ActionError("Mã không hợp lệ.");
    try {
      await db.user.update({
        where: { id: viewer.id },
        data: { phoneVerifiedAt: new Date(), verifiedPhoneEnc: res.targetEnc, verifiedPhoneHash: res.targetHash },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
        throw new ActionError("Số điện thoại này đã được xác minh ở tài khoản khác.");
      throw e;
    }
    await invalidateKeyCache({ userId: viewer.id });
    await audit({ actorId: viewer.id, action: "verification.phone", targetType: "user", targetId: viewer.id });
    revalidatePath(PAGE);
    return { verified: true };
  }, "Đã xác minh số điện thoại.");
}

/** Rút đồng ý: gỡ SĐT đã xác minh. Khoá MCP ngừng hoạt động nếu Cài đặt bắt buộc xác minh SĐT. */
export async function removeVerifiedPhone() {
  return runAction(async () => {
    const viewer = await assertUser();
    const now = new Date();
    const [r] = await db.$transaction([
      db.user.updateMany({
        where: { id: viewer.id, verifiedPhoneHash: { not: null } },
        data: { phoneVerifiedAt: null, verifiedPhoneEnc: null, verifiedPhoneHash: null },
      }),
      db.verificationCode.updateMany({
        where: { userId: viewer.id, channel: "ZNS", consumedAt: null },
        data: { consumedAt: now },
      }),
    ]);
    if (r.count === 0) throw new ActionError("Tài khoản chưa có số điện thoại đã xác minh.");
    await recordConsent(viewer.id, "PHONE_VERIFICATION", false, await getPublishedDoc("PRIVACY"));
    await invalidateKeyCache({ userId: viewer.id });
    await audit({ actorId: viewer.id, action: "verification.phone.remove", targetType: "user", targetId: viewer.id });
    revalidatePath(PAGE);
    return { removed: true };
  }, "Đã gỡ số điện thoại đã xác minh.");
}
