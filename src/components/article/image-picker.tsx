"use client";

import * as React from "react";
import { ImageUpload01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { HANDBOOK_IMAGE_ACCEPT, HANDBOOK_IMAGE_KEEP_DAYS, articleImageThumb } from "@/lib/handbook-image";
import { cn } from "@/lib/utils";
import { listHandbookImages } from "@/server/admin/handbook-images";

const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** Một ô chọn dạng ảnh: viền xanh và dấu tích khi đang chọn. */
export function PickerTile({
  active = false,
  label,
  onClick,
  children,
  className,
}: {
  active?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "group relative overflow-hidden rounded-xl ring-1 ring-border transition-shadow hover:ring-2 hover:ring-primary/60",
        active && "ring-[3px] ring-primary hover:ring-[3px] hover:ring-primary",
        FOCUS,
        className,
      )}
    >
      {children}
      {active ? (
        <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Icon icon={Tick02Icon} size={12} />
        </span>
      ) : null}
    </button>
  );
}

/**
 * Chọn ảnh cho cẩm nang: ô lớn để bấm hoặc thả ảnh từ máy, bên dưới là ảnh đã tải lên và ảnh có sẵn. Việc tải lên do nơi
 * dùng lo (`onFiles`), để ảnh trong bài hiện ngay tại chỗ còn ảnh bìa thì chờ tại ô này.
 */
export function ImagePicker({
  images,
  value = "",
  multiple = false,
  uploading = false,
  error,
  onFiles,
  onPick,
}: {
  /** Ảnh có sẵn trong public/handbook */
  images: string[];
  value?: string;
  multiple?: boolean;
  uploading?: boolean;
  error?: string | null;
  onFiles: (files: File[]) => void;
  onPick: (src: string) => void;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [over, setOver] = React.useState(false);
  const [uploaded, setUploaded] = React.useState<string[] | null>(null);
  const [failed, setFailed] = React.useState(false);

  const load = React.useCallback(async () => {
    setFailed(false);
    try {
      const r = await listHandbookImages();
      if (r.ok) setUploaded(r.data.images);
      else setFailed(true);
    } catch {
      setFailed(true);
    }
  }, []);
  React.useEffect(() => void load(), [load]);

  // Ảnh đang dùng nhưng không còn trong danh sách vẫn phải thấy được
  const known = [...(uploaded ?? []), ...images];
  const library = value && !known.includes(value) ? [value, ...known] : known;

  return (
    <div className="flex flex-col gap-5">
      <input
        ref={inputRef}
        type="file"
        accept={HANDBOOK_IMAGE_ACCEPT}
        multiple={multiple}
        tabIndex={-1}
        aria-hidden
        className="hidden"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // chọn lại đúng tệp cũ vẫn kích hoạt sự kiện
          if (files.length) onFiles(files);
        }}
      />
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={uploading}
          aria-describedby="image-picker-hint"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const files = [...e.dataTransfer.files];
            if (files.length) onFiles(multiple ? files : files.slice(0, 1));
          }}
          className={cn(
            "flex w-full items-center gap-4 rounded-2xl border-2 border-dashed border-primary/35 bg-primary/5 p-4 text-left transition-colors hover:border-primary/60 hover:bg-primary/10 disabled:cursor-progress",
            over && "border-primary bg-primary/15",
            FOCUS,
          )}
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Icon icon={ImageUpload01Icon} size={24} className={uploading ? "animate-pulse" : undefined} />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-base font-semibold" aria-live="polite">
              {uploading ? "Đang tải ảnh lên..." : "Tải ảnh từ máy"}
            </span>
            <span id="image-picker-hint" className="text-sm text-muted-foreground">
              Bấm để chọn hoặc thả ảnh vào đây. PNG, JPG, WebP.
            </span>
          </span>
        </button>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Chỉ dùng ảnh bạn có quyền dùng. Ảnh có người thì cần họ đồng ý; không đăng ảnh giấy tờ cá nhân.
        </p>
      </div>

      <section aria-labelledby="image-library" className="flex flex-col gap-3">
        <h3 id="image-library" className="text-sm font-semibold">
          Thư viện ảnh
        </h3>
        {failed ? (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            Chưa tải được danh sách ảnh đã tải lên.
            <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
              Thử lại
            </Button>
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {library.map((src, i) => (
            <PickerTile
              key={src}
              active={src === value}
              label={src.startsWith("/handbook/") ? `Dùng ảnh ${src.split("/").pop()}` : `Dùng ảnh đã tải lên ${i + 1}`}
              onClick={() => onPick(src)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- ảnh nhỏ đã nén sẵn, có thể chỉ quản trị viên mở được */}
              <img src={articleImageThumb(src)} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
            </PickerTile>
          ))}
          {uploaded === null && !failed
            ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="aspect-[4/3] w-full rounded-xl" />)
            : null}
        </div>
        <p className="text-xs text-muted-foreground">
          Ảnh tải lên mà không bài nào dùng sẽ tự xoá sau {HANDBOOK_IMAGE_KEEP_DAYS} ngày.
        </p>
      </section>
    </div>
  );
}
