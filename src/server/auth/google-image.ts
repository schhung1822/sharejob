import "server-only";
import { db } from "@/lib/db";
import { googleImageUrl } from "@/lib/avatar";

/**
 * Mỗi lần đăng nhập bằng Google: lưu lại địa chỉ ảnh hồ sơ Google hiện tại (tài khoản tạo bằng cách khác trước đó chưa
 * có ảnh, và Google đổi địa chỉ khi người dùng đổi ảnh). Chỉ nhận địa chỉ ảnh của Google; không đụng ảnh riêng hay lựa
 * chọn "không hiện ảnh". Lỗi ở đây không được làm hỏng việc đăng nhập.
 */
export async function syncGoogleImage(userId: string, image: string | null | undefined): Promise<void> {
  try {
    const url = googleImageUrl(image);
    await db.user.updateMany({ where: { id: userId, NOT: { imageUrl: url } }, data: { imageUrl: url } });
  } catch {
    console.error("[auth]", "google_image_sync_failed");
  }
}
