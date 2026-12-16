/**
 * Văn bản có định dạng của tin tuyển dụng (mô tả, yêu cầu, quyền lợi).
 *
 * Lưu trong DB dưới dạng **markdown rút gọn**, vẫn là chuỗi văn bản như trước:
 *   - đoạn văn cách nhau bằng dòng trống
 *   - `### Tiêu đề nhỏ`
 *   - danh sách gạch đầu dòng `- ...` và danh sách đánh số `1. ...`
 *   - **đậm** và *nghiêng*
 * Không có liên kết, ảnh, bảng hay HTML: thứ không có trong danh sách trên chỉ là chữ thường, nên người đăng không thể
 * chèn đường dẫn lừa đảo hay mã độc vào tin. Hiển thị bằng phần tử React dựng từ `RichBlock` (không dùng
 * `dangerouslySetInnerHTML`), nên không có đường nào để chữ biến thành HTML.
 *
 * Tin đăng trước khi có trình soạn thảo là mỗi ý một dòng, không có ký hiệu: `isPlainLines` nhận ra và vẫn hiển thị thành
 * danh sách gạch đầu dòng như trước. Trình soạn thảo luôn tách đoạn bằng dòng trống nên không bao giờ sinh ra dạng này.
 *
 * File này không import gì của Tiptap: nó chỉ biết hình dạng JSON của tài liệu để chuyển qua lại.
 */

export type Inline = { text: string; bold?: boolean; italic?: boolean };

export type RichBlock =
  | { type: "p"; inline: Inline[] }
  | { type: "h"; inline: Inline[] }
  | { type: "ul"; items: Inline[][] }
  | { type: "ol"; items: Inline[][] };

/** Giới hạn số khối / số ý trong một danh sách: chữ tối đa vài nghìn ký tự nên không bao giờ chạm, chỉ để chặn đầu vào quá lạ. */
const MAX_BLOCKS = 200;
const MAX_ITEMS = 100;

const BULLET = /^\s*[-*+•–]\s+(.*)$/;
const ORDERED = /^\s*\d{1,3}[.)]\s+(.*)$/;
const HEADING = /^\s{0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/;

/** Ký tự được phép thoát bằng dấu gạch chéo ngược. */
const ESCAPABLE = String.raw`\\*#+\-.)•–`;
const ESCAPE_RE = new RegExp(String.raw`\\([${ESCAPABLE}])`, "g");

const unescape = (s: string) => s.replace(ESCAPE_RE, "$1");
const escapeText = (s: string) => s.replace(/[\\*]/g, "\\$&");

/** Dạng cũ: nhiều dòng liền nhau, không dòng trống, không ký hiệu định dạng. */
export function isPlainLines(text: string): boolean {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const filled = lines.filter((l) => l.trim());
  if (filled.length < 2) return false;
  const first = lines.findIndex((l) => l.trim());
  const last = lines.length - 1 - [...lines].reverse().findIndex((l) => l.trim());
  if (lines.slice(first, last + 1).some((l) => !l.trim())) return false;
  const marked = new RegExp(String.raw`\\[${ESCAPABLE}]`);
  // Dấu * (đậm, nghiêng) hoặc chữ đã thoát là dấu hiệu của trình soạn thảo, không phải tin cũ
  return !filled.some(
    (l) => HEADING.test(l) || ORDERED.test(l) || l.replace(/^\s*[-*+•–]\s+/, "").includes("*") || marked.test(l),
  );
}

const INLINE_SOURCE = String.raw`\\([${ESCAPABLE}])|\*\*\*((?:\\.|[^*\\])+)\*\*\*|\*\*((?:\\.|[^*\\])+)\*\*|\*((?:\\.|[^*\\])+)\*`;

/** Đổi `**đậm**`, `*nghiêng*`, `***cả hai***` thành các đoạn chữ; ký hiệu không đủ cặp (hoặc có khoảng trắng sát dấu) giữ nguyên là chữ thường. */
export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  const push = (text: string, bold = false, italic = false) => {
    if (!text) return;
    const prev = out[out.length - 1];
    if (prev && !!prev.bold === bold && !!prev.italic === italic) prev.text += text;
    else out.push({ text, ...(bold ? { bold } : {}), ...(italic ? { italic } : {}) });
  };
  const re = new RegExp(INLINE_SOURCE, "g");
  let last = 0;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    const at = m.index;
    push(src.slice(last, at));
    if (m[1] !== undefined) {
      push(m[1]);
      last = at + m[0].length;
      continue;
    }
    const content = m[2] ?? m[3] ?? m[4] ?? "";
    if (/^\s|\s$/.test(content)) {
      // Dấu * có khoảng trắng sát bên trong không phải ký hiệu định dạng: giữ nguyên là chữ, thử lại từ ký tự kế tiếp
      push(src.charAt(at));
      last = at + 1;
      re.lastIndex = last;
      continue;
    }
    push(unescape(content), m[2] !== undefined || m[3] !== undefined, m[2] !== undefined || m[4] !== undefined);
    last = at + m[0].length;
  }
  push(src.slice(last));
  return out;
}

