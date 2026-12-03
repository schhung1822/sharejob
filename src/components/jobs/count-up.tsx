"use client";

import * as React from "react";
import { formatNumber } from "@/lib/format";

/**
 * Con số đếm dần từ 0 lên giá trị thật, chạy một lần khi cuộn tới.
 * Máy chủ luôn in sẵn giá trị thật: tắt JavaScript hoặc chọn giảm chuyển động thì số đứng yên, không bao giờ hiện 0.
 * Trình đọc màn hình chỉ đọc giá trị thật (phần đang đếm là aria-hidden).
 */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const [shown, setShown] = React.useState(value);

  React.useEffect(() => {
    const el = ref.current;
    if (!el || value <= 0) return;
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const start = performance.now();
        const duration = 1100;
        const tick = (now: number) => {
          const p = Math.min(1, (now - start) / duration);
          setShown(Math.round(value * (1 - (1 - p) ** 3)));
          if (p < 1) frame = requestAnimationFrame(tick);
        };
        setShown(0);
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
      setShown(value);
    };
  }, [value]);

  return (
    <span ref={ref} className={className}>
      <span className="sr-only">{formatNumber(value)}</span>
      <span aria-hidden>{formatNumber(shown)}</span>
    </span>
  );
}
