"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/dialogs";

const NAVIGATE_EVENT = "app:navigate";

/** Phần của Navigation API cần dùng (TypeScript chưa khai đủ). Trình duyệt cũ không có thì nút Back không được hỏi. */
type HistoryNavigation = EventTarget & { traverseTo(key: string): unknown };
type HistoryNavigateEvent = Event & { navigationType: string; destination: { key: string; url: string } };
const historyNavigation = () => (window as unknown as { navigation?: HistoryNavigation }).navigation;

/** Chuyển trang bằng mã theo ý người dùng (vd "Tìm nhanh"): form còn thay đổi chưa lưu được hỏi trước. */
export function navigateUnlessUnsaved(href: string, go: (href: string) => void) {
  const free = window.dispatchEvent(new CustomEvent<string>(NAVIGATE_EVENT, { detail: href, cancelable: true }));
  if (free) go(href);
}

/**
 * Hỏi trước khi rời trang còn thay đổi chưa lưu: bấm liên kết trong ứng dụng (bắt ở pha capture), chuyển trang bằng
 * `navigateUnlessUnsaved`, nút Back / vuốt quay lại (Navigation API), và tải lại / đóng tab (hộp của trình duyệt).
 */
export function UnsavedLinkGuard({ dirty }: { dirty: boolean }) {
  const router = useRouter();
  /** Nơi người dùng đang muốn tới: một đường dẫn, hoặc một mục lịch sử (nút Back) */
  const [leaving, setLeaving] = React.useState<{ href: string } | { key: string } | null>(null);
  /** Người dùng đã đồng ý rời trang: lần quay lại do chính mình gọi thì cho đi */
  const allowTraverse = React.useRef(false);

  React.useEffect(() => {
    if (!dirty) return;
    /** true = đã giữ lại để hỏi */
    const samePage = (url: URL) => url.pathname === window.location.pathname && url.search === window.location.search;
    const hold = (url: URL) => {
      if (url.origin !== window.location.origin || samePage(url)) return false;
      setLeaving({ href: url.pathname + url.search + url.hash });
      return true;
    };
    const onTraverse = (e: Event) => {
      const { navigationType, destination, cancelable } = e as HistoryNavigateEvent;
      if (navigationType !== "traverse" || !cancelable) return;
      if (allowTraverse.current) {
        allowTraverse.current = false;
        return;
      }
      if (samePage(new URL(destination.url))) return;
      e.preventDefault();
      setLeaving({ key: destination.key });
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      if (a.target && a.target !== "_self") return;
      if (a.hasAttribute("download")) return;
      if (!hold(new URL(a.href, window.location.href))) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const onNavigate = (e: Event) => {
      if (hold(new URL((e as CustomEvent<string>).detail, window.location.href))) e.preventDefault();
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const navigation = historyNavigation();
    navigation?.addEventListener("navigate", onTraverse);
    document.addEventListener("click", onClick, true);
    window.addEventListener(NAVIGATE_EVENT, onNavigate);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      navigation?.removeEventListener("navigate", onTraverse);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(NAVIGATE_EVENT, onNavigate);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [dirty]);

  return (
    <ConfirmDialog
      open={leaving !== null}
      onOpenChange={(o) => !o && setLeaving(null)}
      title="Rời trang khi chưa lưu?"
      description="Các thay đổi chưa lưu sẽ bị mất."
      confirmLabel="Rời trang"
      onConfirm={() => {
        const to = leaving;
        setLeaving(null);
        if (!to) return;
        if ("href" in to) return router.push(to.href);
        allowTraverse.current = true;
        historyNavigation()?.traverseTo(to.key);
      }}
    />
  );
}
