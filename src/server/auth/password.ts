import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { db } from "@/lib/db";
import { decrypt, emailHash } from "@/lib/crypto";
import { audit } from "@/server/audit";
import { checkTotp } from "@/server/auth/totp";

/**
 * Đăng nhập quản trị bằng email + mật khẩu (song song với Google và link một lần).
 * - Chỉ tài khoản có quyền quản trị mới đăng nhập được bằng mật khẩu; ứng viên dùng Google.
 * - Hash scrypt (node:crypto, không thêm thư viện), muối ngẫu nhiên, so sánh thời gian hằng.
 * - Sai 5 lần liên tiếp (mật khẩu hoặc mã 2FA) → khoá 15 phút. Đã bật 2FA thì bắt nhập mã 6 số.
 * - Đếm lần thử nguyên tử TRƯỚC khi kiểm tra: gửi song song nhiều yêu cầu cũng không vượt giới hạn.
 */
export { PASSWORD_MIN, passwordProblem } from "@/server/auth/password-rules";

// Tham số scrypt theo khuyến nghị OWASP (N=2^14, r=8, p=5 ~ 16 MiB/lần, tương đương N=2^17 p=1).
// Hash cũ (p=1) vẫn kiểm tra được và được băm lại khi đăng nhập thành công.
const N = 16384;
const R = 8;
const P = 5;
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

/** Hash dùng tham số cũ hơn hiện tại → nên băm lại khi người dùng đăng nhập đúng. */
export function needsRehash(stored: string | null | undefined): boolean {
  const parts = (stored ?? "").split("$");
  return (
    parts.length !== 6 || parts[0] !== "scrypt" || Number(parts[1]) < N || Number(parts[2]) < R || Number(parts[3]) < P
  );
}

const lockData = () => ({ failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) });

/**
 * Giữ một lượt thử đăng nhập/xác thực mật khẩu cho quản trị viên: tăng bộ đếm NGUYÊN TỬ trước khi kiểm tra.
 * Trả "locked" nếu đang khoá hoặc đã vượt số lần thử (kể cả do nhiều yêu cầu song song).
 */
export async function reservePasswordAttempt(memberId: string): Promise<{ ok: true; attempt: number } | { ok: false }> {
  const now = new Date();
  const r = await db.adminMember.updateMany({
    where: { id: memberId, OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] },
    data: { failedLogins: { increment: 1 } },
  });
  if (r.count !== 1) return { ok: false };
  const row = await db.adminMember.findUnique({ where: { id: memberId }, select: { failedLogins: true } });
  const attempt = row?.failedLogins ?? MAX_FAILED + 1;
  if (attempt > MAX_FAILED) {
    await db.adminMember.update({ where: { id: memberId }, data: lockData() });
    return { ok: false };
  }
  return { ok: true, attempt };
}

/** Ghi nhận lượt thử sai (đã tính trong reservePasswordAttempt); lượt thứ MAX_FAILED → khoá 15 phút. */
export async function failPasswordAttempt(member: { id: string; userId: string }, attempt: number) {
  if (attempt < MAX_FAILED) return;
  await db.adminMember.update({ where: { id: member.id }, data: lockData() });
  await audit({ actorId: member.userId, action: "admin.password.locked", targetType: "user", targetId: member.userId });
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
  if (!member) {
    await verifyPassword(password, null); // cùng thời gian xử lý với email có tài khoản
    return { ok: false, reason: "invalid" };
  }
  const slot = await reservePasswordAttempt(member.id);
  if (!slot.ok) {
    await verifyPassword(password, null);
    return { ok: false, reason: "locked" };
  }
  if (!(await verifyPassword(password, member.passwordHash))) {
    await failPasswordAttempt(member, slot.attempt);
    return { ok: false, reason: "invalid" };
  }
  if (member.totpEnabled && member.totpSecretEnc) {
    const code = String(input.code ?? "").replace(/\s/g, "");
    if (!code) {
      // Mật khẩu đúng, chỉ thiếu mã: không tính là lượt sai
      await db.adminMember.update({ where: { id: member.id }, data: { failedLogins: { decrement: 1 } } });
      return { ok: false, reason: "totp_required" };
    }
    const r = await checkTotp(member.userId, decrypt(member.totpSecretEnc), code);
    if (r === "throttled") return { ok: false, reason: "locked" };
    if (r !== "ok") {
      await failPasswordAttempt(member, slot.attempt);
      return { ok: false, reason: "totp_invalid" };
    }
  }
  const rehash = needsRehash(member.passwordHash) ? { passwordHash: await hashPassword(password) } : {};
  await db.adminMember.update({ where: { id: member.id }, data: { failedLogins: 0, lockedUntil: null, ...rehash } });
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
