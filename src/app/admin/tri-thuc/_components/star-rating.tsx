"use client";

import * as React from "react";
import { StarIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

/** Ý nghĩa từng mức sao (mức quan trọng của tiêu chí với nhà tuyển dụng). */
export const IMPORTANCE_LABELS: Record<number, string> = {
  1: "Ít quan trọng",
  2: "Nên có",
  3: "Quan trọng",
  4: "Rất quan trọng",
  5: "Then chốt",
};

const FILLED = "text-warning-foreground [&_path]:fill-warning";
const EMPTY = "text-muted-foreground/70";

/**
 * Chọn số sao 1-5. Bàn phím theo mẫu ARIA radio group: mũi tên phải/xuống = +1 sao,
 * trái/lên = -1 sao, Home/End, phím số 1-5. Roving tabindex.
 * `readOnly` để hiển thị (không nhận focus).
 */
export function StarRating({
  value,
  onChange,
  max = 5,
  label = "Mức quan trọng",
  readOnly = false,
  showLabel = false,
  size = 18,
  id,
  className,
}: {
  value: number;
  onChange?: (v: number) => void;
  max?: number;
  label?: string;
  readOnly?: boolean;
  /** Hiện chữ mô tả mức (VD "Rất quan trọng") bên cạnh. */
  showLabel?: boolean;
  size?: number;
  id?: string;
  className?: string;
}) {
  const [hover, setHover] = React.useState<number | null>(null);
  const refs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const current = Math.min(max, Math.max(1, Math.round(value) || 1));
  const shown = hover ?? current;

  const select = (v: number) => {
    const next = Math.min(max, Math.max(1, v));
    setHover(null);
    onChange?.(next);
    refs.current[next - 1]?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = current + 1;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = current - 1;
    else if (e.key === "Home") next = 1;
    else if (e.key === "End") next = max;
    else if (/^[1-9]$/.test(e.key) && Number(e.key) <= max) next = Number(e.key);
    if (next !== null) {
      e.preventDefault();
      select(next);
    }
  };

  if (readOnly) {
    return (
      <span
        className={cn("inline-flex items-center gap-0.5", className)}
        role="img"
        aria-label={`${current}/${max} sao - ${IMPORTANCE_LABELS[current] ?? ""}`}
      >
        {Array.from({ length: max }, (_, i) => (
          <Icon key={i} icon={StarIcon} size={size} className={i < current ? FILLED : EMPTY} />
        ))}
        {showLabel ? <span className="ml-1.5 text-xs text-muted-foreground">{IMPORTANCE_LABELS[current]}</span> : null}
      </span>
    );
  }

  return (
    <div className={cn("inline-flex items-center gap-2", className)}>
      <div
        id={id}
        role="radiogroup"
        aria-label={label}
        className="inline-flex items-center"
        onKeyDown={onKeyDown}
        onMouseLeave={() => setHover(null)}
      >
        {Array.from({ length: max }, (_, i) => {
          const n = i + 1;
          return (
            <button
              key={n}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={n === current}
              aria-label={`${n} sao - ${IMPORTANCE_LABELS[n] ?? ""}`}
              tabIndex={n === current ? 0 : -1}
              onClick={() => select(n)}
              onPointerEnter={(e) => e.pointerType === "mouse" && setHover(n)}
              className="inline-flex size-8 items-center justify-center rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:size-6"
            >
              <Icon icon={StarIcon} size={size} className={cn("transition-colors", n <= shown ? FILLED : EMPTY)} />
            </button>
          );
        })}
      </div>
      {showLabel ? (
        <span className="min-w-[6.5rem] text-xs text-muted-foreground" aria-hidden>
          {IMPORTANCE_LABELS[shown]}
        </span>
      ) : null}
    </div>
  );
}
