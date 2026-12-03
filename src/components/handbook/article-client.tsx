"use client";

import * as React from "react";
import { toast } from "sonner";
import { Facebook01Icon, Link01Icon, Linkedin01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";
import type { TocItem } from "@/lib/handbook";

/** Thanh tiến độ đọc dính trên cùng, tính theo vị trí cuộn trong phần tử bài viết. */
export function ReadingProgress({ targetId }: { targetId: string }) {
  const barRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const target = document.getElementById(targetId);
      const bar = barRef.current;
      if (!target || !bar) return;
      const rect = target.getBoundingClientRect();
      const total = rect.height - window.innerHeight;
      const progress = total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : 1;
      bar.style.transform = `scaleX(${progress})`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [targetId]);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-40 h-1">
      <div ref={barRef} className="bg-brand-gradient h-full origin-left scale-x-0" />
    </div>
  );
}

/** Mục lục bài viết; mục đang đọc được làm nổi theo vị trí cuộn. */
export function ArticleToc({ toc, className }: { toc: TocItem[]; className?: string }) {
  const [activeId, setActiveId] = React.useState(toc[0]?.id ?? "");
  React.useEffect(() => {
    if (!toc.length) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = toc[0]!.id;
      for (const item of toc) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= 140) current = item.id;
      }
      setActiveId(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [toc]);

  return (
    <ol className={cn("flex flex-col border-l", className)}>
      {toc.map((item) => {
        const active = item.id === activeId;
        return (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={active ? "location" : undefined}
              className={cn(
                "-ml-px block border-l-2 py-1.5 pl-4 text-sm leading-snug outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                active
                  ? "border-primary font-medium text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {item.title}
            </a>
          </li>
        );
      })}
    </ol>
  );
}

const shareButton =
  "flex size-10 items-center justify-center rounded-full border bg-card text-muted-foreground outline-none transition-colors hover:border-primary/50 hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** Chia sẻ bài viết. `url` là địa chỉ đầy đủ do server dựng - link vẫn đúng khi chưa tải JavaScript. */
export function ShareButtons({ url, className }: { url: string; className?: string }) {
  const encoded = encodeURIComponent(url);
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${encoded}`}
        target="_blank"
        rel="noreferrer"
        aria-label="Chia sẻ lên Facebook"
        title="Chia sẻ lên Facebook"
        className={shareButton}
      >
        <Icon icon={Facebook01Icon} size={18} />
      </a>
      <a
        href={`https://www.linkedin.com/sharing/share-offsite/?url=${encoded}`}
        target="_blank"
        rel="noreferrer"
        aria-label="Chia sẻ lên LinkedIn"
        title="Chia sẻ lên LinkedIn"
        className={shareButton}
      >
        <Icon icon={Linkedin01Icon} size={18} />
      </a>
      <button
        type="button"
        aria-label="Sao chép liên kết"
        title="Sao chép liên kết"
        className={shareButton}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            toast.success("Đã sao chép liên kết");
          } catch {
            toast.error("Chưa sao chép được. Bạn sao chép từ thanh địa chỉ nhé.");
          }
        }}
      >
        <Icon icon={Link01Icon} size={18} />
      </button>
    </div>
  );
}
