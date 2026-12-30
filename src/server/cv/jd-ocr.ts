import "server-only";
import { copyFile, mkdir, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ActionError } from "@/lib/action";

/**
 * OCR ảnh JD (ảnh chụp/screenshot tin tuyển dụng) → văn bản, chạy NGAY TRÊN MÁY CHỦ bằng tesseract.js
 * (tiếng Việt + tiếng Anh). Ảnh không được lưu và không gửi lên AI: chỉ văn bản trích ra mới đi tiếp
 * vào luồng JD bình thường (ứng viên xem/sửa → redact → AI phân tích).
 */

export const MAX_JD_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_JD_IMAGES = 6;
/** Trần số điểm ảnh sau khi phóng to (tesseract tốn CPU/RAM theo diện tích ảnh). */
export const MAX_OCR_OUTPUT_PIXELS = 16_000_000;
/** Số ảnh tối đa đang chờ OCR trên tiến trình - hàng chờ đầy thì báo bận thay vì treo request. */
export const MAX_OCR_QUEUE = 12;
export const JD_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp", "image/tiff"];

const LANGS = ["vie", "eng"] as const;
type OcrWorker = Awaited<ReturnType<typeof import("tesseract.js").createWorker>>;
const g = globalThis as unknown as {
  __aicvOcr?: Promise<OcrWorker>;
  __aicvOcrQueue?: Promise<unknown>;
  __aicvOcrPending?: number;
};

/** Gom dữ liệu ngôn ngữ (đóng gói sẵn trong node_modules, không tải từ Internet) vào một thư mục. */
async function langDir() {
  const dir = join(tmpdir(), "aicv-ocr-lang");
  await mkdir(dir, { recursive: true });
  for (const lang of LANGS) {
    const target = join(dir, `${lang}.traineddata.gz`);
    const has = await stat(target).catch(() => null);
    if (has?.size) continue;
    // Gói @tesseract.js-data/<lang> là phụ thuộc trực tiếp nên luôn có ở node_modules gốc (cả trong Docker)
    const src = join(process.cwd(), "node_modules", "@tesseract.js-data", lang, "4.0.0", `${lang}.traineddata.gz`);
    await copyFile(src, target);
  }
  return dir;
}

async function getWorker(): Promise<OcrWorker> {
  if (!g.__aicvOcr) {
    g.__aicvOcr = (async () => {
      const { createWorker, OEM, PSM } = await import("tesseract.js");
      const langPath = await langDir();
      const worker = await createWorker([...LANGS], OEM.LSTM_ONLY, {
        langPath,
        cachePath: langPath,
        gzip: true,
        logger: () => {},
        errorHandler: () => {},
      });
      await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: "1" });
      return worker;
    })().catch((e) => {
      g.__aicvOcr = undefined;
      throw e;
    });
  }
  return g.__aicvOcr;
}

/** Chuẩn hoá ảnh cho OCR: xoay theo EXIF, xám, phóng to ảnh nhỏ, tăng tương phản. Chặn ảnh "bom" giải nén. */
async function prepare(buf: Buffer): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  const img = sharp(buf, { limitInputPixels: 40_000_000, failOn: "error" }).rotate();
  const meta = await img.metadata();
  const w = meta.autoOrient?.width ?? meta.width ?? 0;
  const h = meta.autoOrient?.height ?? meta.height ?? 0;
  if (!w || !h) throw new ActionError("Ảnh không hợp lệ.");
  const width = ocrTargetWidth(w, h);
  return img
    .resize({ width, withoutEnlargement: false })
    .flatten({ background: "#ffffff" })
    .grayscale()
    .normalize()
    .png()
    .toBuffer();
}

/**
 * Chiều rộng ảnh đưa vào OCR. Chữ trong screenshot điện thoại thường nhỏ: đưa chiều rộng về khoảng 1600-2400px,
 * nhưng không để ảnh dài (VD 1000×40000) phóng to thành hàng trăm triệu điểm ảnh.
 */
export function ocrTargetWidth(w: number, h: number): number {
  const wanted = w < 1600 ? Math.min(w * 2, 2400) : Math.min(w, 2400);
  const maxByArea = Math.floor(Math.sqrt((MAX_OCR_OUTPUT_PIXELS * w) / h));
  return Math.max(1, Math.min(wanted, maxByArea));
}

