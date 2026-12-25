"use client";

import * as React from "react";
import {
  Heading03Icon,
  LeftToRightListBulletIcon,
  LeftToRightListNumberIcon,
  Redo02Icon,
  TextBoldIcon,
  TextItalicIcon,
  Undo02Icon,
} from "@hugeicons/core-free-icons";
import { ListItem } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { EditorToolbar, type EditorTool } from "@/components/editor-toolbar";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/format";
import { docToRichText, richTextToDoc } from "@/lib/rich-text";
import { cn } from "@/lib/utils";

/**
 * Ô soạn văn bản có định dạng cơ bản: đậm, nghiêng, tiêu đề nhỏ, danh sách gạch đầu dòng / đánh số, hoàn tác.
 * Giá trị là markdown rút gọn (xem `@/lib/rich-text`), nên cột trong DB vẫn là chuỗi văn bản.
 *
 * Chỉ nhận đúng những thứ nêu trên: không liên kết, ảnh, bảng, danh sách lồng nhau. Dán nội dung từ Word hay trang web
 * thì thứ ngoài danh sách đó biến thành chữ thường (do cấu trúc tài liệu của trình soạn thảo, không do bộ lọc), nên không
 * thể chèn đường dẫn lừa đảo hay HTML vào tin.
 *
 * Giá trị ban đầu chỉ đọc một lần khi mở; sau đó trình soạn thảo là nguồn, `onChange` báo chuỗi mới sau mỗi lần sửa.
 */
