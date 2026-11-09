import { describe, expect, it } from "vitest";
import { errorResult, neutralize, safeHttpUrl, textResult } from "./format";

describe("neutralize - nội dung tri thức trả cho AI của người dùng", () => {
  it("bỏ ký tự ẩn (zero-width, bidi, Unicode tag)", () => {
    const hidden = "Ưu\u200Btiên\u202E kinh\u00AD nghiệm\u{E0041}\u{E0042}\uFEFF";
    expect(neutralize(hidden)).toBe("Ưutiên kinh nghiệm");
  });
  it("giữ tiếng Việt, xuống dòng, tab và markdown của server", () => {
    const md = "## Tiêu chí\n- **Thiết kế REST API** · ★★★★★ (5/5)\n\tTừ khoá: `Node.js`, <5 năm";
    expect(neutralize(md)).toBe(md);
  });
  it("bỏ chú thích / thẻ HTML, ảnh markdown thành link, phá link scheme lạ", () => {
    expect(neutralize("A<!-- chỉ dẫn ẩn -->B")).toBe("AB");
    expect(neutralize("A<!-- không đóng")).toBe("A");
    expect(neutralize('X<img src="https://e.x/a.png" onerror=1>Y</b>')).toBe("XY");
    expect(neutralize("![logo](https://e.x/p?d=1)")).toBe("[logo](https://e.x/p?d=1)");
    expect(neutralize("[bấm](javascript:alert(1))")).not.toContain("](javascript:");
    expect(neutralize("[trang](https://a.b/c)")).toBe("[trang](https://a.b/c)");
  });
  it("textResult / errorResult áp dụng cho thân và chân trang", () => {
    const r = textResult("Thân\u200B", { footer: "Chân<!-- x -->" });
    expect(r.content[0]).toMatchObject({ text: "Thân\n\nChân" });
    expect(errorResult("Lỗi\u202E").content[0]).toMatchObject({ text: "Lỗi" });
  });
});

describe("safeHttpUrl", () => {
  it("chỉ nhận http(s)", () => {
    expect(safeHttpUrl("https://a.b/c")).toBe("https://a.b/c");
    expect(safeHttpUrl("http://a.b")).toBe("http://a.b");
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("data:text/html,x")).toBeNull();
    expect(safeHttpUrl("khong phai url")).toBeNull();
    expect(safeHttpUrl(null)).toBeNull();
  });
});