/** Chạy tuần tự (1 worker) để không làm nghẽn CPU máy chủ khi nhiều người tải ảnh cùng lúc. */
function serial<T>(fn: () => Promise<T>, busy: string): Promise<T> {
  if ((g.__aicvOcrPending ?? 0) >= MAX_OCR_QUEUE) throw new ActionError(busy);
  g.__aicvOcrPending = (g.__aicvOcrPending ?? 0) + 1;
  const run = (g.__aicvOcrQueue ?? Promise.resolve())
    .catch(() => {})
    .then(fn)
    .finally(() => {
      g.__aicvOcrPending = Math.max(0, (g.__aicvOcrPending ?? 1) - 1);
    });
  g.__aicvOcrQueue = run.catch(() => {});
  return run;
}

const BULLET = /^\s*(?:[°•·●▪◦«»*+✓✔➢➤►-]|[eo](?=\s+\p{Lu}))\s+/u;
const ENDS_SENTENCE = /[.:;!?)]$/;
const STARTS_LOWER = /^\p{Ll}/u;

/** Làm gọn văn bản OCR: gạch đầu dòng thống nhất "- ", nối dòng bị ngắt giữa câu, bỏ dòng trống thừa. */
export function cleanOcrText(text: string): string {
  const lines = text
    .replace(/\r/g, "")
    .replace(/[|¦]{2,}/g, " ")
    .split("\n")
    .map((l) => l.replace(/[ \t]{2,}/g, " ").trim());
  const out: string[] = [];
  for (const raw of lines) {
    const isBullet = BULLET.test(raw);
    const line = isBullet ? `- ${raw.replace(BULLET, "")}` : raw;
    const prev = out[out.length - 1];
    if (line && prev && !isBullet && STARTS_LOWER.test(line) && !ENDS_SENTENCE.test(prev)) {
      out[out.length - 1] = `${prev} ${line}`; // dòng tiếp theo của cùng một câu
      continue;
    }
    // bỏ dòng trống giữa hai gạch đầu dòng liên tiếp
    if (line.startsWith("- ") && prev === "" && out[out.length - 2]?.startsWith("- ")) out.pop();
    out.push(line);
  }
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type OcrMessages = { none: string; max: number; unreadable: string; empty: string; busy: string };

const JD_MESSAGES: OcrMessages = {
  none: "Bạn chọn ít nhất 1 ảnh JD.",
  max: MAX_JD_IMAGES,
  unreadable: "Không đọc được ảnh. Bạn thử ảnh PNG/JPG khác nhé.",
  empty: "Không nhận ra chữ trong ảnh. Bạn thử ảnh rõ nét hơn, hoặc dán nội dung JD nhé.",
  busy: "Hệ thống đang đọc nhiều ảnh. Bạn thử lại sau ít phút, hoặc dán nội dung JD nhé.",
};

/** OCR một hoặc nhiều ảnh (theo thứ tự) → văn bản JD. */
export async function ocrJdImages(files: File[]): Promise<{ text: string; confidence: number }> {
  return ocrImages(files, JD_MESSAGES);
}

/**
 * Nhận dạng chữ trong ảnh, chạy trên máy chủ (không gửi ảnh đi đâu, không lưu ảnh). Dùng chung cho ảnh JD và ảnh chụp
 * CV; lời báo lỗi do nơi gọi đưa vào.
 */
export async function ocrImages(files: File[], m: OcrMessages): Promise<{ text: string; confidence: number }> {
  if (!files.length) throw new ActionError(m.none);
  if (files.length > m.max) throw new ActionError(`Tối đa ${m.max} ảnh mỗi lần.`);
  for (const f of files) {
    if (f.size > MAX_JD_IMAGE_BYTES) throw new ActionError("Mỗi ảnh tối đa 8MB.");
    if (f.type && !JD_IMAGE_TYPES.includes(f.type)) throw new ActionError("Chỉ hỗ trợ ảnh PNG, JPG, WEBP.");
  }
  const parts: string[] = [];
  let confSum = 0;
  for (const f of files) {
    let input: Buffer;
    try {
      input = await prepare(Buffer.from(await f.arrayBuffer()));
    } catch (e) {
      if (e instanceof ActionError) throw e;
      throw new ActionError(m.unreadable);
    }
    const r = await serial(async () => {
      const worker = await getWorker();
      return worker.recognize(input);
    }, m.busy);
    parts.push(cleanOcrText(r.data.text));
    confSum += r.data.confidence;
  }
  const text = parts.filter(Boolean).join("\n\n");
  if (text.replace(/\s/g, "").length < 40) throw new ActionError(m.empty);
  return { text, confidence: Math.round(confSum / files.length) };
}
