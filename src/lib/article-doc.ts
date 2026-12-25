/**
 * Bài dài (cẩm nang) trong trình soạn thảo: markdown lưu ở DB ↔ tài liệu của Tiptap (ProseMirror JSON).
 *
 * Đọc và ghi bằng đúng bộ phân tích của trang công khai (remark + GFM, xem `ArticleBody`) nên thứ người soạn thấy trong ô
 * soạn là thứ trang công khai dựng ra. Phần markdown mà trình soạn thảo chưa có công cụ (ảnh từ trang khác, chú thích cuối trang, ô
 * việc cần làm...) không bị bỏ: cả khối giữ nguyên văn trong nút `rawMarkdown` và ghi lại y như cũ.
 *
 * File này không import gì của Tiptap; cấu trúc tài liệu khai báo ở `components/article/editor-extensions.ts`.
 */
import type { Definition, Nodes, PhrasingContent, Root, RootContent, Table, TableCell } from "mdast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import { unified } from "unified";
import { parseArticleImage } from "@/lib/handbook-image";

export type ArticleMark = { type: string; attrs?: Record<string, unknown> };
export type ArticleNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: ArticleNode[];
  text?: string;
  marks?: ArticleMark[];
};

const parser = unified().use(remarkParse).use(remarkGfm);
const writer = unified().use(remarkGfm).use(remarkStringify, {
  bullet: "-",
  emphasis: "*",
  strong: "*",
  rule: "-",
  fences: true,
  listItemIndent: "one",
});

/** Liên kết được phép: web, email, điện thoại và đường dẫn trong trang ("/viec-lam", "#muc"). */
export function isSafeHref(href: string): boolean {
  return /^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|#)\S+$/i.test(href) || href === "/";
}

/** Chữ người soạn gõ ở ô liên kết → địa chỉ dùng được; null = không hợp lệ. "sharejob.vn/viec-lam" tự thêm https://. */
export function normalizeHref(raw: string): string | null {
  const value = raw.trim();
  if (!value || /\s/.test(value)) return null;
  if (isSafeHref(value)) return value;
  if (/^[^\s@/:]+@[^\s@/:]+\.[a-z]{2,}$/i.test(value)) return `mailto:${value}`;
  if (/^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#]\S*)?$/i.test(value)) return `https://${value}`;
  return null;
}

/* ---------- markdown → tài liệu ---------- */

/** Gặp thứ trình soạn thảo không biểu diễn được: khối ngoài cùng chứa nó giữ nguyên văn. */
class Unsupported extends Error {}

type Definitions = Map<string, Definition>;

const sameMarks = (a: ArticleMark[] = [], b: ArticleMark[] = []) => JSON.stringify(a) === JSON.stringify(b);

function pushText(out: ArticleNode[], text: string, marks: ArticleMark[]) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last?.type === "text" && sameMarks(last.marks, marks)) last.text += text;
  else out.push({ type: "text", text, ...(marks.length ? { marks } : {}) });
}

function inlineToDoc(
  nodes: readonly PhrasingContent[],
  defs: Definitions,
  marks: ArticleMark[] = [],
  out: ArticleNode[] = [],
): ArticleNode[] {
  const withMark = (mark: ArticleMark, children: readonly PhrasingContent[]) =>
    inlineToDoc(children, defs, marks.some((m) => m.type === mark.type) ? marks : [...marks, mark], out);
  for (const node of nodes) {
    switch (node.type) {
      case "text":
        // Xuống dòng đơn trong markdown chỉ là khoảng trắng
        pushText(out, node.value.replace(/[ \t]*\n[ \t]*/g, " "), marks);
        break;
      case "html": // Trang công khai hiện thẻ HTML thành chữ thường
        pushText(out, node.value.replace(/\s*\n\s*/g, " "), marks);
        break;
      case "strong":
        withMark({ type: "bold" }, node.children);
        break;
      case "emphasis":
        withMark({ type: "italic" }, node.children);
        break;
      case "delete":
        withMark({ type: "strike" }, node.children);
        break;
      case "inlineCode":
        pushText(out, node.value, [...marks, { type: "code" }]);
        break;
      case "break":
        out.push({ type: "hardBreak" });
        break;
      case "link":
      case "linkReference": {
        const url = node.type === "link" ? node.url : defs.get(node.identifier)?.url;
        if (url && isSafeHref(url)) withMark({ type: "link", attrs: { href: url } }, node.children);
        else inlineToDoc(node.children, defs, marks, out);
        break;
      }
      default:
        throw new Unsupported(node.type);
    }
  }
  return out;
}

