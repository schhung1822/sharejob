"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/dialogs";
import { StatusDot } from "@/components/page";
import { cn } from "@/lib/utils";

/*
 * Chống mất thay đổi chưa lưu trong Cài đặt MCP:
 * - mỗi form báo trạng thái "dirty" vào store dùng chung,
 * - thanh tab hỏi xác nhận trước khi chuyển tab, trình duyệt hỏi trước khi rời trang.
 */

const dirtyForms = new Set<string>();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const anyDirty = () => dirtyForms.size > 0;

export function useUnsavedGuard(id: string, dirty: boolean) {
  React.useEffect(() => {
    if (dirty) dirtyForms.add(id);
    else dirtyForms.delete(id);
    listeners.forEach((l) => l());
    return () => {
      dirtyForms.delete(id);
      listeners.forEach((l) => l());
    };
  }, [id, dirty]);
  React.useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);
}

/** Hàng nút Lưu: khi có thay đổi chưa lưu thì dính dưới màn hình kèm nhắc. */
export function SaveBar({ dirty, children }: { dirty: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2",
        dirty && "sticky bottom-20 z-10 -mx-2 rounded-2xl border bg-card p-2 shadow-md md:bottom-4",
      )}
    >
      {children}
      {dirty ? (
        <span className="text-sm text-warning-foreground" role="status">
          Bạn có thay đổi chưa lưu
        </span>
      ) : null}
    </div>
  );
}

/** Thanh tab Cài đặt MCP - hỏi lại khi đang có thay đổi chưa lưu. */
export function SettingsTabs({
  tabs,
  active,
  enabled,
}: {
  tabs: ReadonlyArray<{ id: string; label: string }>;
  active: string;
  enabled: boolean;
}) {
  const router = useRouter();
  const dirty = React.useSyncExternalStore(subscribe, anyDirty, () => false);
  const [pendingHref, setPendingHref] = React.useState<string | null>(null);
  return (
    <>
      <nav
        aria-label="Nhóm cài đặt MCP"
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-4xl bg-muted p-1"
      >
        {tabs.map((t) => {
          const href = `/admin/mcp/cai-dat?tab=${t.id}`;
          return (
            <Link
              prefetch={false}
              key={t.id}
              href={href}
              aria-current={active === t.id ? "page" : undefined}
              onClick={(e) => {
                if (active !== t.id && dirty) {
                  e.preventDefault();
                  setPendingHref(href);
                }
              }}
              className={cn(
                "rounded-4xl px-4 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground",
                active === t.id && "bg-background text-foreground shadow-sm",
              )}
            >
              {t.label}
              {t.id === "chung" ? (
                <span className="ml-1.5 inline-flex align-middle">
                  <StatusDot tone={enabled ? "success" : "muted"} />
                  <span className="sr-only">{enabled ? "(đang bật)" : "(đang tắt)"}</span>
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
      <ConfirmDialog
        open={pendingHref !== null}
        onOpenChange={(o) => !o && setPendingHref(null)}
        title="Bỏ thay đổi chưa lưu?"
        description="Bạn có thay đổi chưa lưu ở nhóm này. Chuyển nhóm khác sẽ bỏ các thay đổi đó."
        confirmLabel="Bỏ thay đổi"
        onConfirm={() => {
          const href = pendingHref;
          dirtyForms.clear();
          listeners.forEach((l) => l());
          if (href) router.push(href);
        }}
      />
    </>
  );
}
