import { describe, expect, it } from "vitest";
import {
  blocksToHtml,
  blocksToLines,
  docToRichText,
  isPlainLines,
  linesToBlocks,
  parseInline,
  parseRichText,
  richTextToDoc,
  richTextToPlain,
  type DocNode,
  type RichBlock,
} from "@/lib/rich-text";

/** Đi một vòng: chữ → tài liệu của trình soạn thảo → chữ. Đây là đường người dùng thật sự đi khi mở lại tin để sửa. */
const roundTrip = (text: string) => docToRichText(richTextToDoc(text));

describe("tin cũ mỗi ý một dòng vẫn hiện thành danh sách gạch đầu dòng", () => {
  it("nhận ra dạng cũ: từ hai dòng liền nhau, không dòng trống, không ký hiệu định dạng", () => {
    expect(isPlainLines("Một\nHai")).toBe(true);
    expect(isPlainLines("- Một\n• Hai\n* Ba")).toBe(true);
    expect(isPlainLines("Một dòng duy nhất")).toBe(false);
    expect(isPlainLines("Đoạn một\n\nĐoạn hai")).toBe(false);
    expect(isPlainLines("1. Bước một\n2. Bước hai")).toBe(false);
    expect(isPlainLines("### Tiêu đề\nÝ một")).toBe(false);
    expect(isPlainLines("**Đậm** và chữ\nDòng sau")).toBe(false);
    expect(isPlainLines("*nghiêng*\nDòng sau")).toBe(false);
  });

  it("bỏ ký hiệu đầu dòng, giữ thứ tự và cả ý trùng nhau", () => {
    expect(parseRichText("- Một\n• Hai\n* Ba\n+ Bốn\n– Năm\n- Một")).toEqual<RichBlock[]>([
      { type: "ul", items: ["Một", "Hai", "Ba", "Bốn", "Năm", "Một"].map((text) => [{ text }]) },
    ]);
  });

  it("có dòng trống ở giữa thì là dạng mới: tách thành các khối, không còn là một danh sách", () => {
    expect(parseRichText("Một\n\nHai").map((b) => b.type)).toEqual(["p", "p"]);
    expect(parseRichText("- Một\n\n- Hai").map((b) => b.type)).toEqual(["ul", "ul"]);
  });

  it("xuống dòng kiểu Windows cũng được", () => {
    expect(parseRichText("Một\r\nHai")).toEqual<RichBlock[]>([
      { type: "ul", items: [[{ text: "Một" }], [{ text: "Hai" }]] },
    ]);
  });

  it("dòng có dấu * vẫn nguyên chữ, không bị biến thành danh sách", () => {
    // 'Lương 5 * 3' một dòng: không đủ hai dòng để là dạng cũ, cũng không đủ cặp dấu để là nghiêng
    expect(parseRichText("Lương 5 * 3")).toEqual<RichBlock[]>([{ type: "p", inline: [{ text: "Lương 5 * 3" }] }]);
  });

  it("danh sách ý có sẵn (tin minh hoạ, tin nhập sẵn) thành một danh sách; bỏ ý trống", () => {
    expect(linesToBlocks(["Một", "  ", "Hai "])).toEqual<RichBlock[]>([
      { type: "ul", items: [[{ text: "Một" }], [{ text: "Hai" }]] },
    ]);
    expect(linesToBlocks([])).toEqual([]);
  });
});

