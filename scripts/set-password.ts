/**
 * Đặt (hoặc đặt lại khi quên) mật khẩu đăng nhập quản trị - chạy trên máy chủ:
 *   docker compose exec web pnpm -s admin:set-password [email]
 * Sinh mật khẩu ngẫu nhiên mạnh, in ra một lần, mở khoá nếu đang bị khoá do nhập sai.
 * Mặc định dùng email đầu tiên trong ADMIN_BOOTSTRAP_EMAILS. Chỉ áp dụng cho tài khoản đã là quản trị viên.
 */
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { emailHash } from "@/lib/crypto";
import { bootstrapEmails } from "@/server/auth/login-link";
import { setAdminPassword } from "@/server/auth/password";
import { passwordProblem } from "@/server/auth/password-rules";
import { audit } from "@/server/audit";

function generate(): string {
  // 4 nhóm 5 ký tự, dễ gõ (bỏ ký tự dễ nhầm 0/O, 1/l/I), có hoa + thường + số + "-"
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (;;) {
    const bytes = randomBytes(20);
    const pw = Array.from({ length: 4 }, (_, g) =>
      Array.from({ length: 5 }, (_, i) => chars[bytes[g * 5 + i]! % chars.length]).join(""),
    ).join("-");
    if (!passwordProblem(pw)) return pw;
  }
}

(async () => {
  const email = (process.argv[2] ?? bootstrapEmails()[0] ?? "").trim().toLowerCase();
  if (!email) {
    console.error("Chưa có email. Truyền email: pnpm admin:set-password ban@example.com");
    process.exit(1);
  }
  const user = await db.user.findUnique({ where: { emailHash: emailHash(email) }, include: { admin: true } });
  if (!user?.admin || user.status !== "ACTIVE") {
    console.error(
      `${email} chưa là quản trị viên đang hoạt động. Đăng nhập lần đầu bằng link một lần trước: pnpm -s admin:login-link ${email}`,
    );
    process.exit(1);
  }
  const pw = generate();
  await setAdminPassword(user.id, pw);
  // Đặt lại mật khẩu (thường khi nghi bị lộ) → đăng xuất mọi phiên đang có
  await db.user.update({ where: { id: user.id }, data: { sessionVersion: { increment: 1 } } });
  await audit({ actorId: user.id, action: "admin.password.reset_cli", targetType: "user", targetId: user.id });
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  console.log(`\nĐã đặt mật khẩu cho ${email}:\n\n  ${pw}\n`);
  console.log(`Đăng nhập: ${base}/dang-nhap/quan-tri${user.admin.totpEnabled ? " (kèm mã 2FA)" : ""}`);
  console.log("Sau khi vào, đổi sang mật khẩu của bạn tại Admin › Tài khoản của tôi.\n");
  await db.$disconnect();
})();
