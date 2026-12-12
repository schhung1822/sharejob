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

/** Khoảng chừa cho thanh đầu trang nổi; trùng với `scroll-mt-24` của tiêu đề mục. */
const SCROLL_OFFSET = 96;
const SCROLL_EVENTS = ["wheel", "touchstart", "keydown", "mousedown"] as const;

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

let stopScroll: (() => void) | null = null;

/** Quầng sáng ngắn ở tiêu đề vừa cuộn tới (tắt khi người dùng chọn giảm chuyển động - xem `.toc-flash` trong CSS). */
function flash(el: HTMLElement) {
  el.classList.remove("toc-flash");
  void el.offsetWidth;
  el.classList.add("toc-flash");
  el.addEventListener("animationend", () => el.classList.remove("toc-flash"), { once: true });
}

/**
 * Cuộn mượt tới mục có id `id`: thời gian theo quãng đường (0,4-0,9 giây), tăng tốc rồi giảm tốc. Người dùng cuộn
 * tay, chạm hay bấm phím trong lúc đang cuộn thì dừng ngay. Chọn giảm chuyển động thì nhảy thẳng tới nơi.
 * Trả về false nếu không có mục.
 */
export function scrollToSection(id: string, onDone?: () => void): boolean {
  const el = document.getElementById(id);
  if (!el) return false;
  stopScroll?.();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const startY = window.scrollY;
  const maxY = document.documentElement.scrollHeight - window.innerHeight;
  const targetY = Math.max(0, Math.min(el.getBoundingClientRect().top + startY - SCROLL_OFFSET, maxY));
  const distance = targetY - startY;
  if (reduce || Math.abs(distance) < 4) {
    window.scrollTo(0, targetY);
    if (!reduce) flash(el);
    onDone?.();
    return true;
  }
  const duration = Math.min(900, 400 + Math.abs(distance) * 0.2);
  const t0 = performance.now();
  let frame = 0;
  const finish = (arrived: boolean) => {
    cancelAnimationFrame(frame);
    for (const type of SCROLL_EVENTS) window.removeEventListener(type, interrupt);
    stopScroll = null;
    if (arrived) flash(el);
    onDone?.();
  };
  const interrupt = () => finish(false);
  const step = (now: number) => {
    const p = Math.min(1, (now - t0) / duration);
    window.scrollTo(0, startY + distance * easeInOutCubic(p));
    if (p < 1) frame = requestAnimationFrame(step);
    else finish(true);
  };
  for (const type of SCROLL_EVENTS) window.addEventListener(type, interrupt, { passive: true });
  stopScroll = () => finish(false);
  frame = requestAnimationFrame(step);
  return true;
}

/**
 * Mục lục; mục đang đọc được làm nổi theo vị trí cuộn, vạch nhấn trượt êm giữa các mục.
 * Bấm một mục thì cuộn mượt tới đó (xem `scrollToSection`) và ghi mục vào địa chỉ trang để chia sẻ được.
 * Chưa tải JavaScript thì vẫn là các link neo bình thường.
 */
export function ArticleToc({
  toc,
  className,
  onNavigate,
}: {
  toc: TocItem[];
  className?: string;
  /** Gọi trước khi cuộn - dùng để đóng mục lục dạng thu gọn trên điện thoại. */
  onNavigate?: () => void;
}) {
  const [activeId, setActiveId] = React.useState(toc[0]?.id ?? "");
  const lock = React.useRef(false);
  const listRef = React.useRef<HTMLOListElement>(null);
  const [bar, setBar] = React.useState<{ top: number; height: number } | null>(null);

  React.useEffect(() => {
    if (!toc.length) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      if (lock.current) return;
      let current = toc[0]!.id;
      for (const item of toc) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= 140) current = item.id;
      }
      // Cuối trang: mục cuối có thể không bao giờ lên tới đầu màn hình
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4)
        current = toc[toc.length - 1]!.id;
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

  // Đặt vạch nhấn theo mục đang đọc; đo lại khi mục lục đổi kích thước (đổi độ rộng làm mục xuống dòng,
  // hoặc mục lục thu gọn vừa được mở - lúc đóng các mục không có kích thước)
  React.useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const item = list.querySelector<HTMLElement>(`[data-toc-id="${CSS.escape(activeId)}"]`);
      setBar(item && item.offsetHeight ? { top: item.offsetTop, height: item.offsetHeight } : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [activeId]);

  const go = (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    // Giữ hành vi mặc định khi mở tab mới hoặc có phím bổ trợ
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (!document.getElementById(id)) return;
    event.preventDefault();
    setActiveId(id);
    lock.current = true;
    onNavigate?.();
    // Đợi một khung hình để bố cục (vd mục lục thu gọn vừa đóng) ổn định rồi mới đo vị trí
    requestAnimationFrame(() => {
      window.history.pushState(null, "", `#${id}`);
      scrollToSection(id, () => {
        lock.current = false;
      });
    });
  };

  return (
    <ol ref={listRef} className={cn("relative flex flex-col border-l", className)}>
      <span
        aria-hidden
        className="absolute -left-px w-0.5 rounded-full bg-primary transition-[transform,height,opacity] duration-300 ease-out motion-reduce:transition-none"
        style={{ transform: `translateY(${bar?.top ?? 0}px)`, height: bar?.height ?? 0, opacity: bar ? 1 : 0 }}
      />
      {toc.map((item) => {
        const active = item.id === activeId;
        return (
          <li key={item.id} data-toc-id={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={active ? "location" : undefined}
              onClick={(e) => go(e, item.id)}
              className={cn(
                "block py-1.5 pl-4 text-sm leading-snug outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                active ? "font-medium text-primary" : "text-muted-foreground hover:text-foreground",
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

/** Mục lục thu gọn cho điện thoại và máy tính bảng: bấm một mục thì đóng lại rồi cuộn tới mục đó. */
export function MobileToc({ toc, className }: { toc: TocItem[]; className?: string }) {
  const ref = React.useRef<HTMLDetailsElement>(null);
  return (
    <details ref={ref} className={cn("group rounded-2xl border bg-card", className)}>
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        Mục lục
        <span className="text-xs font-normal text-muted-foreground group-open:hidden">Mở</span>
        <span className="hidden text-xs font-normal text-muted-foreground group-open:inline">Đóng</span>
      </summary>
      <div className="px-4 pb-4">
        <ArticleToc
          toc={toc}
          onNavigate={() => {
            if (ref.current) ref.current.open = false;
          }}
        />
      </div>
    </details>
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