describe("đọc markdown rút gọn", () => {
  it("văn bản trống hoặc chỉ khoảng trắng: không có khối nào", () => {
    expect(parseRichText("")).toEqual([]);
    expect(parseRichText("  \n \n")).toEqual([]);
  });

  it("đoạn văn, tiêu đề nhỏ, danh sách gạch đầu dòng và đánh số, tách bằng dòng trống", () => {
    const blocks = parseRichText(
      [
        "Giới thiệu ngắn.",
        "",
        "### Nhiệm vụ",
        "",
        "- Tìm khách",
        "- Chăm sóc khách",
        "",
        "1. Gọi",
        "2. Hẹn",
        "",
        "Hết.",
      ].join("\n"),
    );
    expect(blocks.map((b) => b.type)).toEqual(["p", "h", "ul", "ol", "p"]);
    expect(blocksToLines(blocks)).toEqual([
      "Giới thiệu ngắn.",
      "Nhiệm vụ",
      "Tìm khách",
      "Chăm sóc khách",
      "Gọi",
      "Hẹn",
      "Hết.",
    ]);
  });

  it("danh sách đổi kiểu giữa chừng thì tách thành hai danh sách", () => {
    const blocks = parseRichText("Mở đầu\n\n- a\n1. b\n2. c");
    expect(blocks.map((b) => b.type)).toEqual(["p", "ul", "ol"]);
  });

  it("nhiều dòng liền nhau trong một đoạn giữ xuống dòng", () => {
    const [p] = parseRichText("Dòng một\nDòng hai\n\nĐoạn khác");
    expect(p).toEqual({ type: "p", inline: [{ text: "Dòng một\nDòng hai" }] });
  });

  it("đậm, nghiêng, vừa đậm vừa nghiêng", () => {
    expect(parseInline("a **b** *c* ***d*** e")).toEqual([
      { text: "a " },
      { text: "b", bold: true },
      { text: " " },
      { text: "c", italic: true },
      { text: " " },
      { text: "d", bold: true, italic: true },
      { text: " e" },
    ]);
  });

  it("dấu * lẻ hoặc có khoảng trắng sát bên trong là chữ thường, không nuốt chữ sau", () => {
    expect(parseInline("5 * 3 * 2")).toEqual([{ text: "5 * 3 * 2" }]);
    expect(parseInline("a * b **c** d")).toEqual([{ text: "a * b " }, { text: "c", bold: true }, { text: " d" }]);
    expect(parseInline("chưa đóng **dấu")).toEqual([{ text: "chưa đóng **dấu" }]);
  });

  it("dấu thoát cho ra ký tự thường", () => {
    expect(parseInline(String.raw`5 \* 3 \\ \- \#`)).toEqual([{ text: "5 * 3 \\ - #" }]);
    // gạch chéo ngược không đi trước ký tự nào trong danh sách thoát thì giữ nguyên
    expect(parseInline(String.raw`C:\Users`)).toEqual([{ text: String.raw`C:\Users` }]);
  });

  it("đầu dòng đã thoát không bị đọc thành danh sách hay tiêu đề", () => {
    expect(
      parseRichText(String.raw`\- không phải ý` + "\n\n" + String.raw`\# không phải tiêu đề`).map((b) => b.type),
    ).toEqual(["p", "p"]);
  });

  it("chỉ có chữ: HTML, liên kết, ảnh không được diễn giải", () => {
    const blocks = parseRichText(
      "<script>alert(1)</script>\n\n[bấm](https://xau.example) ![a](https://x.example/a.png) <b>x</b>",
    );
    expect(blocks.map((b) => b.type)).toEqual(["p", "p"]);
    expect(blocksToLines(blocks).join("\n")).toContain("<script>alert(1)</script>");
    expect(blocksToLines(blocks).join("\n")).toContain("[bấm](https://xau.example)");
  });

  it("giới hạn số khối và số ý: đầu vào quá lạ không làm treo trang", () => {
    const manyBlocks = Array.from({ length: 500 }, (_, i) => `Đoạn ${i}`).join("\n\n");
    expect(parseRichText(manyBlocks)).toHaveLength(200);
    const manyItems = Array.from({ length: 500 }, (_, i) => `- ý ${i}`).join("\n") + "\n\nHết";
    const [list] = parseRichText(manyItems);
    expect(list?.type === "ul" && list.items.length).toBe(100);
  });
});

describe("chữ trơn và HTML cho nơi khác dùng", () => {
  const text = "Mở đầu **quan trọng**\n\n### Việc\n\n- Một\n- Hai\n\n1. A\n2. B";

  it("chữ trơn: ý trong danh sách có ký hiệu đầu dòng, không còn dấu định dạng", () => {
    expect(richTextToPlain(text)).toBe("Mở đầu quan trọng\n\nViệc\n\n• Một\n• Hai\n\n1. A\n2. B");
  });

  it("chữ trơn không để dấu ** chen giữa các từ (dò từ khoá phân biệt đối xử theo cụm từ)", () => {
    expect(richTextToPlain("Chỉ nhận **nữ**, không nhận *nam*")).toBe("Chỉ nhận nữ, không nhận nam");
  });

  it("HTML cho dữ liệu có cấu trúc: thoát ký tự đặc biệt, chỉ vài thẻ cố định", () => {
    const html = blocksToHtml(parseRichText("A & B <img src=x onerror=alert(1)>\n\n- **đậm** < 5"));
    expect(html).toBe(
      "<p>A &amp; B &lt;img src=x onerror=alert(1)&gt;</p><ul><li><strong>đậm</strong> &lt; 5</li></ul>",
    );
    expect(html).not.toMatch(/<img|<script/);
  });

  it("HTML: tiêu đề nhỏ thành đoạn đậm, xuống dòng thành <br>", () => {
    expect(blocksToHtml(parseRichText("### Việc\n\nHai\nDòng"))).toBe("<p><strong>Việc</strong></p><p>Hai<br>Dòng</p>");
  });
});

