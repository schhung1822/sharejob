"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Cancel01Icon,
  ImageUpload01Icon,
  SecurityCheckIcon,
  SparklesIcon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Icon } from "@/components/icon";
import { createCvAction, ocrJdAction } from "@/server/cv/actions";
import { firePixels } from "@/components/tracking/track";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const MAX_FILE = 5 * 1024 * 1024;
const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_IMAGES = 6;
/** Server action nhận tối đa 8MB mỗi lần gửi (next.config) - cả lô ảnh phải nằm trong giới hạn này. */
const MAX_IMAGES_TOTAL = 7.5 * 1024 * 1024;
/** Ô JD còn ít nhất một nửa số dòng đã điền sẵn từ tin (được sửa, thêm, bớt một phần). */
function stillSameJd(initial: string, current: string): boolean {
  const lines = initial
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.length > 0 && lines.filter((l) => current.includes(l)).length * 2 >= lines.length;
}
const isImage = (f: File) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i.test(f.name);

/**
 * Ô gửi JD - dán văn bản, tải file (.txt/.pdf/.docx ≤ 5MB) hoặc ẢNH (chọn, dán Ctrl+V, kéo-thả).
 * Ảnh được đọc chữ (OCR) trên máy chủ rồi điền vào ô để ứng viên kiểm tra/sửa trước khi phân tích.
 */
