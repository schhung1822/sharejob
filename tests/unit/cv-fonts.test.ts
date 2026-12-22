import { describe, expect, it } from "vitest";
import { fontFaceCss, fontFaceUrlCss, PAIRINGS, resolveCvFontFile } from "@/server/cv/fonts";
import { FONT_PAIRINGS } from "@/server/ai/schemas";

describe("phông của mẫu CV", () => {
  it("mọi cặp phông trong danh sách đều có định nghĩa và có tệp phông tiếng Việt", () => {
    for (const p of FONT_PAIRINGS) {
      expect(PAIRINGS[p]).toBeTruthy();
      const css = fontFaceCss(p);
      expect(css).toContain(`font-family:'${PAIRINGS[p].heading}'`);
      expect(css).toMatch(/unicode-range:[^;]*U\+1EA0/i); // có subset vietnamese
    }
  });

  it("bản trỏ URL chỉ dùng /api/cv-fonts/<tệp hợp lệ>, không nhúng base64", () => {
    for (const p of FONT_PAIRINGS) {
      const css = fontFaceUrlCss(p);
      expect(css).not.toContain("base64");
      const urls = [...css.matchAll(/url\(\/api\/cv-fonts\/([^)]+)\)/g)].map((m) => m[1]!);
      expect(urls.length).toBeGreaterThan(0);
      for (const u of urls) expect(resolveCvFontFile(u)).not.toBeNull();
    }
  });

  it("resolveCvFontFile từ chối tên lạ và cố thoát thư mục", () => {
    for (const bad of [
      "",
      "../package.json",
      "..%2Fpackage.json",
      "inter-latin-400-normal.woff2/../../x",
      "inter-latin-400-normal.woff",
      "inter-latin-123-normal.woff2",
      "khong-co-latin-400-normal.woff2",
      "inter-greek-400-normal.woff2",
      "inter-latin-400-italic.woff2",
      "C:\\Windows\\win.ini",
    ])
      expect(resolveCvFontFile(bad), bad).toBeNull();
    expect(resolveCvFontFile("inter-latin-400-normal.woff2")).toMatch(
      /@fontsource[\\/]inter[\\/]files[\\/]inter-latin-400-normal\.woff2$/,
    );
    expect(resolveCvFontFile("plus-jakarta-sans-vietnamese-700-normal.woff2")).not.toBeNull();
    expect(resolveCvFontFile("playfair-display-latin-600-normal.woff2")).not.toBeNull();
  });
});
