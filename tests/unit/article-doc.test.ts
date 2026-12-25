import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getSchema } from "@tiptap/react";
import { describe, expect, it } from "vitest";
import { ArticleBody } from "@/components/article/article-body";
import { articleExtensions } from "@/components/article/editor-extensions";
import {
  docToMarkdown,
  isSafeHref,
  looksLikeMarkdown,
  markdownToDoc,
  markdownToText,
  normalizeHref,
  type ArticleNode,
} from "@/lib/article-doc";
import { extractToc } from "@/lib/handbook";
import { HANDBOOK_ARTICLES } from "@/server/handbook/articles";

const schema = getSchema(articleExtensions());
/** HTML trang công khai; xuống dòng trong HTML chỉ là khoảng trắng, đậm lồng nghiêng hay nghiêng lồng đậm là như nhau. */
const html = (body: string) =>
  renderToStaticMarkup(createElement(ArticleBody, { id: "x", body, toc: [] }))
    .replace(/^<article[^>]*>|<\/article>$/g, "")
    .replace(/\s+/g, " ")
    .replace(/<em><strong>([^<]*)<\/strong><\/em>/g, "<strong><em>$1</em></strong>");
/** Nạp vào đúng cấu trúc của trình soạn thảo (sai cấu trúc thì ném lỗi) rồi ghi lại ra markdown. */
function roundTrip(md: string): string {
  const doc = schema.nodeFromJSON(markdownToDoc(md));
  doc.check();
  return docToMarkdown(doc.toJSON() as ArticleNode);
}
const p = (...content: ArticleNode[]): ArticleNode => ({ type: "paragraph", content });
const t = (text: string, ...marks: string[]): ArticleNode => ({
  type: "text",
  text,
  ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}),
});
const md = (...content: ArticleNode[]) => docToMarkdown({ type: "doc", content });

describe("bài dài: markdown qua trình soạn thảo rồi về markdown", () => {
  it.each(HANDBOOK_ARTICLES.map((a) => [a.slug, a.body] as const))("bài khởi đầu %s hiển thị y như cũ", (_, body) => {
    const next = roundTrip(body);
    expect(html(next)).toBe(html(body));
    expect(extractToc(next)).toEqual(extractToc(body));
    expect(roundTrip(next)).toBe(next); // lưu lần hai không đổi thêm gì
  });

  it.each([
    ["định dạng chữ", "Chữ **đậm**, *nghiêng*, ***cả hai***, ~~gạch~~, `mã **x**` và **đậm có `mã`**."],
    ["liên kết", "Xem [việc làm **mới**](/viec-lam?tinh=ha-noi), https://sharejob.vn và <mailto:a@b.vn>."],
    ["liên kết khai báo riêng", "Đọc [ở đây][1].\n\n[1]: https://sharejob.vn/cam-nang"],
    ["danh sách lồng nhau", "- Một\n  - Một a\n  - Một b\n    1. sâu\n- Hai\n\n  Đoạn thứ hai của ý hai"],
    ["danh sách đánh số từ 3", "3. ba\n4. bốn"],
    ["trích dẫn", "> Câu trích\n>\n> - ý một\n> - ý hai"],
    ["bảng", "| Mục | Lương |\n| :-- | --: |\n| A \\| B | **10** triệu |\n| C | |"],
    ["đường kẻ và khối mã", "Trên\n\n---\n\n```js\nconst a = `**x**`;\n\n## không phải mục\n```"],
    ["xuống dòng", "Dòng một\\\nDòng hai\nvẫn dòng hai"],
    ["ký tự dễ nhầm", "1\\. không phải danh sách\n\n\\- gạch, 2 * 3 * 4, a_b_c, \\*sao\\*, \\[ngoặc\\], AT&T, 5 < 6"],
    ["thẻ HTML hiện thành chữ", "Chữ <b>x</b> thường"],
  ])("%s", (_, body) => {
    const next = roundTrip(body);
    expect(html(next)).toBe(html(body));
    expect(roundTrip(next)).toBe(next);
  });

  it("phần chưa có công cụ soạn giữ nguyên văn, không mất", () => {
    const body =
      'Mở bài\n\n![Ảnh trang khác](https://example.com/a.png "Ảnh")\n\n- [x] đã nộp\n- [ ] chưa nộp\n\nCó chú thích[^1].\n\n[^1]: Nội dung chú thích';
    expect(markdownToDoc(body).content!.map((n) => n.type)).toEqual([
      "paragraph",
      "rawMarkdown",
      "rawMarkdown",
      "rawMarkdown",
      "rawMarkdown",
    ]);
    expect(roundTrip(body)).toBe(body);
    const ref = "![Ảnh][a]\n\n[a]: /handbook/ban-viet.webp";
    expect(roundTrip(ref)).toBe(ref);
  });

  it("tiêu đề chỉ còn hai cấp: mục lớn và mục nhỏ", () => {
    expect(roundTrip("# Một\n\n## Hai\n\n### Ba\n\n##### Năm")).toBe("## Một\n\n## Hai\n\n### Ba\n\n### Năm");
  });

  it("bài trống là một đoạn trống; đoạn trống không sinh dòng thừa", () => {
    expect(markdownToDoc("  \n").content).toEqual([{ type: "paragraph" }]);
    expect(md({ type: "paragraph" }, p(t("a")), { type: "paragraph" }, p(t("b")))).toBe("a\n\nb");
  });
});

