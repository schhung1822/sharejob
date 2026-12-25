"use client";

import * as React from "react";
import { ArrowLeft01Icon, ArrowRight01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Photo = { id: string; url: string; caption: string; width: number; height: number };

/** Ô thứ mấy to hơn để lưới không đều tăm tắp: 1-2 ảnh thì chia đều, từ 3 ảnh ảnh đầu chiếm 2 hàng. */
function span(i: number, total: number): string {
  if (total === 1) return "col-span-2 aspect-[16/9] md:col-span-4 md:aspect-[21/9]";
  if (total === 2) return "col-span-2 aspect-[4/3]";
  if (i === 0) return "col-span-2 row-span-2 aspect-square";
  // Ảnh lẻ cuối hàng kéo rộng để lấp ô trống
  const rest = total - 1;
  const slots = rest % 4;
  if (total === 3) return "col-span-1 row-span-2 max-md:aspect-square md:h-full";
  if (total === 4) return i === 3 ? "col-span-2 max-md:aspect-[2/1] md:h-full" : "col-span-1 aspect-square";
  if (i === total - 1 && slots === 1) return "col-span-2 aspect-[2/1] md:col-span-4 md:aspect-[4/1]";
  if (i >= total - 2 && slots === 2) return "col-span-1 aspect-square md:col-span-2 md:aspect-[2/1]";
  if (i === total - 1 && slots === 3) return "col-span-2 aspect-[2/1]";
  return "col-span-1 aspect-square";
}

/** Tường ảnh của công ty; bấm một ảnh mở xem lớn, chuyển ảnh bằng nút hoặc phím mũi tên. */
export function PhotoWall({ photos, company }: { photos: Photo[]; company: string }) {
  const [open, setOpen] = React.useState<number | null>(null);
  const last = React.useRef(0);
  const opener = React.useRef<HTMLButtonElement | null>(null);
  if (open !== null) last.current = open;
  const current = photos[open ?? last.current] ?? photos[0];
  const move = (step: number) => setOpen((i) => (i === null ? null : (i + step + photos.length) % photos.length));
  const alt = (p: Photo, i: number) => p.caption || `Ảnh ${i + 1} của ${company}`;

  return (
    <>
      <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
        {photos.map((p, i) => (
          <li key={p.id} className={cn("min-w-0", span(i, photos.length))}>
            <button
              type="button"
              onClick={(e) => {
                opener.current = e.currentTarget;
                setOpen(i);
              }}
              aria-label={`Xem lớn: ${alt(p, i)}`}
              className="group relative block size-full overflow-hidden rounded-2xl bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring md:rounded-3xl"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- ảnh đã thu nhỏ khi tải lên, phục vụ từ route riêng */}
              <img
                src={p.url}
                alt=""
                width={p.width}
                height={p.height}
                loading="lazy"
                className="absolute inset-0 size-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.04]"
              />
              {p.caption ? (
                <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 via-black/65 to-transparent px-3.5 pt-10 pb-3 text-left text-sm font-medium text-white max-md:hidden">
                  <span className="line-clamp-2">{p.caption}</span>
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
      <Dialog open={open !== null} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent
          // Nút đóng mặc định nằm đè lên ảnh nên khó thấy; dùng nút ở hàng dưới
          showCloseButton={false}
          className="flex max-h-[92dvh] flex-col gap-3 rounded-3xl p-3 sm:max-w-[min(64rem,calc(100%-2rem))]"
          // Hộp thoại không có nút Trigger của Radix nên tự trả focus về ảnh vừa bấm
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            opener.current?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") move(1);
            if (e.key === "ArrowLeft") move(-1);
          }}
        >
          <DialogTitle className="sr-only">Ảnh của {company}</DialogTitle>
          {current ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- như trên */}
              <img
                src={current.url}
                alt={alt(current, open ?? last.current)}
                width={current.width}
                height={current.height}
                className="min-h-0 w-full flex-1 rounded-2xl bg-muted object-contain"
              />
              <div className="flex items-center justify-between gap-3 px-1 pb-1">
                <DialogDescription aria-live="polite" className="min-w-0 text-sm">
                  {[current.caption, `Ảnh ${(open ?? last.current) + 1} / ${photos.length}`]
                    .filter(Boolean)
                    .join(" · ")}
                </DialogDescription>
                <div className="flex shrink-0 gap-2">
                  {photos.length > 1 ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-lg"
                        aria-label="Ảnh trước"
                        onClick={() => move(-1)}
                      >
                        <Icon icon={ArrowLeft01Icon} />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-lg"
                        aria-label="Ảnh sau"
                        onClick={() => move(1)}
                      >
                        <Icon icon={ArrowRight01Icon} />
                      </Button>
                    </>
                  ) : null}
                  <DialogClose asChild>
                    <Button type="button" variant="outline" size="icon-lg" aria-label="Đóng">
                      <Icon icon={Cancel01Icon} />
                    </Button>
                  </DialogClose>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
