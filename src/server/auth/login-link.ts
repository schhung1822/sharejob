import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";

/**
 * Link đăng nhập dùng một lần cho chủ sở hữu - tạo từ dòng lệnh trên máy chủ
 * (`docker compose exec web pnpm admin:login-link`). Dùng khi:
 *   - mới cài, chưa cấu hình đăng nhập Google;
 *   - cấu hình Google bị lỗi, cần vào Admin để sửa.
 * Chỉ người có quyền SSH vào máy chủ mới tạo được. Link hết hạn sau 15 phút, dùng 1 lần.
 */
const KEY = "auth.loginLink";
const TTL_MS = 15 * 60_000;
type Stored = { hash: string; email: string; expiresAt: string };

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createLoginLink(email: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TTL_MS);
  const value: Stored = { hash: sha(token), email: email.trim().toLowerCase(), expiresAt: expiresAt.toISOString() };
  await db.setting.upsert({
    where: { key: KEY },
    create: { key: KEY, value, updatedBy: "cli" },
    update: { value, updatedBy: "cli" },
  });
  return { token, expiresAt };
}

/** Kiểm tra và tiêu huỷ token (dùng 1 lần). Trả về email nếu hợp lệ. */
export async function consumeLoginLink(token: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const row = await db.setting.findUnique({ where: { key: KEY } });
  const s = row?.value as Stored | null;
  if (!s?.hash) return null;
  const a = Buffer.from(sha(token));
  const b = Buffer.from(s.hash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  // Tiêu huỷ nguyên tử: chỉ một yêu cầu xoá được bản ghi, các yêu cầu đồng thời khác bị từ chối
  const del = await db.setting.deleteMany({ where: { key: KEY, value: { path: ["hash"], equals: s.hash } } });
  if (del.count !== 1) return null;
  if (new Date(s.expiresAt).getTime() < Date.now()) return null;
  return s.email;
}

/** Email được phép nhận link: chủ sở hữu khởi tạo (ADMIN_BOOTSTRAP_EMAILS) hoặc tài khoản đang là admin. */
export function bootstrapEmails(): string[] {
  return (process.env.ADMIN_BOOTSTRAP_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}
