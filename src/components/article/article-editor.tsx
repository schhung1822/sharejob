"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Delete02Icon,
  Heading02Icon,
  Heading03Icon,
  Image01Icon,
  ImageUploadIcon,
  LeftToRightListBulletIcon,
  LeftToRightListNumberIcon,
  Link01Icon,
  MinusSignIcon,
  QuoteDownIcon,
  Redo02Icon,
  TableIcon,
  TextBoldIcon,
  TextItalicIcon,
  Undo02Icon,
  Unlink01Icon,
} from "@hugeicons/core-free-icons";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { ARTICLE_PROSE } from "@/components/article/article-prose";
import { articleExtensions } from "@/components/article/editor-extensions";
import { dropPosition, insertImages, pastedImages, uploadIntoEditor } from "@/components/article/editor-images";
import { ImagePicker } from "@/components/article/image-picker";
import { uploadArticleImage } from "@/components/article/upload-image";
import { ResponsiveDialog } from "@/components/dialogs";
import { EditorToolbar, type EditorTool } from "@/components/editor-toolbar";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { docToMarkdown, looksLikeMarkdown, markdownToDoc, normalizeHref, type ArticleNode } from "@/lib/article-doc";
import { HANDBOOK_IMAGE_ACCEPT } from "@/lib/handbook-image";
import { cn } from "@/lib/utils";

const read = (editor: Editor) => docToMarkdown(editor.getJSON() as ArticleNode);

/**
 * Ô soạn bài dài (cẩm nang): gõ thẳng trên bài với đúng kiểu chữ của trang công khai, giá trị vào ra là markdown.
 * Mục lớn = `## ` (vào mục lục), mục nhỏ = `### `. Gõ tắt kiểu markdown ("## ", "- ", "> ") và dán markdown đều được
 * đổi thành định dạng. Ảnh chèn bằng nút "Ảnh", kéo thả hoặc dán; ảnh vào kho ảnh cẩm nang (`HandbookImage`).
 *
 * Giá trị ban đầu chỉ đọc một lần khi mở. Mở bài rồi hoàn tác về như cũ thì `onChange` trả lại đúng chuỗi ban đầu, để
 * không báo "có thay đổi" chỉ vì cách viết markdown khác nhau.
 */
