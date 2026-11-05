"use client";

import * as React from "react";
import { ThemeProvider, useTheme } from "next-themes";
import NextTopLoader from "nextjs-toploader";
import { Toaster } from "@/components/ui/sonner";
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

/** Áp dụng tuỳ chọn "Giảm trong suốt" đã lưu. */
function ReduceTransparencyInit() {
  React.useEffect(() => {
    try {
      const saved = localStorage.getItem("reduce-transparency");
      const prefers = window.matchMedia?.("(prefers-reduced-transparency: reduce)").matches;
      if (saved === "true" || (saved === null && prefers)) {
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

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider delayDuration={300}>
        <NextTopLoader
          color="linear-gradient(90deg, #D6303C, #F26A1B)"
          height={3}
          showSpinner={false}
          shadow="0 0 10px #ED3C47,0 0 5px #F26A1B"
          zIndex={1600}
        />
        <ThemeHotkey />
        <ReduceTransparencyInit />
        {children}
        <Toaster position="top-center" richColors closeButton />
      </TooltipProvider>
    </ThemeProvider>
  );
}
