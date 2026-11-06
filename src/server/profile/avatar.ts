import "server-only";
import sharp from "sharp";
import { ActionError } from "@/lib/action";

/**
 * Nén ảnh đại diện ở máy chủ (bắt buộc - không tin dữ liệu trình duyệt gửi lên):
 * - kiểm tra đúng là ảnh PNG/JPEG/WEBP (đọc nội dung, không tin phần đuôi)
 * - xoay theo EXIF rồi XOÁ toàn bộ metadata (GPS, đời máy, thời điểm chụp)
 * - cắt vuông 400×400 (ưu tiên vùng có chủ thể), WebP q78 → thường 10-30KB
 * 400px = 2 lần cỡ ảnh lớn nhất trên mẫu CV (≈ 96px CSS) nên in vẫn nét.
 */
export const AVATAR_SIZE = 400;
const MAX_INPUT_BYTES = 6 * 1024 * 1024;
const DATA_URL = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/;

export async function compressAvatar(dataUrl: string): Promise<string> {
  const m = DATA_URL.exec(dataUrl);
  if (!m) throw new ActionError("Ảnh đại diện cần là PNG, JPG hoặc WEBP.");
  const input = Buffer.from(m[2], "base64");
  if (input.length > MAX_INPUT_BYTES) throw new ActionError("Ảnh quá lớn. Bạn chọn ảnh dưới 6MB nhé.");
  try {
    const meta = await sharp(input, { limitInputPixels: 50_000_000 }).metadata();
    if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format))
      throw new ActionError("Ảnh đại diện cần là PNG, JPG hoặc WEBP.");
    const out = await sharp(input, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover", position: sharp.strategy.attention })
      .webp({ quality: 78, effort: 4 })
      .toBuffer();
    return `data:image/webp;base64,${out.toString("base64")}`;
  } catch (e) {
    if (e instanceof ActionError) throw e;
    throw new ActionError("Không đọc được ảnh. Bạn thử ảnh khác nhé.");
  }
}
