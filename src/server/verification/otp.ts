import "server-only";
import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import type { VerificationChannel } from "@prisma/client";
import { db } from "@/lib/db";
import { emailHash, encrypt, hmac, normalizePhone, phoneHash } from "@/lib/crypto";
import { ActionError } from "@/lib/action";
import { formatNumber } from "@/lib/format";
import { PHONE_VERIFY_BUDGET_MESSAGE } from "@/lib/phone-verify";
import { getSetting } from "@/server/settings";

/**
 * Mã OTP xác minh email / SĐT.
 * - DB chỉ lưu HMAC(id:mã), không lưu mã gốc. Mã chỉ sống trong bộ nhớ tới lúc gửi xong.
 * - Không bao giờ log mã.
 * - Hàm thuần (sinh mã, hash, kiểm tra hạn/số lần/cooldown) tách riêng để unit test.
 */

const DAY_MS = 86_400_000;

/* ---------------- hàm thuần ---------------- */

/** Mã số ngẫu nhiên (CSPRNG), đủ `length` chữ số, giữ số 0 đứng đầu. */
export function generateOtp(length: number): string {
  const n = Math.min(Math.max(Math.trunc(length), 4), 8);
  return String(randomInt(0, 10 ** n)).padStart(n, "0");
}

export function otpHash(id: string, code: string): string {
  return hmac(`otp:${id}:${code}`);
}