const plainInline = (text: string): Inline[] => (text ? [{ text }] : []);

/** Chữ cũ mỗi ý một dòng → một danh sách gạch đầu dòng (bỏ ký hiệu đầu dòng và dòng trống như trước). */
function legacyBlocks(text: string): RichBlock[] {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.replace(/^\s*[-•*+–]\s+/, "").trim())
    .filter(Boolean);
  const items = lines.slice(0, MAX_ITEMS).map(plainInline);
  return items.length ? [{ type: "ul", items }] : [];
}

export function parseRichText(text: string): RichBlock[] {
  if (!text.trim()) return [];
  if (isPlainLines(text)) return legacyBlocks(text);
  const blocks: RichBlock[] = [];
  let para: string[] = [];
  let list: { type: "ul" | "ol"; items: Inline[][] } | null = null;
  const flushPara = () => {
    if (para.length) blocks.push({ type: "p", inline: parseInline(para.join("\n")) });
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };
  const addItem = (type: "ul" | "ol", body: string) => {
    flushPara();
    if (list && list.type !== type) flushList();
    list ??= { type, items: [] };
    if (list.items.length < MAX_ITEMS) list.items.push(parseInline(body.trim()));
  };
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (!line.trim()) {
      flushPara();
      flushList();
      continue;
    }
    const heading = HEADING.exec(line);
    const bullet = BULLET.exec(line);
    const ordered = ORDERED.exec(line);
    if (heading) {
      flushPara();
      flushList();
      blocks.push({ type: "h", inline: parseInline(heading[1] ?? "") });
    } else if (bullet) addItem("ul", bullet[1] ?? "");
    else if (ordered) addItem("ol", ordered[1] ?? "");
    else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara();
  flushList();
  return blocks.slice(0, MAX_BLOCKS);
}

/** Danh sách ý có sẵn (tin minh hoạ, tin nhập sẵn) → khối hiển thị. */
export function linesToBlocks(lines: readonly string[]): RichBlock[] {
  const items = lines
    .map((l) => l.trim())
    .filter(Boolean)
    .map(plainInline);
  return items.length ? [{ type: "ul", items }] : [];
}

const inlineText = (inline: Inline[]) => inline.map((s) => s.text).join("");

/** Mỗi đoạn / tiêu đề / ý là một dòng chữ trơn (dùng cho văn bản mô tả công việc đưa vào ô tạo CV). */
export function blocksToLines(blocks: readonly RichBlock[]): string[] {
  return blocks.flatMap((b) =>
    b.type === "ul" || b.type === "ol" ? b.items.map(inlineText) : inlineText(b.inline).split("\n"),
  );
}

/** Chữ trơn của cả đoạn văn bản, đủ để dò từ khoá hoặc cho người duyệt đọc: ý trong danh sách có ký hiệu đầu dòng. */
export function richTextToPlain(text: string): string {
  return parseRichText(text)
    .map((b) =>
      b.type === "ul"
        ? b.items.map((i) => `• ${inlineText(i)}`).join("\n")
        : b.type === "ol"
          ? b.items.map((i, n) => `${n + 1}. ${inlineText(i)}`).join("\n")
          : inlineText(b.inline),
    )
    .join("\n\n");
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function inlineHtml(inline: Inline[]): string {
  return inline
    .map((s) => {
      let html = escapeHtml(s.text).replace(/\n/g, "<br>");
      if (s.italic) html = `<em>${html}</em>`;
      if (s.bold) html = `<strong>${html}</strong>`;
      return html;
    })
    .join("");
}

/** HTML an toàn (chữ đã thoát, chỉ vài thẻ cố định) cho dữ liệu có cấu trúc JobPosting của công cụ tìm kiếm. */
export function blocksToHtml(blocks: readonly RichBlock[]): string {
  return blocks
    .map((b) => {
      if (b.type === "p") return `<p>${inlineHtml(b.inline)}</p>`;
      if (b.type === "h") return `<p><strong>${inlineHtml(b.inline)}</strong></p>`;
      const tag = b.type;
      return `<${tag}>${b.items.map((i) => `<li>${inlineHtml(i)}</li>`).join("")}</${tag}>`;
    })
    .join("");
}

// ---- Qua lại với tài liệu của trình soạn thảo (Tiptap / ProseMirror JSON) ------------------------------------------------

export type DocNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
  marks?: Array<{ type: string }>;
};

