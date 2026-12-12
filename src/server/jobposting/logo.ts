import "server-only";
import sharp from "sharp";
import { ActionError } from "@/lib/action";
import {
  LOGO_FORMAT_MESSAGE,
  LOGO_MAX_STORED_BYTES,
  LOGO_MAX_UPLOAD_BYTES,
  LOGO_MIN_SIDE,
  LOGO_SIZE,
  LOGO_TOO_BIG_MESSAGE,
  sniffLogoFormat,
} from "@/lib/job-logo";

/**
 * Chuẩn hoá logo công ty ở máy chủ (bắt buộc - không tin dữ liệu trình duyệt gửi lên):
 * - nhận dạng định dạng theo nội dung file (chỉ PNG, JPEG, WebP; từ chối SVG, GIF), không tin đuôi file / Content-Type;
 * - xoay theo EXIF rồi XOÁ toàn bộ metadata (GPS, đời máy, thời điểm chụp);
 * - đặt vừa trong ô vuông 256×256 trên nền trắng (phần trong suốt cũng thành trắng, khớp ô logo trắng ở trang việc làm);
 * - mã hoá lại thành WebP nhỏ. Vì ảnh luôn được mã hoá lại nên không có gì từ file gốc (script, metadata) còn sót lại.
 * Không ghi log nội dung ảnh.
 */

const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };
/** Thử lần lượt từ nét nhất; quá LOGO_MAX_STORED_BYTES thì hạ chất lượng. */
const QUALITIES = [85, 70, 50];
/** Chặn ảnh "bom giải nén": file nhỏ nhưng khi giải mã ra hàng trăm triệu điểm ảnh. */
const MAX_PIXELS = 25_000_000;
const UNREADABLE = "Không đọc được ảnh logo. Bạn thử ảnh khác nhé.";

export async function normalizeLogo(input: Uint8Array): Promise<Buffer> {
  if (input.length === 0) throw new ActionError("File logo đang trống.", { logo: "File logo đang trống." });
  if (input.length > LOGO_MAX_UPLOAD_BYTES) throw new ActionError(LOGO_TOO_BIG_MESSAGE, { logo: LOGO_TOO_BIG_MESSAGE });
  const format = sniffLogoFormat(input);
  if (!format) throw new ActionError(LOGO_FORMAT_MESSAGE, { logo: LOGO_FORMAT_MESSAGE });
  try {
    const source = () => sharp(input, { limitInputPixels: MAX_PIXELS, failOn: "error" });
    const meta = await source().metadata();
    // Phần mở rộng có thể nói dối, chữ ký đầu file cũng vậy: bộ giải mã phải đồng ý với chữ ký
    if (meta.format !== format) throw new ActionError(LOGO_FORMAT_MESSAGE, { logo: LOGO_FORMAT_MESSAGE });
    if (Math.max(meta.width ?? 0, meta.height ?? 0) < LOGO_MIN_SIDE) {
      const tooSmall = `Logo quá nhỏ. Bạn chọn ảnh có cạnh dài ít nhất ${LOGO_MIN_SIDE} điểm ảnh nhé.`;
      throw new ActionError(tooSmall, { logo: tooSmall });
    }
    for (const quality of QUALITIES) {
      const out = await source()
        .rotate()
        .resize(LOGO_SIZE, LOGO_SIZE, { fit: "contain", background: WHITE })
        .flatten({ background: WHITE })
        .webp({ quality, effort: 4 })
        .toBuffer();
      if (out.length <= LOGO_MAX_STORED_BYTES) return out;
    }
    const tooComplex = "Logo quá phức tạp. Bạn dùng ảnh logo đơn giản hơn nhé.";
    throw new ActionError(tooComplex, { logo: tooComplex });
  } catch (e) {
    if (e instanceof ActionError) throw e;
    throw new ActionError(UNREADABLE, { logo: UNREADABLE });
  }
}

/** Việc cần làm với logo khi lưu tin: giữ nguyên, xoá, hoặc thay bằng ảnh mới (đã chuẩn hoá). */
export type LogoChange = { kind: "keep" } | { kind: "remove" } | { kind: "set"; data: Buffer };

/** Đọc phần logo của form đăng tin (`logoChange` = keep | set | remove, `logo` = file khi `set`). */
export async function readLogoChange(fd: FormData): Promise<LogoChange> {
  const change = fd.get("logoChange");
  if (change === "remove") return { kind: "remove" };
  if (change !== "set") return { kind: "keep" };
  const file = fd.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    const missing = "Bạn chưa chọn file logo.";
    throw new ActionError(missing, { logo: missing });
  }
  // Kiểm tra dung lượng trước khi đọc file vào bộ nhớ
  if (file.size > LOGO_MAX_UPLOAD_BYTES) throw new ActionError(LOGO_TOO_BIG_MESSAGE, { logo: LOGO_TOO_BIG_MESSAGE });
  return { kind: "set", data: await normalizeLogo(new Uint8Array(await file.arrayBuffer())) };
}
