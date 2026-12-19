import "server-only";
import { ActionError } from "@/lib/action";
import { CV_UPLOAD_MAX_BYTES, CV_UPLOAD_MAX_PAGES, uploadFileTitle } from "@/lib/job-application";
import { containsIdNumber } from "@/lib/sensitive-id";
import { assertSafeZip } from "./jd-extract";

/**
 * Đọc tệp CV ứng viên tải lên, để chấm (PDF, Word) hoặc nộp hồ sơ (chỉ PDF). Chạy hoàn toàn trên máy chủ,
 * KHÔNG gửi nội dung tệp cho AI. Đây không phải quét virus: chỉ chặn PDF có mã lệnh hoặc tệp đính kèm, loại nội dung
 * CV không bao giờ cần. Thông báo lỗi và log không được kèm nội dung tệp.
 */

export type CvFile = { bytes: Buffer; text: string; pages: number };

/** Nhiều chữ hơn mức này không phải một CV (15 trang đặc chữ khoảng 45.000 ký tự) - từ chối thay vì cắt bớt. */
const MAX_TEXT = 60_000;
const TOO_MUCH_TEXT = "Tệp có quá nhiều chữ so với một CV. Bạn rút gọn rồi tải lại nhé.";

/** Ít chữ hơn mức này thì coi như ảnh quét: không chấm được và không kiểm tra được số giấy tờ. */
const MIN_TEXT = 100;

const TOO_LARGE = "Tệp CV tối đa 5 MB. Bạn nén ảnh hoặc xuất lại tệp nhẹ hơn nhé.";
const NOT_PDF = "Chỉ nhận tệp PDF. Bạn xuất CV sang PDF rồi tải lại nhé.";
const BROKEN = "Không đọc được tệp này. Bạn bỏ mật khẩu (nếu có) hoặc xuất lại PDF rồi thử lại nhé.";
const SCANNED =
  "Tệp gần như không có chữ (thường là ảnh chụp hoặc bản quét). Bạn xuất CV từ Word, Canva... sang PDF có chữ chọn được nhé.";
const ACTIVE_CONTENT =
  "Tệp PDF này chứa mã lệnh hoặc tệp đính kèm nên không nhận. Bạn in lại ra PDF mới (chọn Print › Save as PDF) rồi tải lên nhé.";
export const UPLOAD_ID_NUMBER_MESSAGE =
  "Tệp có số CCCD/CMND hoặc số hộ chiếu. Bạn xoá số đó khỏi CV rồi tải lại - nhà tuyển dụng không cần số này để xét hồ sơ.";

/** Dấu hiệu mã lệnh / tệp đính kèm nằm ngay trong byte của PDF (phần không nén). */
const ACTIVE_MARKERS = ["/JavaScript", "/Launch", "/EmbeddedFile"];

const isPdf = (bytes: Buffer) => bytes.subarray(0, 5).toString("latin1") === "%PDF-";
const hasEntries = (v: unknown) =>
  v instanceof Map ? v.size > 0 : Array.isArray(v) ? v.length > 0 : Boolean(v && Object.keys(v as object).length);

type PdfPage = { getJSActions(): Promise<unknown>; getAnnotations(): Promise<Array<{ subtype?: string }>> };
type PdfDoc = {
  numPages: number;
  getJSActions(): Promise<unknown>;
  getAttachments(): Promise<unknown>;
  getPage(n: number): Promise<PdfPage>;
};

async function hasActiveContent(pdf: PdfDoc): Promise<boolean> {
  if (hasEntries(await pdf.getJSActions()) || hasEntries(await pdf.getAttachments())) return true;
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    if (hasEntries(await page.getJSActions())) return true;
    if ((await page.getAnnotations()).some((a) => a.subtype === "FileAttachment")) return true;
  }
  return false;
}

