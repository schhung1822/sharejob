"use client";

import * as React from "react";
import { ThemeProvider, useTheme } from "next-themes";
import NextTopLoader from "nextjs-toploader";
import { Toaster } from "@/components/ui/sonner";
import { opensInNewTab } from "@/lib/site-area";
import { TooltipProvider } from "@/components/ui/tooltip";

function isTypingTarget(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

/** Phím "d" đổi sáng/tối (bỏ qua khi đang gõ). */
function ThemeHotkey() {
  const { resolvedTheme, setTheme } = useTheme();
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "d" || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      if (document.querySelector("[role=dialog]")) return;
      setTheme(resolvedTheme === "dark" ? "light" : "dark");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resolvedTheme, setTheme]);
  return null;
}

/**
 * Liên kết đi giữa trang công khai, khu thành viên (/app) và khu quản trị (/admin) mở ở tab mới (chủ dịch vụ yêu cầu 17/12/2026),
 * để người dùng không mất chỗ đang làm. Chặn ở pha bắt (capture) trước bộ xử lý của next/link nên áp dụng cho mọi <a> trong
 * ứng dụng, không phải sửa từng liên kết. Bỏ qua: phím bổ trợ (đã tự mở tab / cửa sổ theo ý người dùng), liên kết đã có
 * target hoặc download, trang ngoài, đường dẫn API. Chỉ áp dụng cho liên kết bấm được; các chuyển hướng của luồng (đăng nhập
 * xong về /app, chọn vai trò) vẫn ở cùng tab.
 */
function CrossAreaLinks() {
  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(a instanceof HTMLAnchorElement)) return;
      if ((a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      let url: URL;
      try {
        url = new URL(a.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (!opensInNewTab(window.location.pathname, url)) return;
      e.preventDefault();
      e.stopPropagation();
      window.open(url.href, "_blank", "noopener");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}

/** Áp dụng tuỳ chọn "Giảm trong suốt" đã lưu. */
function ReduceTransparencyInit() {
  React.useEffect(() => {
    try {
      const saved = localStorage.getItem("reduce-transparency");
      const prefers = window.matchMedia?.("(prefers-reduced-transparency: reduce)").matches;
      // Máy yếu (≤ 2 nhân / ≤ 2GB RAM) hoặc bật tiết kiệm dữ liệu: tắt kính mờ mặc định cho mượt (người dùng vẫn bật lại được)
      const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
      const lowEnd =
        (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2 || Boolean(nav.connection?.saveData);
      if (saved === "true" || (saved === null && (prefers || lowEnd))) {
        document.documentElement.dataset.reduceTransparency = "true";
      }
    } catch {
      /* bỏ qua */
    }
  }, []);
  return null;
}

export function setReduceTransparency(on: boolean) {
  try {
    localStorage.setItem("reduce-transparency", String(on));
  } catch {
    /* bỏ qua */
  }
  if (on) document.documentElement.dataset.reduceTransparency = "true";
  else delete document.documentElement.dataset.reduceTransparency;
}

/**
 * next-themes chèn một thẻ script nội tuyến để đặt giao diện sáng/tối trước khi trang hiện. Script đó chỉ cần
 * chạy từ HTML máy chủ gửi về. Khi React dựng lại cây ở trình duyệt (vd trang 404 ở chế độ dev của Next 16),
 * React cảnh báo "Encountered a script tag while rendering React component" vì thẻ script tạo ở trình duyệt
 * không bao giờ chạy. Ở trình duyệt, đánh dấu thẻ là khối dữ liệu để React không coi là script cần chạy;
 * HTML từ máy chủ vẫn là script thường (thẻ có sẵn `suppressHydrationWarning`).
 */
const THEME_SCRIPT_PROPS = typeof window === "undefined" ? undefined : ({ type: "application/json" } as const);

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
      scriptProps={THEME_SCRIPT_PROPS}
    >
      <TooltipProvider delayDuration={300}>
        <NextTopLoader
          color="linear-gradient(90deg, var(--brand-green), var(--brand-blue))"
          height={3}
          showSpinner={false}
          shadow="0 0 10px var(--brand-green),0 0 5px var(--brand-blue)"
          zIndex={1600}
        />
        <ThemeHotkey />
        <ReduceTransparencyInit />
        <CrossAreaLinks />
        {children}
        <Toaster position="top-center" richColors closeButton />
      </TooltipProvider>
    </ThemeProvider>
  );
}
