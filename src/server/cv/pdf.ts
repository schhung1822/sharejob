import "server-only";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright-core";

/**
 * HTML → PDF bằng Chromium headless (playwright-core). JavaScript tắt khi render.
 * Tìm Chromium: CHROMIUM_PATH → PLAYWRIGHT_BROWSERS_PATH, /ms-playwright, /opt/pw-browsers
 * (mẫu chromium-* / chrome-linux* / chrome) → để playwright-core tự tìm.
 */

function findChromium(): string | undefined {
  if (process.env.CHROMIUM_PATH && existsSync(process.env.CHROMIUM_PATH)) return process.env.CHROMIUM_PATH;
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, "/ms-playwright", "/opt/pw-browsers"].filter(
    (r): r is string => Boolean(r) && existsSync(r as string),
  );
  for (const root of roots) {
    let dirs: string[] = [];
    try {
      dirs = readdirSync(root)
        .filter((d) => /^chromium-\d+$/.test(d))
        .sort()
        .reverse();
    } catch {
      continue;
    }
    for (const d of dirs) {
      let subs: string[] = [];
      try {
        subs = readdirSync(join(root, d)).filter((s) => s.startsWith("chrome-linux"));
      } catch {
        continue;
      }
      for (const s of subs) {
        const p = join(root, d, s, "chrome");
        if (existsSync(p)) return p;
      }
    }
  }
  return undefined;
}

const g = globalThis as unknown as { __cvBrowser?: Promise<Browser> };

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

export async function htmlToPdf(html: string): Promise<Buffer> {
  const b = await browser();
  const ctx = await b.newContext({ javaScriptEnabled: false, offline: true });
  try {
    const page = await ctx.newPage();
    await page.setContent(html, { waitUntil: "load", timeout: 30_000 });
    await page.emulateMedia({ media: "print" });
    const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    return Buffer.from(pdf);
  } finally {
    await ctx.close();
  }
}
