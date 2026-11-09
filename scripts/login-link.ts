/**
 * Tạo link đăng nhập dùng một lần cho chủ sở hữu / quản trị viên.
 *   docker compose exec web pnpm -s admin:login-link [email]
 * Mặc định dùng email đầu tiên trong ADMIN_BOOTSTRAP_EMAILS.
 */
import { db } from "@/lib/db";
import { emailHash } from "@/lib/crypto";
import { bootstrapEmails, createLoginLink } from "@/server/auth/login-link";
import { formatDateTime } from "@/lib/format";

(async () => {
  const email = (process.argv[2] ?? bootstrapEmails()[0] ?? "").trim().toLowerCase();
  if (!email) {
    console.error(
      "Chưa có email. Đặt ADMIN_BOOTSTRAP_EMAILS trong .env hoặc truyền email: pnpm admin:login-link ban@example.com",
    );
    process.exit(1);
  }
  const isBootstrap = bootstrapEmails().includes(email);
  const user = await db.user.findUnique({ where: { emailHash: emailHash(email) }, include: { admin: true } });
  if (!isBootstrap && !user?.admin) {
    console.error(
      `${email} không phải chủ sở hữu khởi tạo (ADMIN_BOOTSTRAP_EMAILS) hay quản trị viên - không tạo link.`,
    );
    process.exit(1);
  }
  const { token, expiresAt } = await createLoginLink(email);
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  console.log(
    `\nLink đăng nhập cho ${email} (dùng 1 lần, hết hạn ${formatDateTime(expiresAt)}):\n\n  ${base}/dang-nhap/mot-lan?token=${token}\n`,
  );
  await db.$disconnect();
})();
