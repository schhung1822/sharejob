import "server-only";
import sharp from "sharp";
import { ActionError } from "@/lib/action";
import { sniffLogoFormat } from "@/lib/job-logo";

/**
 * Chuẩn hoá ảnh tải lên ở máy chủ (không tin dữ liệu trình duyệt gửi lên): nhận dạng theo nội dung file (PNG, JPEG,
 * WebP), xoay theo EXIF rồi XOÁ toàn bộ metadata (toạ độ GPS, đời máy, giờ chụp), thu nhỏ và mã hoá lại thành WebP. File
 * gốc không được giữ. Không ghi log nội dung ảnh.
 */

const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };
/** Chặn ảnh "bom giải nén": file nhỏ nhưng khi giải mã ra hàng trăm triệu điểm ảnh. */
const MAX_PIXELS = 50_000_000;
const QUALITIES = [82, 70, 55];

export type ImageSpec = {
  /** Tên trong câu báo lỗi, vd "Ảnh bìa" */
  name: string;
  width: number;
  height: number;
  /** Cạnh dài tối thiểu */
  min: number;
  maxBytes: number;
  maxUpload: number;
  tooBig: string;
  /** Đệm nền trắng cho đủ khung (logo) thay vì giữ tỉ lệ ảnh */
  pad?: boolean;
  /** Cắt cho vừa khít khung, ưu tiên vùng có chủ thể (ảnh đại diện) */
  cover?: boolean;
};

export type NormalizedImage = { data: Buffer; width: number; height: number };

export async function normalizeImage(input: Uint8Array, spec: ImageSpec): Promise<NormalizedImage> {
  if (!input.length) throw new ActionError("File ảnh đang trống.");
  if (input.length > spec.maxUpload) throw new ActionError(spec.tooBig);
  const format = sniffLogoFormat(input);
  if (!format) throw new ActionError("Ảnh cần là PNG, JPG hoặc WebP.");
  try {
    const source = () => sharp(input, { limitInputPixels: MAX_PIXELS, failOn: "error" });
    const meta = await source().metadata();
    if (meta.format !== format) throw new ActionError("Ảnh cần là PNG, JPG hoặc WebP.");
    if (Math.max(meta.width ?? 0, meta.height ?? 0) < spec.min)
      throw new ActionError(`${spec.name} quá nhỏ. Bạn chọn ảnh có cạnh dài ít nhất ${spec.min} điểm ảnh nhé.`);
    for (const quality of QUALITIES) {
      const { data, info } = await source()
        .rotate()
        .resize(
          spec.width,
          spec.height,
          spec.pad
            ? { fit: "contain", background: WHITE }
            : spec.cover
              ? { fit: "cover", position: sharp.strategy.attention }
              : { fit: "inside", withoutEnlargement: true },
        )
        .flatten({ background: WHITE })
        .webp({ quality, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      if (data.length <= spec.maxBytes || quality === QUALITIES[QUALITIES.length - 1])
        return { data, width: info.width, height: info.height };
    }
    throw new ActionError("Không xử lý được ảnh này. Bạn thử ảnh khác nhé.");
  } catch (e) {
    if (e instanceof ActionError) throw e;
    throw new ActionError("Không đọc được ảnh này. Bạn thử ảnh khác nhé.");
  }
}

/** Bản nhỏ từ ảnh đã chuẩn hoá. */
export async function thumbnail(data: Buffer, width: number): Promise<Buffer> {
  return sharp(data).resize({ width, withoutEnlargement: true }).webp({ quality: 72, effort: 4 }).toBuffer();
}