const withContent = (type: string, content: ArticleNode[], attrs?: Record<string, unknown>): ArticleNode => ({
  type,
  ...(attrs ? { attrs } : {}),
  ...(content.length ? { content } : {}),
});

function tableToDoc(node: Table, defs: Definitions): ArticleNode {
  const width = Math.max(1, ...node.children.map((r) => r.children.length));
  return {
    type: "table",
    content: node.children.map((row, r) => ({
      type: "tableRow",
      content: Array.from({ length: width }, (_, c) => ({
        type: r === 0 ? "tableHeader" : "tableCell",
        attrs: { align: node.align?.[c] ?? null },
        content: [withContent("paragraph", inlineToDoc(row.children[c]?.children ?? [], defs))],
      })),
    })),
  };
}

/** `nested`: đang ở trong trích dẫn hoặc ý của danh sách, nơi chỉ nhận đoạn văn và danh sách. */
function blockToDoc(node: RootContent, defs: Definitions, nested: boolean): ArticleNode {
  switch (node.type) {
    case "paragraph": {
      // Ảnh đứng riêng một đoạn: `![mô tả](địa chỉ "chú thích")`
      const only = node.children.length === 1 ? node.children[0] : undefined;
      if (only?.type === "image" && !nested && parseArticleImage(only.url))
        return { type: "image", attrs: { src: only.url, alt: only.alt ?? "", caption: only.title ?? "" } };
      return withContent("paragraph", inlineToDoc(node.children, defs));
    }
    case "html":
      return withContent("paragraph", inlineToDoc([node], defs));
    case "list": {
      const items = node.children.map((item) => {
        if (typeof item.checked === "boolean") throw new Unsupported("task");
        const content = item.children.map((c) => blockToDoc(c, defs, true));
        // Ý trong danh sách luôn mở bằng một đoạn văn
        if (content[0]?.type !== "paragraph") content.unshift({ type: "paragraph" });
        return { type: "listItem", content };
      });
      return node.ordered
        ? { type: "orderedList", attrs: { start: node.start ?? 1 }, content: items }
        : { type: "bulletList", content: items };
    }
  }
  if (nested) throw new Unsupported(node.type);
  switch (node.type) {
    case "heading": {
      // Tiêu đề bài đã là cấp 1: trong bài chỉ có mục lớn (cấp 2, vào mục lục) và mục nhỏ (cấp 3)
      const content = inlineToDoc(node.children, defs).map((n) =>
        n.type === "hardBreak" ? { type: "text", text: " " } : n,
      );
      return withContent("heading", content, { level: node.depth <= 2 ? 2 : 3 });
    }
    case "blockquote": {
      const content = node.children.map((c) => blockToDoc(c, defs, true));
      return { type: "blockquote", content: content.length ? content : [{ type: "paragraph" }] };
    }
    case "code":
      return withContent("codeBlock", node.value ? [{ type: "text", text: node.value }] : [], {
        language: node.lang ?? null,
      });
    case "thematicBreak":
      return { type: "horizontalRule" };
    case "table":
      return tableToDoc(node, defs);
    default:
      throw new Unsupported(node.type);
  }
}

