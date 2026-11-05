import "server-only";
import { ActionError } from "@/lib/action";

export const MAX_JD_FILE_BYTES = 5 * 1024 * 1024;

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
      const r = await extractText(pdf, { mergePages: true });
      text = Array.isArray(r.text) ? r.text.join("\n") : r.text;
    } else if (name.endsWith(".docx")) {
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
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (text.length < 50) throw new ActionError("File gần như không có chữ. Bạn thử dán trực tiếp nội dung JD nhé.");
  return text;
}
