import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { FontPairing } from "./renderer";

/**
 * Nhúng font có tiếng Việt vào HTML CV (data URL) - PDF không phụ thuộc mạng/font hệ thống.
 * Chỉ lấy subset latin, latin-ext, vietnamese.
 */
const FAMILIES: Record<string, { pkg: string; weights: number[] }> = {
  Inter: { pkg: "inter", weights: [400, 600, 700] },
  "Be Vietnam Pro": { pkg: "be-vietnam-pro", weights: [400, 600, 700] },
  Roboto: { pkg: "roboto", weights: [400, 500, 700] },
  Merriweather: { pkg: "merriweather", weights: [400, 700] },
  "Playfair Display": { pkg: "playfair-display", weights: [400, 600, 700] },
  "Plus Jakarta Sans": { pkg: "plus-jakarta-sans", weights: [400, 500, 600, 700] },
};

export const PAIRINGS: Record<FontPairing, { heading: string; body: string }> = {
  inter: { heading: "Inter", body: "Inter" },
  "be-vietnam-pro": { heading: "Be Vietnam Pro", body: "Be Vietnam Pro" },
  roboto: { heading: "Roboto", body: "Roboto" },
  merriweather: { heading: "Merriweather", body: "Inter" },
  playfair: { heading: "Playfair Display", body: "Inter" },
  jakarta: { heading: "Plus Jakarta Sans", body: "Plus Jakarta Sans" },
};

const cache = new Map<string, string>();
const SUBSETS = /-(latin|latin-ext|vietnamese)-\d{3}-normal\.woff2/;

function familyCss(family: string): string {
  const hit = cache.get(family);
  if (hit !== undefined) return hit;
  const meta = FAMILIES[family];
  if (!meta) return "";
  const dir = join(process.cwd(), "node_modules", "@fontsource", meta.pkg);
  const out: string[] = [];
  for (const w of meta.weights) {
    let css: string;
    try {
      css = readFileSync(join(dir, `${w}.css`), "utf8");
    } catch {
      continue;
    }
    for (const block of css.split("@font-face").slice(1)) {
      const m = /url\(\.\/files\/([^)]+\.woff2)\)/.exec(block);
      if (!m || !SUBSETS.test(m[1])) continue;
      const range = /unicode-range:\s*([^;]+);/.exec(block)?.[1];
      const data = readFileSync(join(dir, "files", m[1])).toString("base64");
      out.push(
        `@font-face{font-family:'${family}';font-style:normal;font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${data}) format('woff2');${range ? `unicode-range:${range};` : ""}}`,
      );
    }
  }
  const result = out.join("\n");
  cache.set(family, result);
  return result;
}

export function fontFaceCss(pairing: FontPairing): string {
  const p = PAIRINGS[pairing] ?? PAIRINGS.inter;
  return Array.from(new Set([p.heading, p.body]))
    .map(familyCss)
    .join("\n");
}

/** Tên tệp phông hợp lệ: `<gói>-<subset>-<trọng lượng>-normal.woff2` với gói nằm trong danh sách nhúng. */
const FONT_FILE = /^([a-z0-9-]+?)-(latin|latin-ext|vietnamese)-(\d{3})-normal\.woff2$/;

/** Đường dẫn tệp phông trong node_modules cho tên tệp được phép; tên lạ (kể cả `..`, `/`) trả về null. */
export function resolveCvFontFile(name: string): string | null {
  const m = FONT_FILE.exec(name);
  if (!m) return null;
  const meta = Object.values(FAMILIES).find((f) => f.pkg === m[1]);
  if (!meta || !meta.weights.includes(Number(m[3]))) return null;
  return join(process.cwd(), "node_modules", "@fontsource", meta.pkg, "files", name);
}

const urlCache = new Map<string, string>();

function familyUrlCss(family: string): string {
  const hit = urlCache.get(family);
  if (hit !== undefined) return hit;
  const meta = FAMILIES[family];
  if (!meta) return "";
  const dir = join(process.cwd(), "node_modules", "@fontsource", meta.pkg);
  const out: string[] = [];
  for (const w of meta.weights) {
    let css: string;
    try {
      css = readFileSync(join(dir, `${w}.css`), "utf8");
    } catch {
      continue;
    }
    for (const block of css.split("@font-face").slice(1)) {
      const m = /url\(\.\/files\/([^)]+\.woff2)\)/.exec(block);
      if (!m || !SUBSETS.test(m[1])) continue;
      const range = /unicode-range:\s*([^;]+);/.exec(block)?.[1];
      out.push(
        `@font-face{font-family:'${family}';font-style:normal;font-weight:${w};font-display:block;src:url(/api/cv-fonts/${m[1]}) format('woff2');${range ? `unicode-range:${range};` : ""}}`,
      );
    }
  }
  const result = out.join("\n");
  urlCache.set(family, result);
  return result;
}

/**
 * Khai báo phông trỏ tới `/api/cv-fonts/<tệp>` (cùng nguồn, cache lâu) thay vì nhúng base64 - cho ảnh xem trước mẫu:
 * hàng chục khung xem trước dùng chung một lần tải phông thay vì mỗi khung mang theo hàng trăm KB.
 * Không dùng cho PDF (PDF phải tự chứa phông, không tải gì từ mạng).
 */
export function fontFaceUrlCss(pairing: FontPairing): string {
  const p = PAIRINGS[pairing] ?? PAIRINGS.inter;
  return Array.from(new Set([p.heading, p.body]))
    .map(familyUrlCss)
    .join("\n");
}
