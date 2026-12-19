import "server-only";
import { emailHash, encrypt } from "@/lib/crypto";
import { db } from "@/lib/db";

/**
 * Chủ tin của doanh nghiệp chưa có tài khoản (sharejob.vn nhận hồ sơ thay). Là một dòng `User` hệ thống để không phải
 * gắn các doanh nghiệp đó vào tài khoản riêng của một quản trị viên (xoá tài khoản đó sẽ kéo theo tin và hồ sơ ứng viên).
 * Địa chỉ đuôi `.invalid` không bao giờ đăng nhập Google được. Mọi nơi đếm, lọc hay xoá người dùng phải dùng
 * `notPlatformUser()` - đặc biệt là việc tự xoá tài khoản không hoạt động.
 */
export const PLATFORM_OWNER_EMAIL = "tuyen-ho@he-thong.invalid";
const PLATFORM_OWNER_NAME = "sharejob.vn";

export const notPlatformUser = () => ({ emailHash: { not: emailHash(PLATFORM_OWNER_EMAIL) } });

export async function ensurePlatformOwner(): Promise<string> {
  const hash = emailHash(PLATFORM_OWNER_EMAIL);
  const user = await db.user.upsert({
    where: { emailHash: hash },
    create: { emailHash: hash, emailEnc: encrypt(PLATFORM_OWNER_EMAIL), nameEnc: encrypt(PLATFORM_OWNER_NAME) },
    update: { status: "ACTIVE" },
    select: { id: true },
  });
  return user.id;
}