describe("bài dài: chữ gõ trong trình soạn thảo ghi ra markdown đúng", () => {
  it("khoảng trắng ở rìa chữ đậm nằm ngoài ký hiệu", () => {
    expect(md(p(t("Nên "), t(" ghi rõ ", "bold"), t("số liệu")))).toBe("Nên  **ghi rõ** số liệu");
    expect(md(p(t("a"), t("  ", "bold"), t("b")))).toBe("a  b");
  });

  it("chữ gõ giống ký hiệu vẫn là chữ", () => {
    for (const text of ["# thăng", "- gạch", "1. một", "> lớn", "**sao**", "[a](b)", "| a | b |", "`mã`", "~~x~~"]) {
      const out = md(p(t(text)));
      expect(markdownToDoc(out).content, out).toEqual([p(t(text))]);
    }
  });

  it("chữ đậm dính dấu câu vẫn đậm khi hiển thị", () => {
    const out = md(p(t("Gọi"), t("“JD”", "bold"), t("là mô tả công việc")));
    expect(html(out)).toContain("Gọi<strong>“JD”</strong>là mô tả công việc");
  });

  it("ô gộp của bảng dán vào được trải ra, không lệch cột", () => {
    const cell = (text: string, attrs = {}, type = "tableCell"): ArticleNode => ({
      type,
      attrs,
      content: [p(t(text))],
    });
    const out = md({
      type: "table",
      content: [
        { type: "tableRow", content: [cell("A", { rowspan: 2 }), cell("B", { colspan: 2 })] },
        { type: "tableRow", content: [cell("C"), cell("D")] },
      ],
    });
    expect(
      out.split("\n").map((l) =>
        l
          .split("|")
          .map((c) => c.trim())
          .join("|"),
      ),
    ).toEqual(["|A|B||", expect.stringMatching(/^\|-+\|-+\|-+\|$/), "||C|D|"]);
  });
});

describe("bài dài: liên kết, dán markdown, đếm chữ", () => {
  it("chỉ nhận địa chỉ an toàn", () => {
    for (const ok of ["https://a.vn", "/viec-lam", "#muc", "mailto:a@b.vn", "/"]) expect(isSafeHref(ok), ok).toBe(true);
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "//evil.vn", "abc", ""])
      expect(isSafeHref(bad), bad).toBe(false);
    expect(normalizeHref(" sharejob.vn/viec-lam ")).toBe("https://sharejob.vn/viec-lam");
    expect(normalizeHref("hotro@sharejob.vn")).toBe("mailto:hotro@sharejob.vn");
    expect(normalizeHref("javascript:alert(1)")).toBeNull();
    expect(normalizeHref("không phải link")).toBeNull();
    expect(JSON.stringify(markdownToDoc("[x](javascript:alert(1))"))).not.toContain("javascript");
  });

  it("nhận ra markdown dán vào, không nhầm chữ thường", () => {
    for (const yes of ["## Mục\n\nchữ", "- a\n- b", "có **đậm** nè", "[a](https://b.vn)"])
      expect(looksLikeMarkdown(yes), yes).toBe(true);
    for (const no of ["Chữ thường.", "Lương 10-15 triệu", "2 * 3 = 6", "#khongphaimuc"])
      expect(looksLikeMarkdown(no), no).toBe(false);
  });

  it("đếm chữ không tính ký hiệu", () => {
    expect(markdownToText("## Mục **một**\n\n- [ý](https://a.vn) hai")).toBe("Mục một ý hai");
  });
});