export function RichTextEditor({
  id,
  label,
  hint,
  error,
  value,
  onChange,
  maxLength,
  placeholder,
  minHeightClass = "min-h-36",
  className,
}: {
  id: string;
  label: string;
  hint?: React.ReactNode;
  error?: string;
  value: string;
  onChange: (markdown: string) => void;
  maxLength?: number;
  placeholder?: string;
  /** Chiều cao tối thiểu của vùng gõ chữ */
  minHeightClass?: string;
  className?: string;
}) {
  const labelId = `${id}-label`;
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null, maxLength ? `${id}-count` : null]
    .filter(Boolean)
    .join(" ");
  const [length, setLength] = React.useState(value.length);
  const over = maxLength !== undefined && length > maxLength;
  const onChangeRef = React.useRef(onChange);
  React.useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Thuộc tính của vùng gõ chữ (một nơi duy nhất, dùng lúc tạo và khi lỗi / gợi ý đổi)
  const attributes = {
    id,
    role: "textbox",
    "aria-multiline": "true",
    "aria-labelledby": labelId,
    ...(describedBy ? { "aria-describedby": describedBy } : {}),
    ...(error || over ? { "aria-invalid": "true" } : {}),
    // Vùng gõ chữ phải rộng bằng khung để bấm đâu trong khung cũng gõ được
    class: cn("rte outline-none", minHeightClass),
  };
  const attributesKey = JSON.stringify(attributes);

  const editor = useEditor({
    // Next dựng trang ở máy chủ trước: trình soạn thảo chỉ tạo sau khi vào trình duyệt, trong lúc đó hiện khung chờ
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        // Chỉ giữ đúng những thứ lưu được ở dạng markdown rút gọn
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        link: false,
        hardBreak: false,
        dropcursor: false,
        gapcursor: false,
        trailingNode: false,
        listItem: false,
        heading: { levels: [3] },
      }),
      // Mỗi ý chỉ một đoạn, không lồng danh sách. Chỉ giữ phím Enter (tách ý): Tab và Shift+Tab của danh sách gốc thụt
      // lề hoặc gỡ ý khỏi danh sách, còn ở đây hai phím đó phải để trình duyệt chuyển ô như thường (không giữ người
      // dùng bàn phím lại trong ô, không đổi nội dung).
      ListItem.extend({
        content: "paragraph",
        addKeyboardShortcuts() {
          return { Enter: () => this.editor.commands.splitListItem(this.name) };
        },
      }),
      Placeholder.configure({ placeholder: placeholder ?? "" }),
    ],
    content: richTextToDoc(value),
    editorProps: { attributes },
    onUpdate: ({ editor: ed }) => {
      const md = docToRichText(ed.getJSON() as Parameters<typeof docToRichText>[0]);
      setLength(md.length);
      onChangeRef.current(md);
    },
  });

  // Báo lỗi / gợi ý đổi theo thời gian: cập nhật thuộc tính của vùng gõ chữ (không tạo lại trình soạn thảo)
  React.useEffect(() => {
    if (!editor) return;
    editor.setOptions({ editorProps: { attributes: JSON.parse(attributesKey) as Record<string, string> } });
  }, [editor, attributesKey]);

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="flex items-end justify-between gap-3">
        <Label id={labelId} htmlFor={id} onClick={() => editor?.commands.focus()}>
          {label}
        </Label>
        {maxLength ? (
          <span
            id={`${id}-count`}
            className={cn("text-xs tabular-nums", over ? "font-medium text-destructive" : "text-muted-foreground")}
          >
            {formatNumber(length)}/{formatNumber(maxLength)} ký tự
            {over ? ` (vượt ${formatNumber(length - maxLength!)})` : ""}
          </span>
        ) : null}
        {/* Luôn có trong trang để trình đọc màn hình báo khi vừa vượt giới hạn */}
        <span role="status" className="sr-only">
          {over ? `${label} vượt giới hạn ${formatNumber(maxLength)} ký tự.` : ""}
        </span>
      </div>
      <div
        className={cn(
          "overflow-hidden rounded-xl border border-input bg-input/30 transition-colors focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
          (error || over) && "border-destructive ring-[3px] ring-destructive/20 focus-within:border-destructive",
        )}
      >
        {editor ? (
          <>
            <Toolbar editor={editor} label={label} />
            <EditorContent
              editor={editor}
              className={cn(
                "px-3.5 py-3 text-[15px] leading-relaxed",
                // Tailwind xoá kiểu mặc định của danh sách và tiêu đề: đặt lại cho vùng soạn thảo
                "[&_.rte_p]:my-0 [&_.rte_p+p]:mt-2.5 [&_.rte_p+ul]:mt-2.5 [&_.rte_p+ol]:mt-2.5 [&_.rte_p+h3]:mt-3",
                "[&_.rte_h3]:mt-3 [&_.rte_h3]:text-base [&_.rte_h3]:font-semibold [&_.rte_h3:first-child]:mt-0",
                "[&_.rte_ul]:my-0 [&_.rte_ul]:list-disc [&_.rte_ul]:pl-5 [&_.rte_ol]:my-0 [&_.rte_ol]:list-decimal [&_.rte_ol]:pl-5",
                "[&_.rte_ul+*]:mt-2.5 [&_.rte_ol+*]:mt-2.5 [&_.rte_li]:my-1 [&_.rte_li_p]:m-0",
                "[&_.rte_strong]:font-semibold",
                "[&_.rte_.is-editor-empty:first-child::before]:pointer-events-none [&_.rte_.is-editor-empty:first-child::before]:float-left [&_.rte_.is-editor-empty:first-child::before]:h-0 [&_.rte_.is-editor-empty:first-child::before]:text-muted-foreground [&_.rte_.is-editor-empty:first-child::before]:content-[attr(data-placeholder)]",
              )}
            />
          </>
        ) : (
          // Khung chờ cao bằng ô thật (thanh công cụ + vùng gõ chữ) để trang không nhảy khi trình soạn thảo tải xong
          <div aria-busy="true">
            <span className="sr-only">Đang tải ô soạn văn bản</span>
            <div className="h-10.25 border-b border-input bg-muted/40" />
            <div className="px-3.5 py-3">
              <div className={cn("flex flex-col gap-2", minHeightClass)}>
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          </div>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function Toolbar({ editor, label }: { editor: Editor; label: string }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      heading: e.isActive("heading", { level: 3 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const tools: EditorTool[] = [
    {
      key: "bold",
      label: "In đậm",
      shortcut: "Ctrl+B",
      icon: TextBoldIcon,
      pressed: s.bold,
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      key: "italic",
      label: "In nghiêng",
      shortcut: "Ctrl+I",
      icon: TextItalicIcon,
      pressed: s.italic,
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      key: "heading",
      label: "Tiêu đề nhỏ",
      icon: Heading03Icon,
      pressed: s.heading,
      run: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      key: "bullet",
      label: "Danh sách gạch đầu dòng",
      icon: LeftToRightListBulletIcon,
      pressed: s.bullet,
      run: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      key: "ordered",
      label: "Danh sách đánh số",
      icon: LeftToRightListNumberIcon,
      pressed: s.ordered,
      run: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      key: "undo",
      divider: true,
      label: "Hoàn tác",
      shortcut: "Ctrl+Z",
      icon: Undo02Icon,
      disabled: !s.canUndo,
      run: () => editor.chain().focus().undo().run(),
    },
    {
      key: "redo",
      label: "Làm lại",
      shortcut: "Ctrl+Y",
      icon: Redo02Icon,
      disabled: !s.canRedo,
      run: () => editor.chain().focus().redo().run(),
    },
  ];

  return <EditorToolbar tools={tools} label={`Định dạng: ${label}`} />;
}
