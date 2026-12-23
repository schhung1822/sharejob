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
 *
 * Khung không bao giờ tự cuộn (`scrolling="no"`): phần cuộn là của trang hoặc hộp thoại bọc ngoài. Nếu để khung tự
 * cuộn, chỉ cần CV cao hơn khung nửa điểm ảnh là hiện thanh cuộn dọc, thanh này ăn bề ngang nên kéo theo cả thanh
 * cuộn ngang, và hai thanh giữ nhau không mất đi dù khung đã được đo lại.
 */
export function CvFrame({
  html,
  src,
  fit = "width",
  className,
  title = "Bản xem trước CV",
  focusable = true,
}: {
  html?: string;
  /** Tải HTML từ URL thay vì nhúng chuỗi (trang danh sách nhẹ hơn nhiều). */
  src?: string;
  fit?: "width" | "page";
  className?: string;
  title?: string;
  /**
   * `fit="width"` cho phép Tab vào khung để cuộn bằng phím. Đặt `false` khi khung nằm trong hộp thoại: Radix tự focus
   * phần tử Tab được đầu tiên, nếu là iframe thì phím Esc không tới được hộp thoại.
   */
  focusable?: boolean;
}) {
  const wrap = React.useRef<HTMLDivElement>(null);
  const frame = React.useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = React.useState(0.5);
  const [height, setHeight] = React.useState(A4_HEIGHT);
  // Thumbnail (fit="page") chỉ dựng iframe khi sắp cuộn tới: lưới 20 mẫu không phải vẽ 20 CV cùng lúc
  const [visible, setVisible] = React.useState(fit !== "page");

  React.useEffect(() => {
    if (visible) return;
    const el = wrap.current;
    if (!el || typeof IntersectionObserver === "undefined") return setVisible(true);
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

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
      setHeight(Math.max(A4_HEIGHT, Math.ceil(h)));
    } catch {
      setHeight(A4_HEIGHT);
    }
  }, [fit]);

  const onLoad = React.useCallback(() => {
    measure();
    // Phông chữ có thể về sau sự kiện load và làm CV dài thêm vài dòng: đo lại, vì khung không tự cuộn được
    try {
      void frame.current?.contentDocument?.fonts?.ready.then(measure, () => undefined);
    } catch {
      // Khung khác nguồn hoặc trình duyệt không có FontFaceSet: giữ số đo lúc load
    }
  }, [measure]);

  const shownHeight = fit === "page" ? A4_HEIGHT : height;
  return (
    <div
      ref={wrap}
      className={cn("relative w-full overflow-hidden", className)}
      style={{ height: shownHeight * scale }}
    >
      {visible ? null : <div className="absolute inset-0 animate-pulse bg-muted/40" aria-hidden="true" />}
      {visible ? (
        <iframe
          ref={frame}
          title={title}
          srcDoc={src ? undefined : html}
          src={src}
          loading="lazy"
          sandbox="allow-same-origin"
          scrolling="no"
          onLoad={onLoad}
          className={cn(
            "absolute top-0 left-0 origin-top-left border-0 bg-white",
            // Ảnh thu nhỏ chỉ để nhìn: bấm vào khung phải đi tới nút / liên kết bọc ngoài (iframe nuốt sự kiện chuột)
            fit === "page" && "pointer-events-none",
          )}
          style={{ width: A4_WIDTH, height: shownHeight, transform: `scale(${scale})` }}
          tabIndex={fit === "page" || !focusable ? -1 : 0}
          aria-hidden={fit === "page" ? true : undefined}
        />
      ) : null}
    </div>
  );
}