export function ArticleEditor({
  id,
  label,
  value,
  onChange,
  invalid = false,
  describedBy,
  placeholder,
  images = [],
  onUploadingChange,
  barClassName,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (markdown: string) => void;
  invalid?: boolean;
  describedBy?: string;
  placeholder?: string;
  /** Ảnh có sẵn trong public/handbook, hiện trong hộp chèn ảnh */
  images?: string[];
  /** Báo khi còn ảnh đang tải lên (ảnh chưa xong thì chưa nằm trong `value`) */
  onUploadingChange?: (uploading: boolean) => void;
  /** Khoảng dính của thanh công cụ khi cuộn trang */
  barClassName?: string;
  /** Lề và bề ngang của vùng gõ chữ */
  className?: string;
}) {
  const onChangeRef = React.useRef(onChange);
  React.useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  const uploads = React.useRef(0);
  const upload = async (ed: Editor, files: File[], pos?: number) => {
    if (++uploads.current === 1) onUploadingChange?.(true);
    try {
      await uploadIntoEditor(ed, files, pos);
    } finally {
      if (--uploads.current === 0) onUploadingChange?.(false);
    }
  };
  const uploadRef = React.useRef(upload);
  React.useEffect(() => {
    uploadRef.current = upload;
  });
  const [start] = React.useState(() => ({ value, doc: markdownToDoc(value) }));
  const startMarkdown = React.useMemo(() => docToMarkdown(start.doc), [start]);

  const attributes = {
    id,
    role: "textbox",
    lang: "vi",
    "aria-multiline": "true",
    "aria-label": label,
    ...(describedBy ? { "aria-describedby": describedBy } : {}),
    ...(invalid ? { "aria-invalid": "true" } : {}),
    class: cn("article-editor min-h-96 outline-none", ARTICLE_PROSE),
  };
  const attributesKey = JSON.stringify(attributes);

  const editor: Editor | null = useEditor({
    // Chỉ tạo sau khi vào trình duyệt; trong lúc đó hiện khung chờ
    immediatelyRender: false,
    extensions: articleExtensions(placeholder),
    content: start.doc,
    editorProps: {
      attributes,
      // Dòng đang gõ không nằm khuất dưới thanh công cụ dính ở trên hay thanh lưu ở đáy
      scrollThreshold: { top: 130, bottom: 150, left: 0, right: 0 },
      scrollMargin: { top: 140, bottom: 160, left: 0, right: 0 },
      handlePaste: (_view, event) => {
        const data = event.clipboardData;
        const pictures = pastedImages(data);
        if (editorRef.current && pictures.length) {
          void uploadRef.current(editorRef.current, pictures);
          return true;
        }
        const text = data?.getData("text/plain") ?? "";
        // Có HTML (Word, trang web) thì để trình soạn thảo tự đọc định dạng
        if (!editorRef.current || data?.getData("text/html") || !looksLikeMarkdown(text)) return false;
        if (editorRef.current.isActive("codeBlock") || editorRef.current.isActive("rawMarkdown")) return false;
        return editorRef.current.commands.insertContent(markdownToDoc(text).content ?? []);
      },
      handleDrop: (_view, event, _slice, moved) => {
        const files = [...(event.dataTransfer?.files ?? [])];
        if (moved || !files.length || !editorRef.current) return false;
        event.preventDefault();
        void uploadRef.current(editorRef.current, files, dropPosition(editorRef.current, event.clientX, event.clientY));
        return true;
      },
      // Đang chọn ảnh mà gõ chữ: chữ xuống dòng mới sau ảnh, không thay mất ảnh
      handleTextInput: (view, _from, _to, text) => {
        const { selection, schema } = view.state;
        if (!(selection instanceof NodeSelection) || selection.node.type.name !== "image") return false;
        const at = selection.to;
        const tr = view.state.tr.insert(at, schema.nodes.paragraph!.create(null, schema.text(text)));
        view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 1 + text.length)).scrollIntoView());
        return true;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const md = read(ed);
      onChangeRef.current(md === startMarkdown ? start.value : md);
    },
  });
  const editorRef = React.useRef<Editor | null>(null);
  React.useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  React.useEffect(() => {
    if (!editor) return;
    editor.setOptions({
      editorProps: {
        ...editor.options.editorProps,
        attributes: JSON.parse(attributesKey) as Record<string, string>,
      },
    });
  }, [editor, attributesKey]);

  if (!editor)
    return (
      <div aria-busy="true">
        <span className="sr-only">Đang tải ô soạn bài</span>
        <div className="h-11 border-y bg-muted/40" />
        <div className={cn("flex min-h-96 flex-col gap-3", className)}>
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-11/12" />
          <Skeleton className="h-5 w-2/3" />
        </div>
      </div>
    );

  return (
    <>
      <ArticleBar
        editor={editor}
        className={barClassName}
        images={images}
        onFiles={(files) => void upload(editor, files)}
      />
      <EditorContent editor={editor} className={className} />
    </>
  );
}

