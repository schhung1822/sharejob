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
};

export const PAIRINGS: Record<FontPairing, { heading: string; body: string }> = {
  inter: { heading: "Inter", body: "Inter" },
  "be-vietnam-pro": { heading: "Be Vietnam Pro", body: "Be Vietnam Pro" },
  roboto: { heading: "Roboto", body: "Roboto" },
  merriweather: { heading: "Merriweather", body: "Inter" },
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
