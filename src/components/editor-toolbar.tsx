"use client";

import * as React from "react";
import { Icon, type IconType } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";

export type EditorTool = {
  key: string;
  label: string;
  /** Chữ hiện cạnh biểu tượng (mặc định chỉ có biểu tượng) */
  text?: string;
  shortcut?: string;
  icon: IconType;
  /** Có giá trị = nút bật/tắt; bỏ trống = nút bấm thường */
  pressed?: boolean;
  disabled?: boolean;
  /** Vạch ngăn trước nút, mở đầu một nhóm mới */
  divider?: boolean;
  run: () => void;
};

/**
 * Thanh công cụ của ô soạn văn bản, theo mẫu ARIA toolbar: một điểm dừng Tab cho cả thanh, phím mũi tên đi giữa các nút.
 * Bấm nút không làm mất vị trí con trỏ trong ô soạn.
 */
export function EditorToolbar({ tools, label, className }: { tools: EditorTool[]; label: string; className?: string }) {
  const [tab, setTab] = React.useState(0);
  const stop = tools[tab]?.disabled ? tools.findIndex((t) => !t.disabled) : tab;
  const refs = React.useRef<Array<HTMLButtonElement | null>>([]);
  function onKeyDown(e: React.KeyboardEvent) {
    const enabled = tools.map((t, i) => (t.disabled ? -1 : i)).filter((i) => i >= 0);
    const at = enabled.indexOf(stop);
    let next: number | undefined;
    if (e.key === "ArrowRight") next = enabled[(at + 1) % enabled.length];
    else if (e.key === "ArrowLeft") next = enabled[(at - 1 + enabled.length) % enabled.length];
    else if (e.key === "Home") next = enabled[0];
    else if (e.key === "End") next = enabled[enabled.length - 1];
    if (next === undefined) return;
    e.preventDefault();
    setTab(next);
    refs.current[next]?.focus();
  }

  return (
    <div
      role="toolbar"
      aria-label={label}
      aria-orientation="horizontal"
      onKeyDown={onKeyDown}
      className={cn("flex flex-wrap items-center gap-0.5 border-b border-input bg-muted/40 px-1.5 py-1", className)}
    >
      {tools.map((t, i) => (
        <React.Fragment key={t.key}>
          {t.divider ? <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-border" /> : null}
          {t.pressed === undefined ? (
            // Hoàn tác / làm lại là nút bấm thường, không mang trạng thái bật
            <Button
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={t.disabled}
              tabIndex={stop === i ? 0 : -1}
              aria-label={t.label}
              title={t.shortcut ? `${t.label} (${t.shortcut})` : t.label}
              // Giữ con trỏ trong ô soạn khi bấm nút
              onMouseDown={(e) => e.preventDefault()}
              onFocus={() => setTab(i)}
              onClick={t.run}
              className={cn("rounded-lg", t.text ? "h-8 w-auto gap-1.5 px-2.5 text-sm" : "size-8")}
            >
              <Icon icon={t.icon} size={16} />
              {t.text}
            </Button>
          ) : (
            <Toggle
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              size="sm"
              pressed={t.pressed}
              disabled={t.disabled}
              tabIndex={stop === i ? 0 : -1}
              aria-label={t.label}
              title={t.shortcut ? `${t.label} (${t.shortcut})` : t.label}
              onMouseDown={(e) => e.preventDefault()}
              onFocus={() => setTab(i)}
              onPressedChange={t.run}
              className={cn(
                "h-8 min-w-8 shrink-0 rounded-lg border border-transparent focus-visible:ring-ring data-[state=on]:border-primary/40 data-[state=on]:bg-primary/10 data-[state=on]:text-primary",
                t.text ? "gap-1.5 px-2.5" : "w-8 px-0",
              )}
            >
              <Icon icon={t.icon} size={16} />
              {t.text}
            </Toggle>
          )}
        </React.Fragment>
      ))}
    </div>
  );
}