/**
 * Chuẩn hoá chữ trích từ tệp. Giới hạn độ dài và gộp khoảng trắng TRƯỚC mọi biểu thức dò: chữ trong tệp do người dùng
 * quyết định, một chuỗi khoảng trắng dài có thể làm biểu thức chính quy chạy rất lâu và treo máy chủ.
 */
function tidy(raw: string): string {
  if (raw.length > MAX_TEXT * 2) throw new ActionError(TOO_MUCH_TEXT);
  const text = raw
    .normalize("NFC")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (text.length > MAX_TEXT) throw new ActionError(TOO_MUCH_TEXT);
  return text;
}

async function readPdf(bytes: Buffer): Promise<{ text: string; pages: number }> {
  try {
    const { extractText, getDocumentProxy } = await import("unpdf");
    // Uint8Array mới là một bản sao: pdf.js có thể chiếm vùng nhớ được đưa vào, còn bytes gốc phải giữ nguyên để lưu
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    if (pdf.numPages > CV_UPLOAD_MAX_PAGES) throw new ActionError(`Tệp CV tối đa ${CV_UPLOAD_MAX_PAGES} trang.`);
    if (await hasActiveContent(pdf as unknown as PdfDoc)) throw new ActionError(ACTIVE_CONTENT);
    const r = await extractText(pdf, { mergePages: true });
    return { text: tidy(Array.isArray(r.text) ? r.text.join("\n") : r.text), pages: pdf.numPages };
  } catch (e) {
    if (e instanceof ActionError) throw e;
    throw new ActionError(BROKEN);
  }
}

/**
 * Tệp CV để NỘP cho nhà tuyển dụng: chỉ PDF thật, không mã lệnh, có chữ đọc được và không có số giấy tờ.
 * Trả đúng byte gốc để lưu - hệ thống không sửa nội dung tệp của ứng viên.
 */
export async function readCvPdf(file: File): Promise<CvFile> {
  if (file.size > CV_UPLOAD_MAX_BYTES) throw new ActionError(TOO_LARGE);
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!isPdf(bytes)) throw new ActionError(NOT_PDF);
  if (ACTIVE_MARKERS.some((m) => bytes.includes(m, 0, "latin1"))) throw new ActionError(ACTIVE_CONTENT);
  const { text, pages } = await readPdf(bytes);
  if (text.replace(/\s/g, "").length < MIN_TEXT) throw new ActionError(SCANNED);
  // Tên tệp cũng do người dùng đặt: dò trên tên đã gộp khoảng trắng và cắt ngắn, đúng tên sẽ được lưu
  if (containsIdNumber(text) || containsIdNumber(uploadFileTitle(file.name)))
    throw new ActionError(UPLOAD_ID_NUMBER_MESSAGE);
  return { bytes, text, pages };
}

/** Tệp CV để CHẤM: PDF hoặc .docx. Không lưu gì; số giấy tờ (nếu có) do trang chấm nhắc ứng viên bỏ đi. */
export async function readCvForReview(file: File): Promise<{ text: string; pages: number | null }> {
  if (file.size > CV_UPLOAD_MAX_BYTES) throw new ActionError(TOO_LARGE);
  const bytes = Buffer.from(await file.arrayBuffer());
  let result: { text: string; pages: number | null };
  if (isPdf(bytes)) result = await readPdf(bytes);
  else if (file.name.toLowerCase().endsWith(".docx")) {
    try {
      assertSafeZip(bytes);
      const mammoth = await import("mammoth");
      result = { text: tidy((await mammoth.extractRawText({ buffer: bytes })).value), pages: null };
    } catch (e) {
      // Thông báo của assertSafeZip viết cho tệp JD nên thay bằng câu cho CV
      if (e instanceof ActionError) throw new ActionError("Tệp Word này không đọc được. Bạn xuất sang PDF nhé.");
      throw new ActionError(BROKEN);
    }
  } else throw new ActionError("Chỉ nhận tệp PDF hoặc Word (.docx).");
  if (result.text.replace(/\s/g, "").length < MIN_TEXT) throw new ActionError(SCANNED);
  return result;
}