const textNode = (s: Inline): DocNode => ({
  type: "text",
  text: s.text,
  ...(s.bold || s.italic
    ? { marks: [...(s.bold ? [{ type: "bold" }] : []), ...(s.italic ? [{ type: "italic" }] : [])] }
    : {}),
});

/** Chữ có xuống dòng trong một đoạn → nhiều đoạn (trình soạn thảo không có ngắt dòng mềm). */
function splitLinesInline(inline: Inline[]): Inline[][] {
  const lines: Inline[][] = [[]];
  for (const seg of inline)
    seg.text.split("\n").forEach((part, i) => {
      if (i > 0) lines.push([]);
      if (part) lines[lines.length - 1]!.push({ ...seg, text: part });
    });
  return lines;
}

const paragraph = (inline: Inline[]): DocNode => ({
  type: "paragraph",
  ...(inline.length ? { content: inline.map(textNode) } : {}),
});

export function richTextToDoc(text: string): DocNode {
  const content: DocNode[] = [];
  for (const b of parseRichText(text)) {
    if (b.type === "p") content.push(...splitLinesInline(b.inline).map(paragraph));
    else if (b.type === "h")
      content.push({
        type: "heading",
        attrs: { level: 3 },
        content: inlineText(b.inline) ? [{ type: "text", text: inlineText(b.inline).replace(/\n/g, " ") }] : undefined,
      });
    else
      content.push({
        type: b.type === "ul" ? "bulletList" : "orderedList",
        ...(b.type === "ol" ? { attrs: { start: 1 } } : {}),
        content: b.items.map((item) => ({
          type: "listItem",
          content: [paragraph(item.map((s) => ({ ...s, text: s.text.replace(/\n/g, " ") })))],
        })),
      });
  }
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

/** Một đoạn chữ có định dạng → markdown: khoảng trắng đầu/cuối đặt ngoài dấu để ký hiệu luôn dính sát chữ. */
function nodesToMarkdown(nodes: DocNode[] | undefined, plain = false): string {
  return (nodes ?? [])
    .map((n) => {
      if (n.type === "hardBreak") return " ";
      if (n.type !== "text" || !n.text) return nodesToMarkdown(n.content, plain);
      const bold = !plain && Boolean(n.marks?.some((m) => m.type === "bold"));
      const italic = !plain && Boolean(n.marks?.some((m) => m.type === "italic"));
      if (!bold && !italic) return escapeText(n.text);
      const [, lead = "", core = "", trail = ""] = /^(\s*)([\s\S]*?)(\s*)$/.exec(n.text) ?? [];
      if (!core) return n.text;
      const d = bold && italic ? "***" : bold ? "**" : "*";
      return `${lead}${d}${escapeText(core)}${d}${trail}`;
    })
    .join("");
}

/** Đoạn văn bắt đầu bằng thứ giống ký hiệu danh sách / tiêu đề thì thoát ký hiệu, để đọc lại vẫn là chữ thường. */
function escapeLineStart(s: string): string {
  return s
    .replace(/^(\s*)([-+•–])(?=\s)/, "$1\\$2")
    .replace(/^(\s*)(#)(?=#*\s)/, "$1\\$2")
    .replace(/^(\s*\d{1,3})([.)])(?=\s)/, "$1\\$2");
}

export function docToRichText(doc: DocNode): string {
  const blocks: string[] = [];
  const itemsOf = (list: DocNode) =>
    (list.content ?? []).flatMap((li) => {
      // Mỗi ý chỉ một đoạn (cấu trúc của trình soạn thảo đã chặn lồng nhau); phòng khi có thêm thì gộp bằng khoảng trắng
      const text = (li.content ?? [])
        .map((c) => nodesToMarkdown(c.content).trim())
        .filter(Boolean)
        .join(" ");
      return text ? [text] : [];
    });
  for (const node of doc.content ?? []) {
    if (node.type === "paragraph") {
      const text = nodesToMarkdown(node.content).trim();
      if (text) blocks.push(escapeLineStart(text));
    } else if (node.type === "heading") {
      const text = nodesToMarkdown(node.content, true).trim();
      if (text) blocks.push(`### ${text}`);
    } else if (node.type === "bulletList") {
      const items = itemsOf(node);
      if (items.length) blocks.push(items.map((t) => `- ${t}`).join("\n"));
    } else if (node.type === "orderedList") {
      const items = itemsOf(node);
      if (items.length) blocks.push(items.map((t, i) => `${i + 1}. ${t}`).join("\n"));
    }
  }
  return blocks.join("\n\n");
}
