import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { verify as verifyTotp } from "otplib";
import { db } from "@/lib/db";
import { decrypt, emailHash } from "@/lib/crypto";
import { audit } from "@/server/audit";

/**
 * Đăng nhập quản trị bằng email + mật khẩu (song song với Google và link một lần).
 * - Chỉ tài khoản có quyền quản trị mới đăng nhập được bằng mật khẩu; ứng viên dùng Google.
 * - Hash scrypt (node:crypto, không thêm thư viện), muối ngẫu nhiên, so sánh thời gian hằng.
 * - Sai 5 lần liên tiếp → khoá 15 phút. Đã bật 2FA thì bắt nhập mã 6 số.
 */
export { PASSWORD_MIN, passwordProblem } from "@/server/auth/password-rules";

const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;
export const MAX_FAILED = 5;
export const LOCK_MS = 15 * 60_000;

function scrypt(pw: string, salt: Buffer, opts: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(pw.normalize("NFKC"), salt, KEYLEN, opts, (e, k) => (e ? reject(e) : resolve(k))),
  );
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassword(pw: string, stored: string | null | undefined): Promise<boolean> {
  // Không có hash vẫn chạy scrypt để thời gian phản hồi giống nhau (không lộ email nào có mật khẩu)
  const parts = (stored ?? "").split("$");
  const ok = parts.length === 6 && parts[0] === "scrypt";
  const n = ok ? Number(parts[1]) : N;
  const r = ok ? Number(parts[2]) : R;
  const p = ok ? Number(parts[3]) : P;
  const salt = ok ? Buffer.from(parts[4]!, "base64url") : randomBytes(16);
  const expected = ok ? Buffer.from(parts[5]!, "base64url") : randomBytes(KEYLEN);
  if (![n, r, p].every((x) => Number.isInteger(x) && x > 0) || n > 1 << 20) return false;
  const key = await scrypt(pw, salt, { N: n, r, p, maxmem: 256 * 1024 * 1024 });
  return ok && key.length === expected.length && timingSafeEqual(key, expected);
}

export type PasswordLoginResult =
  | { ok: true; email: string; userId: string }
  | { ok: false; reason: "invalid" | "totp_required" | "totp_invalid" | "locked" };

/** Kiểm tra đăng nhập mật khẩu của quản trị viên. Không phân biệt "email không tồn tại" và "sai mật khẩu". */
export async function checkAdminPasswordLogin(input: {
  email: string;
  password: string;
  code?: string | null;
}): Promise<PasswordLoginResult> {
  const email = input.email.trim().toLowerCase();
  const password = input.password.slice(0, 200);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !password) {
    await verifyPassword(password || "x", null);
    return { ok: false, reason: "invalid" };
  }
  const user = await db.user.findUnique({
    where: { emailHash: emailHash(email) },
    select: { id: true, status: true, admin: true },
  });
  const member = user?.status === "ACTIVE" ? user.admin : null;
  if (member?.lockedUntil && member.lockedUntil > new Date()) {
    await verifyPassword(password, null);
    return { ok: false, reason: "locked" };
  }
  const passOk = await verifyPassword(password, member?.passwordHash);
  if (!member || !passOk) {
    if (member) {
      const failed = member.failedLogins + 1;
      await db.adminMember.update({
        where: { id: member.id },
        data:
          failed >= MAX_FAILED
            ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) }
            : { failedLogins: failed },
      });
      if (failed >= MAX_FAILED) {
        await audit({
          actorId: member.userId,
          action: "admin.password.locked",
          targetType: "user",
          targetId: member.userId,
        });
      }
    }
    return { ok: false, reason: "invalid" };
  }
  if (member.totpEnabled && member.totpSecretEnc) {
    const code = String(input.code ?? "").replace(/\s/g, "");
    if (!code) return { ok: false, reason: "totp_required" };
    const r = /^\d{6}$/.test(code)
      ? await verifyTotp({ secret: decrypt(member.totpSecretEnc), token: code, epochTolerance: 30 })
      : { valid: false };
    if (!r.valid) {
      await db.adminMember.update({ where: { id: member.id }, data: { failedLogins: { increment: 1 } } });
      return { ok: false, reason: "totp_invalid" };
    }
  }
  await db.adminMember.update({ where: { id: member.id }, data: { failedLogins: 0, lockedUntil: null } });
  await audit({ actorId: member.userId, action: "admin.login.password", targetType: "user", targetId: member.userId });
  return { ok: true, email, userId: member.userId };
}

export async function setAdminPassword(userId: string, password: string) {
  await db.adminMember.update({
    where: { userId },
    data: {
      passwordHash: await hashPassword(password),
      passwordUpdatedAt: new Date(),
      failedLogins: 0,
      lockedUntil: null,
    },
  });
}
