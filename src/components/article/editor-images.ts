import type { Editor } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { toast } from "sonner";
import { IMAGE_FORMAT_MESSAGE, isUsableImage, uploadArticleImage } from "@/components/article/upload-image";

/** Đưa ảnh vào ô soạn: ảnh luôn là một khối riêng ở cấp ngoài cùng, không nằm trong danh sách, bảng hay trích dẫn. */

type ImageAttrs = { src?: string | null; uploadId?: string; preview?: string; alt?: string; caption?: string };

/** Chỗ chèn khi thả ảnh: trước hoặc sau khối đang trỏ tới, tuỳ con trỏ ở nửa trên hay nửa dưới. */
export function dropPosition(editor: Editor, x: number, y: number): number {
  const { view, state } = editor;
  const at = view.posAtCoords({ left: x, top: y });
  if (!at) return state.doc.content.size;
  const $pos = state.doc.resolve(at.inside >= 0 ? at.inside : at.pos);
  const before = $pos.depth ? $pos.before(1) : $pos.pos;
  const node = state.doc.nodeAt(before);
  if (!node) return state.doc.content.size;
  const box = (view.nodeDOM(before) as HTMLElement | null)?.getBoundingClientRect?.();
  return box && y < box.top + box.height / 2 ? before : before + node.nodeSize;
}

/** Chèn các ảnh rồi đặt con trỏ ở dòng chữ ngay sau ảnh cuối, để gõ tiếp không đè lên ảnh. */
export function insertImages(editor: Editor, images: ImageAttrs[], pos?: number) {
  const { state } = editor;
  const type = state.schema.nodes.image;
  if (!type || !images.length) return;
  const nodes = images.map((attrs) => type.create(attrs));
  const { $from, $to } = state.selection;
  let from = pos;
  let to = pos;
  if (from === undefined || to === undefined) {
    from = to = $to.depth ? $to.after(1) : state.selection.to;
    // Đang ở một dòng trống thì ảnh thay luôn dòng đó
    if ($from.depth === 1 && $from.parent.type.name === "paragraph" && !$from.parent.content.size)
      from = $from.before(1);
  }
  const tr = state.tr.replaceWith(from, to, nodes);
  const end = from + nodes.reduce((sum, n) => sum + n.nodeSize, 0);
  if (!tr.doc.nodeAt(end)?.isTextblock) tr.insert(end, state.schema.nodes.paragraph!.create());
  tr.setSelection(TextSelection.create(tr.doc, end + 1));
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
}

/** Vị trí của ảnh đang chờ tải lên; null = người soạn đã xoá ảnh này. */
function findUpload(editor: Editor, uploadId: string): number | null {
  let found: number | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (node.attrs.uploadId === uploadId) found = pos;
    return found === null && node.type.name !== "image";
  });
  return found;
}

async function preload(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode().catch(() => {});
}

let counter = 0;

/** Hiện ngay ảnh trên máy, tải lên lần lượt rồi thay bằng ảnh thật. Ảnh lỗi thì gỡ ra và báo. */
export async function uploadIntoEditor(editor: Editor, files: File[], pos?: number) {
  const usable = files.filter(isUsableImage);
  if (usable.length < files.length) toast.error(IMAGE_FORMAT_MESSAGE);
  const jobs = usable.map((file) => ({ file, uploadId: `u${++counter}`, preview: URL.createObjectURL(file) }));
  insertImages(
    editor,
    jobs.map(({ uploadId, preview }) => ({ uploadId, preview })),
    pos,
  );
  for (const { file, uploadId, preview } of jobs) {
    const r = await uploadArticleImage(file);
    if (r.error) toast.error(r.error);
    // Nạp ảnh thật trước khi thay để không nháy khung trống
    if (r.src) await preload(r.src);
    if (!editor.isDestroyed) {
      const at = findUpload(editor, uploadId);
      if (at !== null) {
        const tr = editor.state.tr;
        if (r.src)
          tr.setNodeAttribute(at, "src", r.src)
            .setNodeAttribute(at, "uploadId", null)
            .setNodeAttribute(at, "preview", null);
        else tr.delete(at, at + 1);
        // Không phải thao tác của người soạn nên không tính vào hoàn tác
        editor.view.dispatch(tr.setMeta("addToHistory", false));
      }
    }
    URL.revokeObjectURL(preview);
  }
}

/** Tệp ảnh trong nội dung dán hoặc thả. Dán từ Word có kèm chữ thì lấy chữ, không lấy ảnh chụp của đoạn chữ đó. */
export function pastedImages(data: DataTransfer | null): File[] {
  const files = [...(data?.files ?? [])].filter((f) => f.type.startsWith("image/"));
  if (!files.length) return [];
  const html = data?.getData("text/html") ?? "";
  return html && new DOMParser().parseFromString(html, "text/html").body.textContent?.trim() ? [] : files;
}