export function JdForm({
  compact = false,
  maxChars = 15000,
  initialText = "",
  jobSlug,
  templateId,
}: {
  compact?: boolean;
  maxChars?: number;
  /** JD điền sẵn, vd khi bấm "Tạo CV theo việc này" ở trang việc làm; người dùng sửa được trước khi gửi */
  initialText?: string;
  /** Tin đã điền sẵn: gửi kèm để CV nhớ tin đó và hiện nút ứng tuyển */
  jobSlug?: string;
  /** Mẫu đã chọn ở thư viện mẫu CV: gửi kèm để bước chọn mẫu mở sẵn đúng mẫu đó (máy chủ kiểm tra lại) */
  templateId?: string;
}) {
  const router = useRouter();
  const [text, setText] = React.useState(initialText);
  const [file, setFile] = React.useState<File | null>(null);
  const [pending, setPending] = React.useState(false);
  const [ocring, setOcring] = React.useState(0);
  const [fromImages, setFromImages] = React.useState(0);
  const [drag, setDrag] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  async function readImages(list: File[]) {
    const imgs = list.filter(isImage).slice(0, MAX_IMAGES);
    if (!imgs.length) return;
    if (list.filter(isImage).length > MAX_IMAGES) toast.info(`Chỉ đọc ${MAX_IMAGES} ảnh đầu tiên.`);
    if (imgs.some((f) => f.size > MAX_IMAGE)) {
      toast.error("Mỗi ảnh tối đa 8MB.");
      return;
    }
    if (imgs.reduce((s, f) => s + f.size, 0) > MAX_IMAGES_TOTAL) {
      toast.error("Tổng dung lượng ảnh mỗi lần tối đa khoảng 7MB. Bạn chọn ít ảnh hơn hoặc nén ảnh nhé.");
      return;
    }
    setOcring(imgs.length);
    const fd = new FormData();
    for (const f of imgs) fd.append("images", f);
    try {
      const r = await ocrJdAction(fd);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setFile(null);
      setText((prev) => (prev.trim() ? `${prev.trim()}\n\n${r.data.text}` : r.data.text).slice(0, maxChars + 1000));
      setFromImages((n) => n + imgs.length);
      toast.success(
        r.data.confidence < 70
          ? "Đã đọc chữ từ ảnh, nhưng ảnh hơi mờ. Bạn kiểm tra kỹ nội dung nhé."
          : "Đã đọc chữ từ ảnh. Bạn kiểm tra lại nội dung trước khi phân tích nhé.",
      );
    } catch {
      toast.error("Không kết nối được máy chủ. Bạn thử lại nhé.");
    } finally {
      setOcring(0);
    }
  }

  function takeFiles(list: File[]) {
    if (!list.length) return;
    if (list.some(isImage)) {
      void readImages(list);
      return;
    }
    const f = list[0]!;
    if (f.size > MAX_FILE) {
      toast.error("File JD tối đa 5MB.");
      return;
    }
    setFile(f);
  }
  const ready = Boolean(file) || text.trim().length >= 80;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || pending) return;
    setPending(true);
    const fd = new FormData();
    fd.set("jd", text);
    if (file) fd.set("file", file);
    else if (fromImages) fd.set("origin", "image");
    // Đã thay bằng mô tả khác (gõ lại, dán tin khác, ảnh) thì CV không còn gắn với tin này
    if (jobSlug && !file && !fromImages && stillSameJd(initialText, text)) fd.set("viec", jobSlug);
    if (templateId) fd.set("mau", templateId);
    const r = await createCvAction(fd);
    if (r.ok) {
      firePixels("jd_submitted", r.data.eventId);
      router.push(`/app/tao-cv/${r.data.id}`);
    } else {
      toast.error(r.error);
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className={cn(
        "flex flex-col gap-3 rounded-2xl transition-shadow",
        drag && "ring-2 ring-primary/40 ring-offset-4",
      )}
      onDragOver={(e) => {
        if (pending || ocring) return;
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        setDrag(false);
        if (pending || ocring || !e.dataTransfer.files.length) return;
        e.preventDefault();
        takeFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor="jd-text">Mô tả công việc (JD)</Label>
        <span
          className={cn(
            "font-mono text-xs text-muted-foreground tabular",
            text.length > maxChars && "text-destructive",
          )}
        >
          {formatNumber(text.length)}/{formatNumber(maxChars)}
        </span>
      </div>
      <Textarea
        id="jd-text"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (!e.target.value.trim()) setFromImages(0);
        }}
        onPaste={(e) => {
          const imgs = Array.from(e.clipboardData.files).filter(isImage);
          if (imgs.length) {
            e.preventDefault();
            void readImages(imgs);
          }
        }}
        disabled={Boolean(file) || pending || ocring > 0}
        placeholder="Dán nội dung tin tuyển dụng (vị trí, mô tả, yêu cầu, quyền lợi...) - hoặc dán/kéo thả ảnh chụp JD vào đây"
        className={cn("resize-y", compact ? "min-h-32" : "min-h-56")}
        maxLength={maxChars + 1000}
      />
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept=".txt,.pdf,.docx,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp"
          multiple
          className="sr-only"
          id="jd-file"
          onChange={(e) => {
            takeFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        {file ? (
          <span className="inline-flex max-w-full items-center gap-2 rounded-full border bg-muted px-3 py-1.5 text-sm">
            <span className="truncate">{file.name}</span>
            <button
              type="button"
              aria-label="Bỏ file"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => {
                setFile(null);
                if (inputRef.current) inputRef.current.value = "";
              }}
            >
              <Icon icon={Cancel01Icon} />
            </button>
          </span>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() => inputRef.current?.click()}
            disabled={pending || ocring > 0}
          >
            <Icon icon={ocring ? ImageUpload01Icon : Upload01Icon} />
            {ocring ? `Đang đọc chữ từ ${ocring} ảnh...` : "Tải file hoặc ảnh JD"}
          </Button>
        )}
        <span className="text-xs text-muted-foreground">
          .pdf, .docx, .txt ≤ 5MB · ảnh PNG/JPG ≤ 8MB (tối đa {MAX_IMAGES} ảnh, tự đọc chữ)
        </span>
      </div>
      {fromImages > 0 && !file ? (
        <p className="rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground" role="status">
          Nội dung trên được đọc tự động từ {fromImages} ảnh. Bạn sửa chữ sai (nếu có) trước khi bấm Phân tích JD. Ảnh
          không được lưu và không gửi cho AI.
        </p>
      ) : null}
      <Button
        type="submit"
        variant="brand"
        size="lg"
        className={cn("h-11", compact ? "w-full" : "self-start px-6")}
        disabled={!ready || pending || ocring > 0}
      >
        <Icon icon={SparklesIcon} />
        {pending ? "Đang gửi JD..." : "Phân tích JD"}
      </Button>
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon icon={SecurityCheckIcon} className="text-success-foreground" />
        Thông tin liên hệ trong JD được che trước khi gửi AI. AI không đọc hồ sơ của bạn.
      </p>
    </form>
  );
}