export function markdownToDoc(markdown: string): ArticleNode {
  const source = markdown.replace(/\r\n?/g, "\n");
  const root = parser.parse(source);
  const defs: Definitions = new Map();
  for (const n of root.children) if (n.type === "definition" && !defs.has(n.identifier)) defs.set(n.identifier, n);
  const raw = (n: RootContent): ArticleNode => ({
    type: "rawMarkdown",
    content: [{ type: "text", text: source.slice(n.position?.start.offset ?? 0, n.position?.end.offset ?? 0) }],
  });
  let keptRaw = false;
  const blocks = root.children.map((n) => {
    if (n.type === "definition") return null;
    try {
      return blockToDoc(n, defs, false);
    } catch (e) {
      if (!(e instanceof Unsupported)) throw e;
      keptRaw = true;
      return raw(n);
    }
  });
  // Khối giữ nguyên văn có thể trỏ tới địa chỉ khai báo riêng ("[1]: https://..."): giữ cả các dòng khai báo đó
  const content = root.children.flatMap((n, i) => blocks[i] ?? (keptRaw ? raw(n) : []));
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

/* ---------- tài liệu → markdown ---------- */

/** Thứ tự lồng ký hiệu, ngoài vào trong. */
const WRAPPERS = ["link", "bold", "italic", "strike"] as const;

/** Gộp chữ liền nhau, bỏ khoảng trắng sát chỗ xuống dòng. */
function tidy(nodes: PhrasingContent[]): PhrasingContent[] {
  const out: PhrasingContent[] = [];
  for (const node of nodes) {
    const last = out[out.length - 1];
    if (node.type === "text" && last?.type === "text") last.value += node.value;
    else out.push(node.type === "text" ? { ...node } : node);
  }
  out.forEach((node, i) => {
    if (node.type !== "text") return;
    if (out[i + 1]?.type === "break") node.value = node.value.trimEnd();
    if (out[i - 1]?.type === "break") node.value = node.value.trimStart();
  });
  return out.filter((n) => n.type !== "text" || n.value);
}

/** Tách khoảng trắng và chỗ xuống dòng ở hai đầu ra ngoài: ký hiệu markdown phải dính sát chữ. */
function hoistEdges(nodes: PhrasingContent[]): [PhrasingContent[], PhrasingContent[], PhrasingContent[]] {
  const inner = [...nodes];
  const before: PhrasingContent[] = [];
  const after: PhrasingContent[] = [];
  for (let first = inner[0]; first; first = inner[0]) {
    if (first.type === "break") before.push(inner.shift()!);
    else if (first.type === "text" && /^\s/.test(first.value)) {
      const rest = first.value.trimStart();
      before.push({ type: "text", value: first.value.slice(0, first.value.length - rest.length) });
      if (rest) inner[0] = { type: "text", value: rest };
      else inner.shift();
    } else break;
  }
  for (let last = inner[inner.length - 1]; last; last = inner[inner.length - 1]) {
    if (last.type === "break") after.unshift(inner.pop()!);
    else if (last.type === "text" && /\s$/.test(last.value)) {
      const rest = last.value.trimEnd();
      after.unshift({ type: "text", value: last.value.slice(rest.length) });
      if (rest) inner[inner.length - 1] = { type: "text", value: rest };
      else inner.pop();
    } else break;
  }
  return [before, inner, after];
}

function inlineToMdast(nodes: readonly ArticleNode[], depth = 0): PhrasingContent[] {
  const wrapper = WRAPPERS[depth];
  if (!wrapper)
    return tidy(
      nodes.flatMap((n): PhrasingContent[] => {
        if (n.type === "hardBreak") return [{ type: "break" }];
        if (!n.text) return [];
        return n.marks?.some((m) => m.type === "code")
          ? [{ type: "inlineCode", value: n.text }]
          : [{ type: "text", value: n.text }];
      }),
    );
  const out: PhrasingContent[] = [];
  const markOf = (n: ArticleNode) => n.marks?.find((m) => m.type === wrapper);
  for (let i = 0; i < nodes.length;) {
    const mark = markOf(nodes[i]!);
    const key = JSON.stringify(mark ?? null);
    let end = i + 1;
    while (end < nodes.length && JSON.stringify(markOf(nodes[end]!) ?? null) === key) end++;
    const children = inlineToMdast(nodes.slice(i, end), depth + 1);
    i = end;
    if (!mark) {
      out.push(...children);
      continue;
    }
    const [before, inner, after] = hoistEdges(children);
    out.push(...before);
    if (inner.length) {
      const url = String(mark.attrs?.href ?? "");
      if (wrapper === "link") {
        if (isSafeHref(url)) out.push({ type: "link", url, children: inner as never });
        else out.push(...inner);
      } else {
        const type = ({ bold: "strong", italic: "emphasis", strike: "delete" } as const)[wrapper];
        out.push({ type, children: inner });
      }
    }
    out.push(...after);
  }
  return tidy(out);
}

const phrasing = (nodes: readonly ArticleNode[] | undefined) => hoistEdges(inlineToMdast(nodes ?? []))[1];
const plainText = (node: ArticleNode): string => node.text ?? (node.content ?? []).map(plainText).join("");
const spanOf = (v: unknown) => (typeof v === "number" && v > 1 ? v : 1);

/** Bảng dán từ nơi khác có thể gộp ô; markdown không có ô gộp nên trải ra lưới, chữ nằm ở ô đầu. */
function tableToMdast(node: ArticleNode): Table | null {
  const grid: Array<Array<TableCell | undefined>> = [];
  const align: Table["align"] = [];
  (node.content ?? []).forEach((row, r) => {
    grid[r] ??= [];
    let c = 0;
    for (const cell of row.content ?? []) {
      while (grid[r]![c]) c++;
      const cols = spanOf(cell.attrs?.colspan);
      const rows = Math.min(spanOf(cell.attrs?.rowspan), (node.content ?? []).length - r);
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) (grid[r + y] ??= [])[c + x] = { type: "tableCell", children: [] };
      grid[r]![c]!.children = phrasing(
        (cell.content ?? []).flatMap((p, i) => [...(i ? [{ type: "text", text: " " }] : []), ...(p.content ?? [])]),
      ).map((n) => (n.type === "break" ? { type: "text", value: " " } : n));
      const a = cell.attrs?.align;
      if (r === 0) align[c] = a === "left" || a === "center" || a === "right" ? a : null;
      c += cols;
    }
  });
  const width = Math.max(0, ...grid.map((r) => r.length));
  if (!width || !grid.some((r) => r.some((c) => c?.children.length))) return null;
  return {
    type: "table",
    align: Array.from({ length: width }, (_, c) => align[c] ?? null),
    children: grid.map((r) => ({
      type: "tableRow",
      children: Array.from({ length: width }, (_, c) => r[c] ?? { type: "tableCell", children: [] }),
    })),
  };
}

