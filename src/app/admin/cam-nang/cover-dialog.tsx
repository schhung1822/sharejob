"use client";

import * as React from "react";
import { ImagePicker, PickerTile } from "@/components/article/image-picker";
import { uploadArticleImage } from "@/components/article/upload-image";
import { ResponsiveDialog } from "@/components/dialogs";
import { ArticleCover } from "@/components/handbook/parts";
import { Button } from "@/components/ui/button";
import type { HandbookCoverIcon } from "@/lib/handbook";
import { HANDBOOK_COVER_ICONS, HANDBOOK_COVER_ICON_LABELS, HANDBOOK_TONE_COUNT } from "@/lib/handbook-admin";
import { cn } from "@/lib/utils";

export type CoverValue = { coverImage: string; coverIcon: HandbookCoverIcon; coverTone: number };

const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** Chọn ảnh bìa: ảnh từ máy, ảnh trong thư viện, hoặc hình vẽ sẵn (biểu tượng + tông màu). Đổi là thấy ngay trên bài. */
export function CoverDialog({
  open,
  onOpenChange,
  value,
  onChange,
  images,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  value: CoverValue;
  onChange: (patch: Partial<CoverValue>) => void;
  images: string[];
}) {
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  async function upload(file: File) {
    setUploading(true);
    setError(null);
    const r = await uploadArticleImage(file);
    setUploading(false);
    if (r.src) onChange({ coverImage: r.src });
    else setError(r.error ?? null);
  }
  const drawn = !value.coverImage;
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Ảnh bìa"
      description="Tải ảnh của bạn, chọn trong thư viện, hoặc dùng hình vẽ sẵn."
      className="sm:max-w-2xl"
      scrollBody
      footer={
        <Button variant="brand" size="lg" onClick={() => onOpenChange(false)}>
          Xong
        </Button>
      }
    >
      <div className="flex flex-col gap-6 p-1">
        <ImagePicker
          images={images}
          value={value.coverImage}
          uploading={uploading}
          error={error}
          onFiles={(files) => void upload(files[0]!)}
          onPick={(coverImage) => onChange({ coverImage })}
        />

        <section aria-labelledby="cover-drawn" className="flex flex-col gap-3">
          <h3 id="cover-drawn" className="text-sm font-semibold">
            Hình vẽ sẵn
          </h3>
          <div className="grid grid-cols-4 gap-3 sm:grid-cols-7">
            {Array.from({ length: HANDBOOK_TONE_COUNT }, (_, tone) => (
              <PickerTile
                key={tone}
                active={drawn && value.coverTone === tone}
                label={`Tông màu ${tone + 1}`}
                onClick={() => onChange({ coverImage: "", coverTone: tone })}
              >
                <ArticleCover
                  cover={{ icon: value.coverIcon, tone }}
                  iconSize={16}
                  className="aspect-square w-full [&>span]:rounded-xl [&>span]:p-2"
                />
              </PickerTile>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {HANDBOOK_COVER_ICONS.map((icon) => {
              const active = drawn && value.coverIcon === icon;
              return (
                <button
                  key={icon}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ coverImage: "", coverIcon: icon })}
                  className={cn(
                    "h-9 rounded-4xl border px-3.5 text-sm transition-colors hover:bg-muted",
                    active && "border-primary bg-primary/10 font-medium text-primary hover:bg-primary/10",
                    FOCUS,
                  )}
                >
                  {HANDBOOK_COVER_ICON_LABELS[icon]}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </ResponsiveDialog>
  );
}
