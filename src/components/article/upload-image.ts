import { HANDBOOK_IMAGE_ACCEPT, HANDBOOK_IMAGE_MAX_UPLOAD, HANDBOOK_IMAGE_TOO_BIG } from "@/lib/handbook-image";
import { isNextNavigationError } from "@/lib/utils";
import { uploadHandbookImage } from "@/server/admin/handbook-images";

const FORMATS = HANDBOOK_IMAGE_ACCEPT.split(",");
export const isUsableImage = (file: File) => FORMATS.includes(file.type);
export const IMAGE_FORMAT_MESSAGE = "Chỉ nhận ảnh PNG, JPG hoặc WebP.";

/** Ảnh lớn hơn mức này thu nhỏ ngay trên máy trước khi gửi: tải nhanh hơn và ảnh điện thoại 10 MB vẫn dùng được. */
const SHRINK_ABOVE = 1.5 * 1024 * 1024;
const SHRINK_SIDE = 2200;

async function shrink(file: File): Promise<Blob> {
  if (file.size <= SHRINK_ABOVE) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, SHRINK_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const g = canvas.getContext("2d");
    if (!g) return file;
    // Nền trong suốt thành trắng, giống cách máy chủ xử lý
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file; // máy chủ sẽ báo lỗi nếu ảnh hỏng
  }
}

export type UploadResult = { src: string; error?: undefined } | { src?: undefined; error: string };

/** Tải một ảnh lên kho ảnh cẩm nang. Không ném lỗi: luôn trả về địa chỉ ảnh hoặc câu báo lỗi. */
export async function uploadArticleImage(file: File): Promise<UploadResult> {
  if (!isUsableImage(file)) return { error: IMAGE_FORMAT_MESSAGE };
  const blob = await shrink(file);
  if (blob.size > HANDBOOK_IMAGE_MAX_UPLOAD) return { error: HANDBOOK_IMAGE_TOO_BIG };
  const fd = new FormData();
  // Không gửi tên tệp gốc (có thể chứa tên người)
  fd.set("file", new File([blob], "anh", { type: blob.type }));
  try {
    const r = await uploadHandbookImage(fd);
    return r.ok ? { src: r.data.src } : { error: r.error };
  } catch (e) {
    if (isNextNavigationError(e)) throw e;
    return { error: "Không kết nối được máy chủ. Bạn thử lại nhé." };
  }
}
