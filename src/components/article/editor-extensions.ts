import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Placeholder, Selection } from "@tiptap/extensions";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Node, mergeAttributes, type AnyExtension } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { isSafeHref } from "@/lib/article-doc";
import { articleImageMaxWidth, parseArticleImage } from "@/lib/handbook-image";

/**
 * Cấu trúc tài liệu của trình soạn bài dài: đúng những thứ `lib/article-doc.ts` ghi được ra markdown, không hơn. Dán nội
 * dung từ Word hay trang web thì phần ngoài cấu trúc này tự thành chữ thường.
 */

/** Khối markdown chưa có công cụ soạn (ảnh từ trang khác, chú thích cuối trang...): hiện nguyên văn, sửa được, ghi lại y như cũ. */
const RawMarkdown = Node.create({
  name: "rawMarkdown",
  group: "block",
  content: "text*",
  marks: "",
  code: true,
  defining: true,
  parseHTML: () => [{ tag: "pre[data-raw-markdown]", preserveWhitespace: "full" }],
  renderHTML: ({ HTMLAttributes }) => ["pre", mergeAttributes(HTMLAttributes, { "data-raw-markdown": "" }), 0],
});

const attr = (name: string) => ({
  default: "",
  parseHTML: (el: HTMLElement) => (el.querySelector("img") ?? el).getAttribute(name) ?? "",
});

/** Địa chỉ ảnh trong nội dung dán vào; sao chép từ chính trang này thì bỏ phần tên miền. null = ảnh từ nơi khác. */
function pastedSrc(el: HTMLElement): string | null {
  const raw = (el.querySelector("img") ?? el).getAttribute("src") ?? "";
  const src = raw.startsWith(`${window.location.origin}/`) ? raw.slice(window.location.origin.length) : raw;
  return parseArticleImage(src) ? src : null;
}

/** Ảnh trong ô soạn. Cập nhật tại chỗ: gõ chú thích hay tải lên xong không làm ảnh bị dựng lại và nháy. */
function imageView({ node }: { node: ProseMirrorNode }) {
  const dom = document.createElement("figure");
  const img = dom.appendChild(document.createElement("img"));
  const figcaption = dom.appendChild(document.createElement("figcaption"));
  img.draggable = false;
  const show = (attrs: Record<string, string | null>) => {
    const { src, alt, caption, preview } = attrs;
    const ref = parseArticleImage(src);
    const maxWidth = ref ? articleImageMaxWidth(ref) : null;
    const url = src ?? preview ?? "";
    if (img.getAttribute("src") !== url) img.src = url;
    img.alt = alt ?? "";
    for (const side of ["width", "height"] as const)
      if (ref?.[side]) img.setAttribute(side, String(ref[side]));
      else img.removeAttribute(side);
    img.style.maxWidth = maxWidth ? `min(100%, ${maxWidth}px)` : "";
    dom.toggleAttribute("data-uploading", !src);
    figcaption.textContent = caption ?? "";
    // Lời nhắc hiện bằng CSS để không lẫn vào nội dung
    if (caption) figcaption.removeAttribute("data-hint");
    else figcaption.setAttribute("data-hint", src ? "Bấm vào ảnh để thêm chú thích" : "Đang tải ảnh lên...");
  };
  show(node.attrs);
  return {
    dom,
    ignoreMutation: () => true,
    update: (next: ProseMirrorNode) => {
      if (next.type.name !== "image") return false;
      show(next.attrs);
      return true;
    },
  };
}

/**
 * Ảnh đứng riêng một khối, có mô tả (alt) và chú thích. Trong lúc tải lên: `src` rỗng, `uploadId` để tìm lại đúng ảnh,
 * `preview` là ảnh trên máy người soạn.
 */
const ArticleImage = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({
    src: { default: null, parseHTML: pastedSrc },
    alt: attr("alt"),
    caption: {
      default: "",
      parseHTML: (el: HTMLElement) =>
        el.querySelector("figcaption")?.textContent?.trim() || el.getAttribute("title") || "",
    },
    uploadId: { default: null, parseHTML: () => null },
    preview: { default: null, parseHTML: () => null },
  }),
  parseHTML: () =>
    ["figure", "img"].map((tag) => ({ tag, getAttrs: (el: HTMLElement) => (pastedSrc(el) ? null : false) })),
  // Dùng khi sao chép ra ngoài; trong ô soạn hiện bằng `imageView`
  renderHTML: ({ node }) => {
    const { src, alt, caption } = node.attrs as Record<string, string | null>;
    return ["figure", ["img", { src: src ?? "", alt: alt ?? "" }], ["figcaption", caption ?? ""]];
  },
  addNodeView: () => imageView,
});

const NESTED = "(paragraph | bulletList | orderedList)";

/** Chỉnh lại vài phần của StarterKit cho khớp markdown của bài viết. */
function adapt(ext: AnyExtension): AnyExtension {
  switch (ext.name) {
    case "heading":
      return ext.extend({
        // Không xuống dòng trong tiêu đề. Dán từ nơi khác: cấp 1 thành mục lớn, cấp 4 trở đi thành mục nhỏ
        content: "text*",
        parseHTML: () => [
          { tag: "h1", attrs: { level: 2 } },
          { tag: "h2", attrs: { level: 2 } },
          ...["h3", "h4", "h5", "h6"].map((tag) => ({ tag, attrs: { level: 3 } })),
        ],
      });
    case "blockquote":
      return ext.extend({ content: `${NESTED}+` });
    case "listItem":
      return ext.extend({ content: `paragraph ${NESTED}*` });
    case "code":
      return ext.extend({ excludes: "" });
    case "link":
      return ext.extend({
        // Không đặt `href` trong ô soạn: bấm vào chữ chỉ để đặt con trỏ, không rời trang và không kích hoạt hộp hỏi
        // "chưa lưu" (các bộ bắt liên kết của web chỉ xét thẻ a có href)
        addAttributes: () => ({
          href: {
            default: null,
            parseHTML: (el: HTMLElement) => el.getAttribute("data-href") ?? el.getAttribute("href"),
            renderHTML: (a: Record<string, unknown>) => ({ "data-href": a.href, title: a.href }),
          },
        }),
        parseHTML: () =>
          ["a[data-href]", "a[href]"].map((tag) => ({
            tag,
            getAttrs: (el: HTMLElement) =>
              isSafeHref(el.getAttribute("data-href") ?? el.getAttribute("href") ?? "") ? null : false,
          })),
        renderHTML: ({ HTMLAttributes }: { HTMLAttributes: Record<string, unknown> }) => ["a", HTMLAttributes, 0],
      });
    default:
      return ext;
  }
}

const Kit = StarterKit.extend({
  addExtensions() {
    return ((this.parent?.() ?? []) as AnyExtension[]).map(adapt);
  },
});

export function articleExtensions(placeholder = ""): AnyExtension[] {
  return [
    Kit.configure({
      underline: false,
      heading: { levels: [2, 3] },
      link: { openOnClick: false, autolink: true, defaultProtocol: "https", isAllowedUri: (url) => isSafeHref(url) },
    }),
    RawMarkdown,
    ArticleImage,
    Table.configure({ resizable: false, renderWrapper: true }),
    TableRow,
    // Ô bảng của markdown chỉ chứa một dòng chữ
    TableHeader.extend({ content: "paragraph" }),
    TableCell.extend({ content: "paragraph" }),
    Selection,
    Placeholder.configure({ placeholder }),
  ];
}