describe("qua lại với trình soạn thảo", () => {
  it("văn bản trống mở ra một đoạn trống (trình soạn thảo cần ít nhất một khối)", () => {
    expect(richTextToDoc("")).toEqual({ type: "doc", content: [{ type: "paragraph" }] });
    expect(docToRichText(richTextToDoc(""))).toBe("");
  });

  it("tin cũ mỗi ý một dòng mở ra thành danh sách; lưu lại là danh sách gạch đầu dòng", () => {
    const doc = richTextToDoc("Một\nHai");
    expect(doc.content?.map((n) => n.type)).toEqual(["bulletList"]);
    expect(docToRichText(doc)).toBe("- Một\n- Hai");
  });

  it("đoạn nhiều dòng mở ra thành nhiều đoạn (trình soạn thảo không có ngắt dòng mềm)", () => {
    const doc = richTextToDoc("Dòng một\nDòng hai\n\nCuối");
    expect(doc.content?.map((n) => n.type)).toEqual(["paragraph", "paragraph", "paragraph"]);
  });

  const cases: Array<[string, string]> = [
    ["đoạn văn", "Một đoạn văn bình thường."],
    ["hai đoạn", "Đoạn một.\n\nĐoạn hai."],
    ["đậm và nghiêng", "Có **đậm**, *nghiêng* và ***cả hai***."],
    ["tiêu đề và danh sách", "### Nhiệm vụ\n\n- Một\n- Hai\n\n1. Gọi\n2. Hẹn"],
    ["đoạn rồi danh sách rồi đoạn", "Mở đầu.\n\n- a\n- b\n\nKết."],
    ["danh sách có định dạng trong ý", "- **Lương** cao\n- Làm *linh hoạt*"],
    ["dấu sao trong chữ", String.raw`Lương 5 \* 3 \* 2`],
    ["gạch chéo ngược", String.raw`Đường dẫn C:\\Users`],
    [
      "đoạn bắt đầu bằng ký hiệu danh sách",
      String.raw`\- không phải ý` + "\n\n" + String.raw`1\. không phải số` + "\n\n" + String.raw`\# không phải tiêu đề`,
    ],
  ];
  for (const [name, text] of cases)
    it(`đi một vòng không đổi: ${name}`, () => {
      expect(roundTrip(text)).toBe(text);
      // và hiển thị công khai y như cũ
      expect(parseRichText(roundTrip(text))).toEqual(parseRichText(text));
    });

  it("khoảng trắng nằm ngoài dấu định dạng, không làm hỏng cặp dấu", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Xin " },
            { type: "text", text: " chào bạn ", marks: [{ type: "bold" }] },
            { type: "text", text: "nhé" },
          ],
        },
      ],
    };
    const md = docToRichText(doc);
    expect(md).toBe("Xin  **chào bạn** nhé");
    expect(parseRichText(md)).toEqual([
      { type: "p", inline: [{ text: "Xin  " }, { text: "chào bạn", bold: true }, { text: " nhé" }] },
    ]);
  });

  it("chữ gõ trong trình soạn thảo trông như ký hiệu danh sách vẫn là chữ sau khi lưu", () => {
    for (const typed of [
      "- giống ý",
      "+ giống ý",
      "• giống ý",
      "1. giống số",
      "2) giống số",
      "# giống tiêu đề",
      "## giống tiêu đề",
    ]) {
      const doc: DocNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: typed }] }] };
      const back = parseRichText(docToRichText(doc));
      expect(back).toEqual([{ type: "p", inline: [{ text: typed }] }]);
    }
  });

  it("dấu * và \\ người dùng gõ được thoát, đọc lại đúng", () => {
    const typed = "a*b* và c\\d **không đậm**";
    const doc: DocNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: typed }] }] };
    expect(parseRichText(docToRichText(doc))).toEqual([{ type: "p", inline: [{ text: typed }] }]);
  });

  it("đoạn trống bị bỏ, không để lại dòng trống thừa", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        { type: "paragraph" },
        { type: "paragraph", content: [{ type: "text", text: "A" }] },
        { type: "paragraph" },
      ],
    };
    expect(docToRichText(doc)).toBe("A");
  });

  it("danh sách lồng nhau (nếu có) không làm mất chữ: gộp vào ý cha", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "Cha" }] },
                { type: "paragraph", content: [{ type: "text", text: "Con" }] },
              ],
            },
          ],
        },
      ],
    };
    expect(docToRichText(doc)).toBe("- Cha Con");
  });

  it("tiêu đề nhỏ bỏ định dạng đậm / nghiêng bên trong", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Việc", marks: [{ type: "bold" }] }] },
      ],
    };
    expect(docToRichText(doc)).toBe("### Việc");
  });
});
