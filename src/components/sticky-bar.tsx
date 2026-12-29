"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Thanh hành động dính đáy cho trang dài, để nút chính luôn trong tầm tay. Đặt ở cuối khối nội dung cần nó.
 * Khối đó mới ló ra ở mép dưới màn hình thì thanh chưa dính: phần tử sticky không vượt được khỏi khối chứa nó, dính
 * sớm sẽ nằm khuất sau thanh tab.
 *
 * `data-bottom-bar` chỉ có khi thanh đang thật sự ghim ở đáy (đang đè lên nội dung): lúc đó nút trung tâm thông báo
 * nhích lên và trang chừa chỗ khi cuộn tới ô được focus. Cuộn tới cuối khối thì thanh về đúng chỗ của nó, nằm cao hơn
 * nút thông báo, nên nút phải ở yên chỗ cũ.
 */
export function StickyBar({ className, ...props }: React.ComponentProps<"div">) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = React.useState(false);
  const [pinned, setPinned] = React.useState(false);
  React.useEffect(() => {
    const block = ref.current?.parentElement;
    if (!block) return;
    const observer = new IntersectionObserver((entries) => setStuck(entries.some((e) => e.isIntersecting)), {
      rootMargin: "0px 0px -160px 0px",
    });
    observer.observe(block);
    return () => observer.disconnect();
  }, []);
  React.useEffect(() => {
    const bar = ref.current;
    const block = bar?.parentElement;
    if (!stuck || !bar || !block) return;
    let frame = 0;
    const check = () => {
      frame = 0;
      const offset = parseFloat(getComputedStyle(bar).bottom) || 0;
      setPinned(bar.getBoundingClientRect().bottom >= window.innerHeight - offset - 1);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(check);
    };
    // Nội dung dài ra hay ngắn lại cũng đẩy thanh đi mà không có sự kiện cuộn
    const resized = new ResizeObserver(schedule);
    resized.observe(block);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [stuck]);
  return (
    <div
      ref={ref}
      data-bottom-bar={stuck && pinned ? "" : undefined}
      className={cn(
        "z-10 flex items-center justify-between gap-3 rounded-4xl border bg-card p-2 shadow-lg",
        stuck && "sticky bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] md:bottom-4",
        className,
      )}
      {...props}
    />
  );
}

/**
 * true khi một trong các phần tử (theo `id`) còn thấy được, không tính phần bị thanh đầu trang và thanh đáy che.
 * Mặc định true để thanh dính đáy không chớp lúc mới mở trang.
 */
export function useAnyInView(ids: readonly string[]): boolean {
  const [inView, setInView] = React.useState(true);
  const key = ids.join(" ");
  React.useEffect(() => {
    const seen = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) seen.add(entry.target);
          else seen.delete(entry.target);
        }
        setInView(seen.size > 0);
      },
      { rootMargin: "-72px 0px -72px 0px" },
    );
    for (const id of key.split(" ")) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [key]);
  return inView;
}
