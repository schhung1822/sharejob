"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/dialogs";

/**
 * Chặn điều hướng trong ứng dụng khi còn thay đổi chưa lưu: bắt click (capture) vào link cùng origin,
 * hỏi xác nhận rồi mới chuyển trang. (Tải lại / đóng tab do `useUnsaved` xử lý bằng beforeunload.)
 */
export function UnsavedLinkGuard({ dirty }: { dirty: boolean }) {
  const router = useRouter();
  const [href, setHref] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!dirty) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      if (a.target && a.target !== "_self") return;
      if (a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setHref(url.pathname + url.search + url.hash);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [dirty]);

  return (
    <ConfirmDialog
      open={href !== null}
      onOpenChange={(o) => !o && setHref(null)}
      title="Rời trang khi chưa lưu?"
      description="Các thay đổi chưa lưu sẽ bị mất."
      confirmLabel="Rời trang"
      onConfirm={() => {
        const to = href;
        setHref(null);
        if (to) router.push(to);
      }}
    />
  );
}