function ArticleBar({
  editor,
  className,
  images,
  onFiles,
}: {
  editor: Editor;
  className?: string;
  images: string[];
  onFiles: (files: File[]) => void;
}) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      table: e.isActive("table"),
      link: e.isActive("link"),
      image: selectedImage(e),
      href: String(e.getAttributes("link").href ?? ""),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
      canTable: e.can().insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
    }),
  });
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [imageOpen, setImageOpen] = React.useState(false);
  const run = () => editor.chain().focus();

  const tools: EditorTool[] = [
    {
      key: "h2",
      label: "Mục lớn, có trong mục lục",
      text: "Mục lớn",
      icon: Heading02Icon,
      pressed: s.h2,
      run: () => run().toggleHeading({ level: 2 }).run(),
    },
    {
      key: "h3",
      label: "Mục nhỏ",
      text: "Mục nhỏ",
      icon: Heading03Icon,
      pressed: s.h3,
      run: () => run().toggleHeading({ level: 3 }).run(),
    },
    {
      key: "image",
      divider: true,
      label: "Chèn ảnh",
      text: "Ảnh",
      icon: Image01Icon,
      run: () => setImageOpen(true),
    },
    {
      key: "bold",
      label: "In đậm",
      shortcut: "Ctrl+B",
      icon: TextBoldIcon,
      pressed: s.bold,
      run: () => run().toggleBold().run(),
    },
    {
      key: "italic",
      label: "In nghiêng",
      shortcut: "Ctrl+I",
      icon: TextItalicIcon,
      pressed: s.italic,
      run: () => run().toggleItalic().run(),
    },
    {
      key: "link",
      label: s.link ? "Sửa liên kết" : "Chèn liên kết",
      icon: Link01Icon,
      pressed: s.link || linkOpen,
      run: () => setLinkOpen((o) => !o),
    },
    {
      key: "bullet",
      divider: true,
      label: "Danh sách gạch đầu dòng",
      icon: LeftToRightListBulletIcon,
      pressed: s.bullet,
      run: () => run().toggleBulletList().run(),
    },
    {
      key: "ordered",
      label: "Danh sách đánh số",
      icon: LeftToRightListNumberIcon,
      pressed: s.ordered,
      run: () => run().toggleOrderedList().run(),
    },
    {
      key: "quote",
      label: "Trích dẫn",
      icon: QuoteDownIcon,
      pressed: s.quote,
      run: () => run().toggleBlockquote().run(),
    },
    {
      key: "table",
      label: "Chèn bảng",
      icon: TableIcon,
      disabled: s.table || !s.canTable,
      run: () => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    },
    {
      key: "hr",
      label: "Đường kẻ ngang",
      icon: MinusSignIcon,
      disabled: s.table,
      run: () => run().setHorizontalRule().run(),
    },
    {
      key: "undo",
      divider: true,
      label: "Hoàn tác",
      shortcut: "Ctrl+Z",
      icon: Undo02Icon,
      disabled: !s.canUndo,
      run: () => run().undo().run(),
    },
    {
      key: "redo",
      label: "Làm lại",
      shortcut: "Ctrl+Y",
      icon: Redo02Icon,
      disabled: !s.canRedo,
      run: () => run().redo().run(),
    },
  ];

  return (
    <div className={cn("border-y bg-card", className)}>
      <EditorToolbar
        tools={tools}
        label="Định dạng nội dung bài"
        className="border-b-0 bg-muted/40 max-sm:flex-nowrap max-sm:overflow-x-auto sm:px-3 sm:py-1.5"
      />
      {linkOpen ? <LinkBar key={s.href} editor={editor} href={s.href} onClose={() => setLinkOpen(false)} /> : null}
      {s.table && !linkOpen ? <TableBar editor={editor} /> : null}
      {s.image ? <ImageBar key={s.image.pos} editor={editor} image={s.image} /> : null}
      <ResponsiveDialog
        open={imageOpen}
        onOpenChange={setImageOpen}
        title="Chèn ảnh"
        description="Ảnh vào bài ở chỗ con trỏ. Bạn cũng có thể kéo ảnh thả thẳng vào bài, hoặc dán bằng Ctrl + V."
        className="sm:max-w-2xl"
        scrollBody
        // Hộp đóng hẳn mới trả con trỏ về bài, ở dòng ngay sau ảnh
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          editor.view.focus();
        }}
      >
        <div className="p-1 pb-4">
          <ImagePicker
            images={images}
            multiple
            onFiles={(files) => {
              setImageOpen(false);
              onFiles(files);
            }}
            onPick={(src) => {
              setImageOpen(false);
              insertImages(editor, [{ src }]);
            }}
          />
        </div>
      </ResponsiveDialog>
    </div>
  );
}

const BAR = "flex flex-wrap items-center gap-2 border-t bg-muted/40 px-3 py-2";

/** Dòng nhập địa chỉ liên kết, mở ngay dưới thanh công cụ. Vùng chữ đang chọn vẫn được tô để biết sẽ gắn vào đâu. */
function LinkBar({ editor, href, onClose }: { editor: Editor; href: string; onClose: () => void }) {
  const [url, setUrl] = React.useState(href);
  const [error, setError] = React.useState(false);

  function apply() {
    const target = normalizeHref(url);
    if (!target) return setError(true);
    const chain = editor.chain().focus();
    if (editor.state.selection.empty && !href)
      chain.insertContent({ type: "text", text: url.trim(), marks: [{ type: "link", attrs: { href: target } }] }).run();
    else chain.extendMarkRange("link").setLink({ href: target }).run();
    onClose();
  }

  return (
    <div role="group" aria-label="Liên kết" className={BAR}>
      <Input
        autoFocus
        aria-label="Địa chỉ liên kết"
        aria-invalid={error || undefined}
        aria-describedby={error ? "article-link-error" : undefined}
        placeholder="https://... hoặc /viec-lam"
        className="h-9 min-w-48 flex-1 bg-background"
        value={url}
        onChange={(e) => {
          setUrl(e.target.value);
          setError(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            apply();
          } else if (e.key === "Escape") {
            onClose();
            editor.commands.focus();
          }
        }}
      />
      <Button type="button" size="sm" className="h-9 px-4" onClick={apply}>
        {href ? "Đổi liên kết" : "Gắn liên kết"}
      </Button>
      {href ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9"
          onClick={() => {
            editor.chain().focus().extendMarkRange("link").unsetLink().run();
            onClose();
          }}
        >
          <Icon icon={Unlink01Icon} /> Gỡ
        </Button>
      ) : null}
      {error ? (
        <p id="article-link-error" role="alert" className="w-full text-xs text-destructive">
          Địa chỉ chưa đúng. Dùng https://..., đường dẫn trong trang như /viec-lam, hoặc một email.
        </p>
      ) : null}
    </div>
  );
}

