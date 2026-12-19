import "server-only";
import { inflateRawSync } from "node:zlib";
import { ActionError } from "@/lib/action";

export const MAX_JD_FILE_BYTES = 5 * 1024 * 1024;
/** JD thật hiếm khi quá vài trang - chặn PDF hàng nghìn trang làm nghẽn CPU. */
export const MAX_JD_PDF_PAGES = 30;
/** Tổng dung lượng giải nén tối đa của file .docx (chặn "bom zip": 5MB nén → hàng GB XML). */
export const MAX_DOCX_UNZIPPED_BYTES = 30 * 1024 * 1024;
const MAX_DOCX_ENTRIES = 2000;

const TOO_BIG = "File JD quá lớn hoặc quá phức tạp. Bạn thử dán trực tiếp nội dung JD nhé.";

/**
 * Kiểm tra file ZIP (.docx) trước khi đưa cho mammoth: đọc thư mục trung tâm, cộng dung lượng giải nén,
 * rồi giải nén thử từng mục với trần `maxOutputLength` để header "nói dối" kích thước cũng bị chặn.
 * Chỉ chấp nhận phương thức lưu (0) và deflate (8) - đúng những gì .docx dùng.
 */
export function assertSafeZip(buf: Buffer, maxTotal = MAX_DOCX_UNZIPPED_BYTES): void {
  const fail = () => {
    throw new ActionError(TOO_BIG);
  };
  // End of central directory: 22 byte + comment ≤ 65535
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65_535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ActionError("File .docx không hợp lệ.");
  const entries = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (entries === 0xffff || cdOffset === 0xffffffff || entries > MAX_DOCX_ENTRIES) fail(); // ZIP64 / quá nhiều mục
  let p = cdOffset;
  let total = 0;
  for (let n = 0; n < entries; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new ActionError("File .docx không hợp lệ.");
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    p += 46 + nameLen + extraLen + commentLen;
    total += size;
    if (size === 0xffffffff || compSize === 0xffffffff || total > maxTotal) fail();
    if (method !== 0 && method !== 8) fail();
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50)
      throw new ActionError("File .docx không hợp lệ.");
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + compSize);
    if (method === 0) {
      if (compSize > size) fail();
      continue;
    }
    try {
      inflateRawSync(data, { maxOutputLength: Math.max(1, size) });
    } catch {
      fail(); // giải nén ra nhiều hơn kích thước khai báo, hoặc dữ liệu hỏng
    }
  }
}

/** Trích văn bản JD từ file .txt / .pdf / .docx (≤ 5MB). */
export async function extractJdText(file: File): Promise<string> {
  if (file.size > MAX_JD_FILE_BYTES) throw new ActionError("File JD tối đa 5MB.");
  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  let text = "";
  try {
    if (name.endsWith(".txt") || name.endsWith(".md") || file.type.startsWith("text/")) {
      text = buf.toString("utf8");
    } else if (name.endsWith(".pdf") || file.type === "application/pdf") {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buf));
      if (pdf.numPages > MAX_JD_PDF_PAGES)
        throw new ActionError(`File PDF tối đa ${MAX_JD_PDF_PAGES} trang. Bạn dán trực tiếp nội dung JD nhé.`);
      const r = await extractText(pdf, { mergePages: true });
      text = Array.isArray(r.text) ? r.text.join("\n") : r.text;
    } else if (name.endsWith(".docx")) {
      assertSafeZip(buf);
      const mammoth = await import("mammoth");
      const r = await mammoth.extractRawText({ buffer: buf });
      text = r.value;
    } else {
      throw new ActionError("Chỉ hỗ trợ file .txt, .pdf hoặc .docx.");
    }
  } catch (e) {
    if (e instanceof ActionError) throw e;
    throw new ActionError("Không đọc được nội dung file. Bạn thử dán trực tiếp nội dung JD nhé.");
  }
  text = text
    .replace(/\r/g, "")
    // Cắt khoảng trắng cuối dòng theo từng dòng: biểu thức /[ \t]+\n/ chạy theo bình phương với chuỗi khoảng trắng dài
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (text.length < 50) throw new ActionError("File gần như không có chữ. Bạn thử dán trực tiếp nội dung JD nhé.");
  return text;
}
