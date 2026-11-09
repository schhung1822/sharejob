"use client";

import * as React from "react";
import { Add01Icon, ArrowDown01Icon, ArrowUp01Icon, Cancel01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";
import { SENIORITIES, SENIORITY_LABELS, type Seniority } from "@/server/knowledge/schema";

/**
 * Ô nhập danh sách ngắn dạng thẻ (từ khoá, tên gọi khác).
 * Enter hoặc dấu phẩy để thêm; Backspace khi ô trống để xoá thẻ cuối; dán nhiều mục cách nhau bằng dấu phẩy/xuống dòng.
 */
export function TagsInput({
  id,
  value,
  onChange,
  placeholder = "Gõ rồi nhấn Enter",
  max = 40,
  maxLength = 60,
  invalid,
  className,
}: {
  id?: string;
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  max?: number;
  maxLength?: number;
  invalid?: boolean;
  className?: string;
}) {
  const [draft, setDraft] = React.useState("");
  const add = (raw: string) => {
    const parts = raw
      .split(/[,\n]/)
      .map((s) => s.trim().slice(0, maxLength))
      .filter(Boolean);
    if (!parts.length) return;
    const next = [...value];
    for (const p of parts)
      if (!next.some((x) => x.toLowerCase() === p.toLowerCase()) && next.length < max) next.push(p);
    onChange(next);
    setDraft("");
  };
  return (
    <div
      className={cn(
        "flex min-h-10 flex-wrap items-center gap-1.5 rounded-xl border border-input bg-input/30 px-2 py-1.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
        invalid && "border-destructive",
        className,
      )}
    >
      {value.map((t, i) => (
        <span
          key={`${t}-${i}`}
          className="inline-flex h-7 items-center gap-1 rounded-4xl bg-muted py-0.5 pr-1 pl-2.5 text-xs font-medium"
        >
          {t}
          <button
            type="button"
            className="rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
            aria-label={`Bỏ ${t}`}
            onClick={() => onChange(value.filter((_, j) => j !== i))}
          >
            <Icon icon={Cancel01Icon} size={12} />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        aria-invalid={invalid || undefined}
        placeholder={value.length >= max ? `Tối đa ${max} mục` : placeholder}
        disabled={value.length >= max}
        className="h-7 min-w-32 flex-1 bg-transparent px-1 text-base outline-none md:text-sm placeholder:text-muted-foreground"
        onChange={(e) => {
          const v = e.target.value;
          if (/[,\n]/.test(v)) add(v);
          else setDraft(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(draft);
          } else if (e.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => add(draft)}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (/[,\n]/.test(text)) {
            e.preventDefault();
            add(text);
          }
        }}
      />
    </div>
  );
}

/**
 * Danh sách câu (mẹo, lỗi cần tránh, câu mẫu): mỗi dòng 1 ô, thêm/xoá/sắp xếp.
 * `renderHint` hiển thị cảnh báo dưới từng dòng (VD lint câu mẫu).
 */
export function LinesEditor({
  id,
  value,
  onChange,
  placeholder,
  addLabel = "Thêm dòng",
  max = 20,
  maxLength = 300,
  renderHint,
  errors,
  errorKey,
}: {
  id: string;
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  addLabel?: string;
  max?: number;
  maxLength?: number;
  renderHint?: (line: string, index: number) => React.ReactNode;
  errors?: Record<string, string>;
  /** Tiền tố khoá lỗi, VD "tips" → "tips.2". */
  errorKey?: string;
}) {
  const set = (i: number, v: string) => onChange(value.map((x, j) => (j === i ? v : x)));
  return (
    <div className="flex flex-col gap-2">
      {value.length ? (
        <ol className="flex flex-col gap-2">
          {value.map((line, i) => {
            const err = errorKey ? errors?.[`${errorKey}.${i}`] : undefined;
            return (
              <li key={i} className="flex flex-col gap-1">
                <div className="flex items-start gap-1.5">
                  <MoveButtons
                    index={i}
                    count={value.length}
                    label={`dòng ${i + 1}`}
                    onMove={(to) => onChange(moveItem(value, i, to))}
                  />
                  <Input
                    id={i === 0 ? id : `${id}-${i}`}
                    aria-label={`Dòng ${i + 1}`}
                    value={line}
                    maxLength={maxLength}
                    placeholder={placeholder}
                    aria-invalid={err ? true : undefined}
                    onChange={(e) => set(i, e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Xoá dòng ${i + 1}`}
                    onClick={() => onChange(value.filter((_, j) => j !== i))}
                  >
                    <Icon icon={Delete02Icon} />
                  </Button>
                </div>
                {err ? (
                  <p className="pl-8 text-xs text-destructive" role="alert">
                    {err}
                  </p>
                ) : renderHint ? (
                  <div className="pl-8">{renderHint(line, i)}</div>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={value.length >= max}
          onClick={() => onChange([...value, ""])}
        >
          <Icon icon={Add01Icon} /> {addLabel}
        </Button>
      </div>
    </div>
  );
}

export function moveItem<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length || from === to) return arr;
  const next = [...arr];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

/** Cặp nút lên/xuống như trang Danh mục. */
export function MoveButtons({
  index,
  count,
  label,
  onMove,
  disabled,
}: {
  index: number;
  count: number;
  label: string;
  onMove: (to: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex shrink-0 flex-col">
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={`Đưa ${label} lên`}
        disabled={disabled || index === 0}
        onClick={() => onMove(index - 1)}
      >
        <Icon icon={ArrowUp01Icon} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={`Đưa ${label} xuống`}
        disabled={disabled || index === count - 1}
        onClick={() => onMove(index + 1)}
      >
        <Icon icon={ArrowDown01Icon} />
      </Button>
    </div>
  );
}

/** Nút chọn 1 trong vài lựa chọn - kiểu thanh tab bo tròn của admin. */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string }>;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-4xl bg-muted p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-4xl px-4 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
            value === o.value && "bg-background text-foreground shadow-sm",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Chọn cấp bậc; "" = mọi cấp bậc. */
export function SenioritySelect({
  id,
  value,
  onChange,
  allLabel = "Mọi cấp bậc",
  invalid,
}: {
  id?: string;
  value: Seniority | "";
  onChange: (v: Seniority | "") => void;
  allLabel?: string;
  invalid?: boolean;
}) {
  return (
    <Select value={value || "all"} onValueChange={(v) => onChange(v === "all" ? "" : (v as Seniority))}>
      <SelectTrigger id={id} className="h-10 w-full" aria-invalid={invalid || undefined}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {SENIORITIES.map((s) => (
          <SelectItem key={s} value={s}>
            {SENIORITY_LABELS[s]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Chọn nhiều cấp bậc dạng nút bật/tắt. */
export function SeniorityMulti({
  value,
  onChange,
  label = "Cấp bậc",
}: {
  value: Seniority[];
  onChange: (v: Seniority[]) => void;
  label?: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {SENIORITIES.map((s) => {
        const on = value.includes(s);
        return (
          <button
            key={s}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== s) : SENIORITIES.filter((x) => x === s || value.includes(x)))}
            className={cn(
              "h-8 rounded-4xl border px-3 text-xs font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              on ? "border-primary/40 bg-primary/10 text-primary" : "bg-input/30 text-muted-foreground hover:text-foreground",
            )}
          >
            {SENIORITY_LABELS[s]}
          </button>
        );
      })}
    </div>
  );
}