type SelectedImage = { pos: number; alt: string; caption: string; uploading: boolean };

function selectedImage(editor: Editor): SelectedImage | null {
  const { selection } = editor.state;
  if (!(selection instanceof NodeSelection) || selection.node.type.name !== "image") return null;
  const { alt, caption, src } = selection.node.attrs;
  return { pos: selection.from, alt: String(alt ?? ""), caption: String(caption ?? ""), uploading: !src };
}

/** Thanh của ảnh đang chọn: chú thích, mô tả, thay ảnh, xoá. */
function ImageBar({ editor, image }: { editor: Editor; image: SelectedImage }) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  // Đổi thuộc tính tại chỗ để ảnh vẫn đang được chọn (updateAttributes thay cả nút nên mất chọn)
  const set = (name: "alt" | "caption" | "src", value: string) => {
    if (editor.state.doc.nodeAt(image.pos)?.type.name === "image")
      editor.view.dispatch(editor.state.tr.setNodeAttribute(image.pos, name, value));
  };
  async function replace(file: File) {
    setBusy(true);
    const node = editor.state.doc.nodeAt(image.pos);
    const r = await uploadArticleImage(file);
    setBusy(false);
    if (r.error) return void toast.error(r.error);
    // Trong lúc tải, bài có thể đã đổi: chỉ thay khi ảnh cũ vẫn ở đúng chỗ
    if (r.src && node && !editor.isDestroyed && editor.state.doc.nodeAt(image.pos)?.attrs.src === node.attrs.src)
      set("src", r.src);
  }
  const fields = [
    ["caption", "Chú thích", "Hiện dưới ảnh"],
    ["alt", "Mô tả ảnh", "Cho người khiếm thị nghe"],
  ] as const;
  return (
    <div role="group" aria-label="Ảnh đang chọn" className={BAR}>
      {fields.map(([name, label, placeholder]) => (
        <label
          key={name}
          className="flex h-9 min-w-60 flex-1 items-center gap-2 rounded-xl border border-input bg-background pl-3 text-sm focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
        >
          <span className="shrink-0 text-muted-foreground">{label}</span>
          <input
            placeholder={placeholder}
            maxLength={300}
            className="h-full min-w-0 flex-1 rounded-r-xl bg-transparent pr-3 outline-none placeholder:text-muted-foreground/70"
            value={image[name]}
            onChange={(e) => set(name, e.target.value)}
            onKeyDown={(e) => {
              if ((e.key !== "Enter" && e.key !== "Escape") || e.nativeEvent.isComposing) return;
              e.preventDefault();
              editor.view.focus();
            }}
          />
        </label>
      ))}
      <input
        ref={inputRef}
        type="file"
        accept={HANDBOOK_IMAGE_ACCEPT}
        tabIndex={-1}
        aria-hidden
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void replace(file);
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9"
        disabled={busy || image.uploading}
        onClick={() => inputRef.current?.click()}
      >
        <Icon icon={ImageUploadIcon} /> {busy ? "Đang tải..." : "Thay ảnh"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-9 text-destructive hover:text-destructive"
        onClick={() => editor.chain().focus().deleteSelection().run()}
      >
        <Icon icon={Delete02Icon} /> Xoá ảnh
      </Button>
    </div>
  );
}

function TableBar({ editor }: { editor: Editor }) {
  const run = () => editor.chain().focus();
  const actions: Array<[string, () => void]> = [
    ["Thêm hàng", () => run().addRowAfter().run()],
    ["Thêm cột", () => run().addColumnAfter().run()],
    ["Xoá hàng", () => run().deleteRow().run()],
    ["Xoá cột", () => run().deleteColumn().run()],
  ];
  return (
    <div role="group" aria-label="Bảng" className={cn(BAR, "gap-1.5")}>
      {actions.map(([label, onClick]) => (
        <Button
          key={label}
          type="button"
          variant="outline"
          size="sm"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClick}
        >
          {label}
        </Button>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="text-destructive hover:text-destructive"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => run().deleteTable().run()}
      >
        <Icon icon={Delete02Icon} /> Xoá bảng
      </Button>
    </div>
  );
}
