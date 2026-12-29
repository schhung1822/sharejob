import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Trình nén CSS (Lightning CSS của Tailwind) coi `-webkit-backdrop-filter` viết SAU là bản ghi đè và bỏ dòng chuẩn:
 * kính mờ biến mất trên Chrome, Edge, Firefox mà xem mã nguồn không thấy gì sai.
 */
const APP_DIR = path.join(process.cwd(), "src");

const cssFiles = readdirSync(APP_DIR, { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".css"))
  .map((f) => path.join(APP_DIR, f));

describe("backdrop-filter", () => {
  it("bản -webkit- luôn đứng trước bản chuẩn trong cùng một khối", () => {
    expect(cssFiles.length).toBeGreaterThan(0);
    const wrong: string[] = [];
    for (const file of cssFiles) {
      // Mỗi khối trong cùng (không chứa khối con) giữa một cặp ngoặc nhọn
      for (const block of readFileSync(file, "utf8").match(/\{[^{}]*\}/g) ?? []) {
        const standard = block.search(/(?<![\w-])backdrop-filter\s*:/);
        const webkit = block.search(/-webkit-backdrop-filter\s*:/);
        if (standard >= 0 && webkit > standard) wrong.push(`${path.basename(file)}: ${block.trim()}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
