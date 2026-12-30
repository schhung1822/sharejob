"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ChipOption = { slug: string; name: string };

/** Chip chọn nhiều, cùng kiểu với form khảo sát: ô vuông của Radix nằm trong chip, chip tự vẽ vòng focus. */
export const CHIP =
  "group/field-label relative inline-flex min-h-9 max-w-full items-center gap-2 rounded-4xl border bg-background px-3.5 py-1.5 text-sm transition-colors has-[:focus-visible]:border-ring has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 max-md:min-h-10";
export const CHIP_ON = "border-primary/50 bg-primary/10 text-primary";
export const CHIP_OFF = "cursor-not-allowed opacity-55";

/**
 * Nhóm chip chọn nhiều có giới hạn số mục (ngành, nơi làm việc...). Dùng chung cho form theo dõi việc của cộng tác viên
 * và form kho ứng viên. Dòng "Đã chọn x/y" đọc cho trình đọc màn hình mỗi khi thay đổi.
 */
export function ChipGroup({
  id,
  legend,
  hint,
  options,
  value,
  max,
  onChange,
  scroll,
  error,
}: {
  id: string;
  legend: string;
  hint: string;
  options: readonly ChipOption[];
  value: readonly string[];
  max: number;
  onChange: (next: string[]) => void;
  /** Lời báo lỗi của nhóm: đọc cùng nhóm cho trình đọc màn hình và đánh dấu từng ô là chưa hợp lệ */
  error?: string;
  scroll?: boolean;
}) {
  const atMax = value.length >= max;
  const picked = options.filter((o) => value.includes(o.slug));
  return (
    <div
      role="group"
      aria-labelledby={`${id}-legend`}
      aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
      className="flex min-w-0 flex-col gap-2"
    >
      <div className="flex flex-col gap-0.5">
        <span id={`${id}-legend`} className="text-sm font-semibold">
          {legend}
        </span>
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          Đã chọn {formatNumber(value.length)}/{formatNumber(max)}
          {picked.length ? `: ${picked.map((o) => o.name).join(", ")}` : ""}
          {atMax ? ". Bạn đã chọn đủ, bỏ một mục để chọn mục khác." : "."}
        </p>
      </div>
      <ul
        className={cn(
          "flex flex-wrap gap-2",
          scroll && "scroll-slim max-h-56 overflow-y-auto rounded-xl border bg-muted/30 p-2.5",
        )}
      >
        {options.map((o) => {
          const checked = value.includes(o.slug);
          const disabled = !checked && atMax;
          return (
            <li key={o.slug} className="max-w-full">
              <label
                htmlFor={`${id}-${o.slug}`}
                className={cn(
                  CHIP,
                  disabled ? CHIP_OFF : "cursor-pointer",
                  checked ? CHIP_ON : !disabled && "hover:bg-muted/60",
                )}
              >
                <Checkbox
                  id={`${id}-${o.slug}`}
                  checked={checked}
                  disabled={disabled}
                  aria-invalid={error ? true : undefined}
                  onCheckedChange={(v) => onChange(v === true ? [...value, o.slug] : value.filter((s) => s !== o.slug))}
                />
                <span className="min-w-0 break-words">{o.name}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
