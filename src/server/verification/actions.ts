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
});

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
    const hash = phoneHash(phone);
    const owner = await db.user.findFirst({ where: { verifiedPhoneHash: hash }, select: { id: true } });
    if (owner && owner.id !== viewer.id)
      throw new ActionError("Số điện thoại này đã được xác minh ở tài khoản khác.", {
        phone: "Số này đã được xác minh ở tài khoản khác.",
      });
    if (owner && owner.id === viewer.id)
      throw new ActionError("Số điện thoại này đã được xác minh cho tài khoản của bạn.");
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