/** So sánh hằng thời gian. */
export function otpMatches(id: string, code: string, codeHash: string): boolean {
  const a = Buffer.from(otpHash(id, code), "hex");
  const b = Buffer.from(codeHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isOtpExpired(expiresAt: Date, now: Date = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export function attemptsLeft(attempts: number, maxAttempts: number): number {
  return Math.max(0, maxAttempts - attempts);
}

/** Số giây còn phải chờ trước khi được gửi lại (0 = gửi được). */
export function cooldownRemainingSec(
  lastSentAt: Date | null | undefined,
  cooldownSec: number,
  now = new Date(),
): number {
  if (!lastSentAt) return 0;
  const left = Math.ceil((lastSentAt.getTime() + cooldownSec * 1000 - now.getTime()) / 1000);
  return Math.max(0, left);
}

/** SĐT di động Việt Nam: 10 số, đầu 03/05/07/08/09. Nhận vào số đã chuẩn hoá. */
export function isVietnamMobile(phone: string): boolean {
  return /^0[35789]\d{8}$/.test(phone);
}

export function normalizeOtpInput(code: string): string {
  return code.replace(/\D/g, "");
}

/** Chuẩn hoá địa chỉ nhận theo kênh + hash tra cứu. */
export function otpTarget(channel: VerificationChannel, raw: string): { value: string; hash: string } {
  if (channel === "EMAIL") {
    const value = raw.trim().toLowerCase();
    return { value, hash: emailHash(value) };
  }
  const value = normalizePhone(raw);
  return { value, hash: phoneHash(value) };
}

export type OtpRowState = "missing" | "consumed" | "expired" | "exhausted" | "ok";

/**
 * Trạng thái của mã MỚI NHẤT (user + kênh). Chỉ mã mới nhất được xét - không bao giờ lùi về mã cũ hơn,
 * kể cả khi mã mới nhất đã dùng / hết hạn / hết lượt thử.
 */
export function otpRowState(
  row: { consumedAt: Date | null; expiresAt: Date; attempts: number } | null | undefined,
  maxAttempts: number,
  now: Date = new Date(),
): OtpRowState {
  if (!row) return "missing";
  if (row.consumedAt) return "consumed";
  if (isOtpExpired(row.expiresAt, now)) return "expired";
  if (attemptsLeft(row.attempts, maxAttempts) === 0) return "exhausted";
  return "ok";
}

/* ---------------- DB ---------------- */

export type IssuedOtp = { id: string; code: string; expiresAt: Date; ttlMinutes: number; cooldownSec: number };

/**
 * Kiểm tra giới hạn, vô hiệu mã cũ, tạo mã mới. Trả mã gốc để gửi đi (KHÔNG log).
 * Chạy trong transaction có advisory lock theo (user, kênh) và theo địa chỉ nhận, nên các yêu cầu
 * gửi song song được xếp hàng và kiểm tra lại cooldown / số lần gửi - không thể có 2 mã sống cùng lúc.
 * Ném ActionError (tiếng Việt) khi vượt giới hạn.
 * `dailyBudget` (tuỳ chọn): trần số mã của cả kênh này trên TOÀN hệ thống trong 24 giờ - chỉ luồng xác minh tài khoản đặt,
 * để nhiều tài khoản cùng nhau không bắt hệ thống gửi tin tới số lạ và đốt phí ZNS.
 */
export async function issueOtp(input: {
  userId: string;
  channel: VerificationChannel;
  target: string;
  ip?: string | null;
  dailyBudget?: number;
}): Promise<IssuedOtp> {
  const cfg = await getSetting("verification");
  const { value, hash } = otpTarget(input.channel, input.target);
  const id = randomUUID();
  const code = generateOtp(cfg.otpLength);
  const targetEnc = encrypt(value);
  const ipHash = input.ip ? hmac(`ip:${input.ip}`) : null;

  const expiresAt = await db.$transaction(async (tx) => {
    // Thứ tự khoá cố định (user+kênh trước, địa chỉ sau) để tránh deadlock.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`otp:${input.userId}:${input.channel}`}))`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`otp-target:${hash}`}))`;

    const now = new Date();
    const since = new Date(now.getTime() - DAY_MS);
    const [last, sentByUser, sentToTarget, sentAll] = await Promise.all([
      tx.verificationCode.findFirst({
        where: { userId: input.userId, channel: input.channel },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { createdAt: true },
      }),
      tx.verificationCode.count({
        where: { userId: input.userId, channel: input.channel, createdAt: { gte: since } },
      }),
      tx.verificationCode.count({ where: { targetHash: hash, createdAt: { gte: since } } }),
      input.dailyBudget === undefined
        ? Promise.resolve(0)
        : tx.verificationCode.count({ where: { channel: input.channel, createdAt: { gte: since } } }),
    ]);

    const wait = cooldownRemainingSec(last?.createdAt, cfg.resendCooldownSec, now);
    if (wait > 0) throw new ActionError(`Bạn chờ ${formatNumber(wait)} giây rồi gửi lại mã nhé.`);
    if (sentByUser >= cfg.maxSendsPerDay || sentToTarget >= cfg.maxSendsPerDay)
      throw new ActionError("Bạn đã yêu cầu quá nhiều mã trong 24 giờ. Bạn thử lại vào ngày mai nhé.");
    if (input.dailyBudget !== undefined && sentAll >= input.dailyBudget)
      throw new ActionError(PHONE_VERIFY_BUDGET_MESSAGE);

    const exp = new Date(now.getTime() + cfg.otpTtlMinutes * 60_000);
    await tx.verificationCode.updateMany({
      where: { userId: input.userId, channel: input.channel, consumedAt: null },
      data: { consumedAt: now },
    });
    await tx.verificationCode.create({
      data: {
        id,
        userId: input.userId,
        channel: input.channel,
        targetHash: hash,
        targetEnc,
        codeHash: otpHash(id, code),
        expiresAt: exp,
        createdAt: now,
        ipHash,
      },
    });
    return exp;
  });

  return { id, code, expiresAt, ttlMinutes: cfg.otpTtlMinutes, cooldownSec: cfg.resendCooldownSec };
}

/** Gửi thất bại → bỏ mã để không tính vào giới hạn gửi (lỗi do hệ thống, không phải người dùng). */
export async function discardOtp(id: string) {
  await db.verificationCode.deleteMany({ where: { id } });
}

const EXPIRED_MSG = "Mã đã hết hạn hoặc không còn hiệu lực. Bạn gửi lại mã mới nhé.";

function newestOtp(userId: string, channel: VerificationChannel) {
  return db.verificationCode.findFirst({
    where: { userId, channel },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      codeHash: true,
      attempts: true,
      expiresAt: true,
      consumedAt: true,
      createdAt: true,
      targetEnc: true,
      targetHash: true,
    },
  });
}

/** Vô hiệu mọi mã chưa dùng của user + kênh. */
async function consumeAll(userId: string, channel: VerificationChannel, now: Date) {
  await db.verificationCode.updateMany({ where: { userId, channel, consumedAt: null }, data: { consumedAt: now } });
}

/**
 * Kiểm tra mã người dùng nhập với mã MỚI NHẤT của user + kênh (không lùi về mã cũ).
 * Đúng → đánh dấu đã dùng, trả địa chỉ đã xác minh (mã hoá + hash).
 * Sai → tăng số lần thử (nguyên tử, không vượt maxAttempts kể cả khi gửi song song).
 */
export async function checkOtp(input: {
  userId: string;
  channel: VerificationChannel;
  code: string;
}): Promise<{ targetEnc: string; targetHash: string }> {
  const cfg = await getSetting("verification");
  const code = normalizeOtpInput(input.code);
  const now = new Date();
  const row = await newestOtp(input.userId, input.channel);
  const state = otpRowState(row, cfg.maxAttempts, now);
  if (!row || state !== "ok") {
    if (state === "expired" || state === "exhausted") await consumeAll(input.userId, input.channel, now);
    throw new ActionError(EXPIRED_MSG);
  }

  // Giữ chỗ 1 lần thử trước khi so sánh để chặn dò mã song song.
  const slot = await db.verificationCode.updateMany({
    where: { id: row.id, consumedAt: null, attempts: { lt: cfg.maxAttempts } },
    data: { attempts: { increment: 1 } },
  });
  if (slot.count === 0) {
    await consumeAll(input.userId, input.channel, now);
    throw new ActionError(EXPIRED_MSG);
  }

  if (!code || !otpMatches(row.id, code, row.codeHash)) {
    const left = attemptsLeft(row.attempts + 1, cfg.maxAttempts);
    if (left === 0) {
      await consumeAll(input.userId, input.channel, now);
      throw new ActionError("Bạn đã nhập sai quá số lần cho phép. Bạn gửi lại mã mới nhé.");
    }
    throw new ActionError(`Mã chưa đúng. Bạn còn ${formatNumber(left)} lần thử.`);
  }

  const used = await db.verificationCode.updateMany({
    where: { id: row.id, consumedAt: null },
    data: { consumedAt: now },
  });
  if (used.count === 0) throw new ActionError(EXPIRED_MSG);
  return { targetEnc: row.targetEnc, targetHash: row.targetHash };
}

/** Mã đang chờ nhập (để trang hiển thị lại ô nhập mã + đếm ngược sau khi tải lại). Chỉ xét mã mới nhất. */
export async function pendingOtp(
  userId: string,
  channel: VerificationChannel,
): Promise<{ resendInSec: number; targetEnc: string } | null> {
  const cfg = await getSetting("verification");
  const row = await newestOtp(userId, channel);
  if (!row || otpRowState(row, cfg.maxAttempts) !== "ok") return null;
  return { resendInSec: cooldownRemainingSec(row.createdAt, cfg.resendCooldownSec), targetEnc: row.targetEnc };
}