function blocksToMdast(nodes: readonly ArticleNode[] | undefined): RootContent[] {
  return (nodes ?? []).flatMap((node): RootContent[] => {
    switch (node.type) {
      case "paragraph": {
        const children = phrasing(node.content);
        return children.length ? [{ type: "paragraph", children }] : [];
      }
      case "heading": {
        const children = phrasing(node.content);
        return children.length ? [{ type: "heading", depth: node.attrs?.level === 3 ? 3 : 2, children }] : [];
      }
      case "bulletList":
      case "orderedList": {
        const children = (node.content ?? []).flatMap((item) => {
          const inner = blocksToMdast(item.content);
          return inner.length ? [{ type: "listItem" as const, spread: false, children: inner as never }] : [];
        });
        const ordered = node.type === "orderedList";
        const start = typeof node.attrs?.start === "number" ? node.attrs.start : 1;
        return children.length
          ? [{ type: "list", ordered, start: ordered ? start : null, spread: false, children }]
          : [];
      }
      case "blockquote": {
        const children = blocksToMdast(node.content);
        return children.length ? [{ type: "blockquote", children: children as never }] : [];
      }
      case "codeBlock": {
        const lang = typeof node.attrs?.language === "string" ? node.attrs.language : null;
        const value = plainText(node);
        return value.trim() ? [{ type: "code", lang, value }] : [];
      }
      case "horizontalRule":
        return [{ type: "thematicBreak" }];
      case "image": {
        // Ảnh đang tải lên chưa có địa chỉ thì chưa ghi vào bài
        const url = node.attrs?.src;
        if (typeof url !== "string" || !parseArticleImage(url)) return [];
        const text = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
        const image = {
          type: "image" as const,
          url,
          alt: text(node.attrs?.alt),
          title: text(node.attrs?.caption) || null,
        };
        return [{ type: "paragraph", children: [image] }];
      }
      case "table": {
        const table = tableToMdast(node);
        return table ? [table] : [];
      }
      case "rawMarkdown": {
        // Nút "html" của mdast được ghi ra nguyên văn, không thêm ký tự thoát
        const value = plainText(node).trim();
        return value ? [{ type: "html", value }] : [];
      }
      default:
        return [];
    }
  });
}

export function docToMarkdown(doc: ArticleNode): string {
  const root: Root = { type: "root", children: blocksToMdast(doc.content) };
  return writer.stringify(root).trim();
}

/** Chữ thuần tuý dán vào có vẻ là markdown (vd sao chép từ công cụ AI): dán thành định dạng thay vì ký hiệu. */
export function looksLikeMarkdown(text: string): boolean {
  return (
    /^(?:#{1,6}\s+\S|\s{0,3}(?:[-*+]|\d{1,3}[.)])\s+\S|>\s+\S|\|.+\|\s*$|```)/m.test(text) ||
    /\*\*\S[^*\n]*\*\*|\[[^\]\n]+\]\(\S+\)/.test(text)
  );
}

/** Chữ của bài, không ký hiệu markdown (đếm từ). */
export function markdownToText(markdown: string): string {
  const read = (n: Nodes): string =>
    "value" in n ? n.value : "children" in n ? n.children.map(read).join(n.type === "paragraph" ? "" : " ") : "";
  return read(parser.parse(markdown)).replace(/\s+/g, " ").trim();
}
