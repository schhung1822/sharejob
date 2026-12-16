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
import { getPublishedDoc, hashContent, recordConsent } from "@/server/legal";
import { getSetting } from "@/server/settings";
import {
  PHONE_CONSENT_STALE_MESSAGE,
  PHONE_VERIFY_CLOSED_MESSAGE,
  PHONE_VERIFY_PATH,
  accountPhoneConsentText,
  phoneVerifyAppliesTo,
} from "@/lib/phone-verify";
import { checkOtp, discardOtp, isVietnamMobile, issueOtp } from "./otp";
import { deliverOtp } from "./deliver";
import { loadPhoneAccountGate } from "./account";

/**
 * Xác minh email + SĐT. Email chỉ phục vụ Kết nối AI (MCP). SĐT có hai mục đích: Kết nối AI ("mcp", luồng gốc) và xác
 * minh tài khoản ứng viên / cộng tác viên ("account", đợt 4, chỉ mở khi qua `loadPhoneAccountGate`). Số đã xác minh là của
 * tài khoản nên dùng chung cho cả hai. Mọi action tự kiểm tra đăng nhập.
 */

const PAGE = "/app/ket-noi-ai";

/** Số đã xác minh hiện ở cả trang Kết nối AI, trang xác minh số điện thoại và trang Tài khoản. */
function revalidatePhonePages() {
  for (const p of [PAGE, PHONE_VERIFY_PATH, "/app/tai-khoan"]) revalidatePath(p);
}

export type OtpSent = { target: string; resendInSec: number; ttlMinutes: number };

async function requestIp(): Promise<string | null> {
  try {
    return clientIp(await headers());
  } catch {
    return null;
  }
}

async function sendOtp(
  userId: string,
  channel: "EMAIL" | "ZNS",
  target: string,
  opts: { dailyBudget?: number } = {},
): Promise<OtpSent> {
  const issued = await issueOtp({ userId, channel, target, ip: await requestIp(), dailyBudget: opts.dailyBudget });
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
  /** Mục đích: Kết nối AI (mặc định, luồng gốc) hoặc xác minh tài khoản ứng viên / cộng tác viên. */
  purpose: z.enum(["mcp", "account"]).default("mcp"),
  /** Mã băm của câu đồng ý người dùng đã đọc (bắt buộc với "account"): máy chủ dựng lại câu và từ chối nếu khác. */
  consentHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
});

/**
 * Ghi đồng ý xử lý SĐT (có IP/UA). Luồng Kết nối AI gắn phiên bản Chính sách bảo mật đang công bố; luồng xác minh tài khoản
 * ("account") gắn mã băm của đúng câu đồng ý đã hiển thị và `refId` = "account". Không ghi trùng khi đồng ý gần nhất còn
 * hiệu lực và cùng nội dung.
 */
async function ensurePhoneConsent(userId: string, account?: { version: string; contentHash: string }) {
  const last = await db.consentRecord.findFirst({
    where: { userId, type: "PHONE_VERIFICATION" },
    orderBy: { createdAt: "desc" },
    select: { granted: true, contentHash: true },
  });
  if (last?.granted && (!account || last.contentHash === account.contentHash)) return;
  await recordConsent(
    userId,
    "PHONE_VERIFICATION",
    true,
    account ?? (await getPublishedDoc("PRIVACY")),
    db,
    account ? "account" : undefined,
  );
}

/* ---------------- Email ---------------- */

