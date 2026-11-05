"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

const A4_WIDTH = 794; // 210mm ở 96dpi
const A4_HEIGHT = 1123;

function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Đổi màu nhấn trong HTML đã render (không cần gọi server) - dùng cho thumbnail mẫu. */
export function recolorHtml(html: string, hex: string) {
  return html
    .replace(/--accent:#[0-9a-fA-F]{6}/, `--accent:${hex}`)
    .replace(/--accent-soft:rgba\([^)]*\)/, `--accent-soft:${rgba(hex, 0.1)}`)
    .replace(/--accent-mid:rgba\([^)]*\)/, `--accent-mid:${rgba(hex, 0.35)}`);
}

/**
 * Hiển thị CV trong iframe sandbox (không chạy script), co theo bề rộng khung.
 * `fit="width"`: cao theo nội dung; `fit="page"`: chỉ trang đầu (thumbnail).
 */
export function CvFrame({
  html,
  fit = "width",
  className,
  title = "Bản xem trước CV",
}: {
  html: string;
  fit?: "width" | "page";
  className?: string;
  title?: string;
}) {
  const wrap = React.useRef<HTMLDivElement>(null);
  const frame = React.useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = React.useState(0.5);
  const [height, setHeight] = React.useState(A4_HEIGHT);

  React.useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1.25, el.clientWidth / A4_WIDTH)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const measure = React.useCallback(() => {
    if (fit === "page") return;
    try {
      const doc = frame.current?.contentDocument;
      const h = doc?.documentElement.scrollHeight ?? A4_HEIGHT;
      setHeight(Math.max(A4_HEIGHT, h));
    } catch {
      setHeight(A4_HEIGHT);
    }
  }, [fit]);

  const shownHeight = fit === "page" ? A4_HEIGHT : height;
  return (
    <div
      ref={wrap}
      className={cn("relative w-full overflow-hidden", className)}
      style={{ height: shownHeight * scale }}
    >
      <iframe
        ref={frame}
        title={title}
        srcDoc={html}
        sandbox="allow-same-origin"
        onLoad={measure}
        className="absolute top-0 left-0 origin-top-left border-0 bg-white"
        style={{ width: A4_WIDTH, height: shownHeight, transform: `scale(${scale})` }}
        tabIndex={fit === "page" ? -1 : 0}
        aria-hidden={fit === "page" ? true : undefined}
      />
    </div>
  );
}
