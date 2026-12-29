"use client";

import * as React from "react";
import { parseCollapsed, toggleCollapsed } from "@/lib/nav-collapse";

/** Chỉ là lựa chọn giao diện của trình duyệt này, không gửi về máy chủ. */
const STORAGE_KEY = "aicv-admin-nav-collapsed";
const listeners = new Set<() => void>();
// Trình duyệt chặn localStorage thì vẫn gập / mở được trong lần mở trang này
let memory = "[]";

function read(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? memory;
  } catch {
    return memory;
  }
}

function write(collapsed: string[]) {
  memory = JSON.stringify(collapsed);
  try {
    localStorage.setItem(STORAGE_KEY, memory);
  } catch {
    // bỏ qua: đã giữ trong bộ nhớ
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Máy chủ dựng với mọi nhóm mở; trình duyệt áp trạng thái đã nhớ ngay sau đó. */
export function useCollapsedGroups() {
  const raw = React.useSyncExternalStore(subscribe, read, () => "[]");
  const collapsed = React.useMemo(() => parseCollapsed(raw), [raw]);
  const toggle = React.useCallback((label: string) => write(toggleCollapsed(parseCollapsed(read()), label)), []);
  /** Mở một nhóm (dùng khi đi tới trang nằm trong nhóm đang gập). */
  const expand = React.useCallback((label: string) => {
    const now = parseCollapsed(read());
    if (now.includes(label)) write(toggleCollapsed(now, label));
  }, []);
  return { collapsed, toggle, expand };
}

/**
 * Đặt trong khung cuộn của menu: đưa mục đang chọn vào giữa khi đổi trang hoặc khi menu vừa mở (bản điện thoại dựng lại
 * mỗi lần mở). Mục đã nằm trong tầm nhìn thì không cuộn.
 */
export function RevealActiveItem({ activeKey }: { activeKey: string }) {
  const marker = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    // Chờ một khung hình để trạng thái gập nhóm áp xong rồi mới đo
    const frame = window.requestAnimationFrame(() => {
      const box = marker.current?.closest<HTMLElement>('[data-sidebar="content"]');
      const item = box?.querySelector<HTMLElement>('[data-active="true"]');
      if (!box || !item) return;
      const view = box.getBoundingClientRect();
      const rect = item.getBoundingClientRect();
      if (rect.top < view.top || rect.bottom > view.bottom)
        box.scrollTop += rect.top - view.top - (view.height - rect.height) / 2;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeKey]);
  return <span ref={marker} hidden />;
}