export async function sendEmailOtp() {
  return runAction(async () => {
    const viewer = await assertUser();
    const user = await db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { emailVerifiedAt: true } });
    if (user.emailVerifiedAt) throw new ActionError("Email của bạn đã được xác minh.");
    // Email chỉ phục vụ Kết nối AI - tắt tính năng thì không gửi tin (tránh tốn phí).
    if (!(await getSetting("mcp")).enabled) throw new ActionError("Tính năng Kết nối AI đang tạm tắt.");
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
    const { phone, purpose, consentHash } = phoneSchema.parse(input);
    // Mỗi mục đích có cổng riêng: Kết nối AI phải đang bật; xác minh tài khoản phải qua công tắc Admin + phiên bản chính sách.
    let account: { version: string; contentHash: string } | undefined;
    let dailyBudget: number | undefined;
    if (purpose === "account") {
      const gate = await loadPhoneAccountGate();
      if (!gate.open) throw new ActionError(PHONE_VERIFY_CLOSED_MESSAGE);
      if (!viewer.admin && !viewer.roles.some(phoneVerifyAppliesTo))
        throw new ActionError("Xác minh số điện thoại dành cho ứng viên và cộng tác viên.");
      const [company, cfg] = await Promise.all([getSetting("company"), getSetting("accountVerification")]);
      const expected = hashContent(accountPhoneConsentText(company.name));
      if (consentHash !== expected) throw new ActionError(PHONE_CONSENT_STALE_MESSAGE);
      account = { version: gate.privacyVersion, contentHash: expected };
      dailyBudget = cfg.dailyOtpBudget;
    } else if (!(await getSetting("mcp")).enabled) {
      throw new ActionError("Tính năng Kết nối AI đang tạm tắt.");
    }
    // Chỉ báo khi là SĐT của chính tài khoản này. KHÔNG báo "đã xác minh ở tài khoản khác" ở bước gửi:
    // bước này chưa chứng minh người dùng giữ số, nên sẽ thành công cụ dò SĐT nào đã đăng ký dịch vụ.
    // Số trùng bị chặn ở bước nhập mã (ràng buộc unique → thông báo sau khi đã chứng minh giữ số).
    const mine = await db.user.findFirst({
      where: { id: viewer.id, verifiedPhoneHash: phoneHash(phone) },
      select: { id: true },
    });
    if (mine) throw new ActionError("Số điện thoại này đã được xác minh cho tài khoản của bạn.");
    await ensurePhoneConsent(viewer.id, account);
    return sendOtp(viewer.id, "ZNS", phone, { dailyBudget });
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
    revalidatePhonePages();
    return { verified: true };
  }, "Đã xác minh số điện thoại.");
}

/** Rút đồng ý: gỡ SĐT đã xác minh. Khoá MCP ngừng hoạt động nếu Cài đặt bắt buộc xác minh SĐT. */
export async function removeVerifiedPhone() {
  return runAction(async () => {
    const viewer = await assertUser();
    const now = new Date();
    const privacy = await getPublishedDoc("PRIVACY");
    // Số đã xoá thì bản ghi rút đồng ý phải có: cùng một giao dịch, không để mất bằng chứng nếu ghi lỗi giữa chừng.
    await db.$transaction(async (tx) => {
      const r = await tx.user.updateMany({
        where: { id: viewer.id, verifiedPhoneHash: { not: null } },
        data: { phoneVerifiedAt: null, verifiedPhoneEnc: null, verifiedPhoneHash: null },
      });
      if (r.count === 0) throw new ActionError("Tài khoản chưa có số điện thoại đã xác minh.");
      await tx.verificationCode.updateMany({
        where: { userId: viewer.id, channel: "ZNS", consumedAt: null },
        data: { consumedAt: now },
      });
      // Bản rút nối với đúng bản đồng ý gần nhất (cùng mã băm câu đã đọc, cùng refId); chưa có thì dùng Chính sách hiện hành.
      const last = await tx.consentRecord.findFirst({
        where: { userId: viewer.id, type: "PHONE_VERIFICATION", granted: true },
        orderBy: { createdAt: "desc" },
        select: { documentVersion: true, contentHash: true, refId: true },
      });
      const doc =
        last?.contentHash && last.documentVersion
          ? { version: last.documentVersion, contentHash: last.contentHash }
          : privacy;
      await recordConsent(viewer.id, "PHONE_VERIFICATION", false, doc, tx, last?.refId ?? undefined);
    });
    await invalidateKeyCache({ userId: viewer.id });
    await audit({ actorId: viewer.id, action: "verification.phone.remove", targetType: "user", targetId: viewer.id });
    revalidatePhonePages();
    return { removed: true };
  }, "Đã gỡ số điện thoại đã xác minh.");
}
