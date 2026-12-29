import "server-only";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright-core";

/**
 * HTML → PDF bằng Chromium headless (playwright-core). JavaScript tắt khi render.
 * Tìm Chromium: CHROMIUM_PATH → PLAYWRIGHT_BROWSERS_PATH, /ms-playwright, /opt/pw-browsers
 * (mẫu chromium-* / chrome-linux* / chrome) → để playwright-core tự tìm.
 * Các đường dẫn này nằm ngoài dự án và chỉ biết lúc chạy: ghi chú `turbopackIgnore` để Turbopack (Next 16)
 * không coi đó là truy cập tệp động rồi gom cả dự án vào phần trace của máy chủ.
 */

function findChromium(): string | undefined {
  if (process.env.CHROMIUM_PATH && existsSync(/* turbopackIgnore: true */ process.env.CHROMIUM_PATH))
    return process.env.CHROMIUM_PATH;
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, "/ms-playwright", "/opt/pw-browsers"].filter(
    (r): r is string => Boolean(r) && existsSync(/* turbopackIgnore: true */ r as string),
  );
  for (const root of roots) {
    let dirs: string[] = [];
    try {
      dirs = readdirSync(/* turbopackIgnore: true */ root)
        .filter((d) => /^chromium-\d+$/.test(d))
        .sort()
        .reverse();
    } catch {
      continue;
    }
    for (const d of dirs) {
      let subs: string[] = [];
      try {
        subs = readdirSync(/* turbopackIgnore: true */ join(root, d)).filter((s) => s.startsWith("chrome-linux"));
      } catch {
        continue;
      }
      for (const s of subs) {
        const p = join(root, d, s, "chrome");
        if (existsSync(/* turbopackIgnore: true */ p)) return p;
      }
    }
  }
  return undefined;
}

const g = globalThis as unknown as {
  __cvBrowser?: Promise<Browser>;
  __cvPdfSlots?: { active: number; waiting: Array<() => void> };
};

async function browser(): Promise<Browser> {
  if (g.__cvBrowser) {
    const b = await g.__cvBrowser.catch(() => null);
    if (b?.isConnected()) return b;
  }
  const { chromium } = await import("playwright-core");
  g.__cvBrowser = chromium.launch({
    executablePath: findChromium(),
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"],
  });
  return g.__cvBrowser;
}

/** Số trang PDF render đồng thời / số yêu cầu được chờ (mỗi trang Chromium tốn ~50-150MB RAM). */
export const PDF_MAX_CONCURRENT = 2;
export const PDF_MAX_QUEUED = 20;
const PDF_TIMEOUT_MS = 30_000;

export class PdfBusyError extends Error {
  constructor() {
    super("Máy chủ đang bận tạo PDF");
  }
}

const pool = (g.__cvPdfSlots ??= { active: 0, waiting: [] });

/** Giới hạn số lần render đồng thời; hàng chờ đầy → PdfBusyError (không xếp hàng vô hạn). */
export async function withPdfSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (pool.active >= PDF_MAX_CONCURRENT) {
    if (pool.waiting.length >= PDF_MAX_QUEUED) throw new PdfBusyError();
    await new Promise<void>((resolve) => pool.waiting.push(resolve));
  } else {
    pool.active++;
  }
  try {
    return await fn();
  } finally {
    const next = pool.waiting.shift();
    if (next) next();
    else pool.active--;
  }
}

/** Chỉ cho tài nguyên nhúng sẵn (data:/blob:/about:) - chặn http(s), file://, ws... (SSRF, đọc file máy chủ). */
export function isAllowedPdfResource(url: string): boolean {
  return /^(data|blob|about):/i.test(url);
}

export async function htmlToPdf(html: string): Promise<Buffer> {
  return withPdfSlot(async () => {
    const b = await browser();
    const ctx = await b.newContext({ javaScriptEnabled: false, offline: true, serviceWorkers: "block" });
    // page.pdf() không có tham số timeout: quá hạn thì đóng context để lời gọi đang treo bị huỷ và trả slot
    const killer = setTimeout(() => void ctx.close().catch(() => {}), PDF_TIMEOUT_MS * 2);
    try {
      ctx.setDefaultTimeout(PDF_TIMEOUT_MS);
      await ctx.route("**/*", (route) =>
        isAllowedPdfResource(route.request().url()) ? route.continue() : route.abort("blockedbyclient"),
      );
      const page = await ctx.newPage();
      await page.setContent(html, { waitUntil: "load", timeout: PDF_TIMEOUT_MS });
      await page.emulateMedia({ media: "print" });
      const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
      return Buffer.from(pdf);
    } finally {
      clearTimeout(killer);
      await ctx.close().catch(() => {});
    }
  });
}
