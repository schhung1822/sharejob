"use client";

import * as React from "react";
import { Add01Icon, ArrowDown01Icon, ArrowUp01Icon, Cancel01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";
import { SENIORITIES, SENIORITY_LABELS, type Seniority } from "@/server/knowledge/schema";
import { newUid } from "./values";

/** Đưa focus tới phần tử khớp selector ở khung hình kế tiếp (sau khi React vẽ lại). */
export function focusSoon(...selectors: string[]) {
  requestAnimationFrame(() => {
    for (const sel of selectors) {
      if (!sel) continue;
      const el = document.querySelector<HTMLElement>(sel);
      if (el && !(el as HTMLButtonElement).disabled) {
        el.focus();
        return;
      }
    }
  });
}

/** Vùng thông báo cho trình đọc màn hình (aria-live). Render `region` một lần trong editor. */
export function useAnnouncer() {
  const [msg, setMsg] = React.useState("");
  const announce = React.useCallback((m: string) => {
    setMsg("");
    requestAnimationFrame(() => setMsg(m));
  }, []);
  const region = (
    <p aria-live="polite" className="sr-only">
      {msg}
    </p>
  );
  return { announce, region };
}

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
          className="inline-flex h-7 items-center gap-0.5 rounded-4xl bg-muted py-0.5 pr-0.5 pl-2.5 text-xs font-medium"
        >
          {t}
          <button
            type="button"
            className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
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
        className="h-7 min-w-32 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground md:text-sm"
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

/** Giữ uid ổn định cho danh sách chuỗi (dùng làm key React khi sắp xếp/xoá). */
function useStableIds(length: number) {
  const ids = React.useRef<string[]>([]);
  if (ids.current.length !== length) {
    ids.current = Array.from({ length }, (_, i) => ids.current[i] ?? newUid());
  }
  return ids;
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
  itemLabel = "Dòng",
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
  /** Tên 1 dòng cho trình đọc màn hình, VD "Mẹo", "Câu mẫu". */
  itemLabel?: string;
  max?: number;
  maxLength?: number;
  renderHint?: (line: string, index: number) => React.ReactNode;
  errors?: Record<string, string>;
  /** Tiền tố khoá lỗi, VD "tips" → "tips.2". */
  errorKey?: string;
}) {
  const ids = useStableIds(value.length);
  const { announce, region } = useAnnouncer();
  const set = (i: number, v: string) => onChange(value.map((x, j) => (j === i ? v : x)));
  const lower = itemLabel.toLowerCase();
  const remove = (i: number) => {
    const next = ids.current[i + 1] ?? ids.current[i - 1];
    ids.current = ids.current.filter((_, j) => j !== i);
    onChange(value.filter((_, j) => j !== i));
    announce(`Đã xoá ${lower} ${i + 1}.`);
    focusSoon(next ? `[data-del="${next}"]` : "", `[data-add="${id}"]`);
  };
  return (
    <div className="flex flex-col gap-2">
      {region}
      {value.length ? (
        <ol className="flex flex-col gap-2">
          {value.map((line, i) => {
            const uid = ids.current[i];
            const err = errorKey ? errors?.[`${errorKey}.${i}`] : undefined;
            return (
              <li key={uid} className="flex flex-col gap-1">
                <div className="flex items-start gap-1.5">
                  <MoveButtons
                    uid={uid}
                    index={i}
                    count={value.length}
                    label={`${lower} ${i + 1}`}
                    announce={announce}
                    onMove={(to) => {
                      ids.current = moveItem(ids.current, i, to);
                      onChange(moveItem(value, i, to));
                    }}
                  />
                  <Input
                    id={i === 0 ? id : `${id}-${i}`}
                    aria-label={`${itemLabel} ${i + 1}`}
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
                    data-del={uid}
                    aria-label={`Xoá ${lower} ${i + 1}`}
                    onClick={() => remove(i)}
                  >
                    <Icon icon={Delete02Icon} />
                  </Button>
                </div>
                {err ? (
                  <p className="pl-10 text-xs text-destructive md:pl-8" role="alert">
                    {err}
                  </p>
                ) : renderHint ? (
                  <div className="pl-10 md:pl-8">{renderHint(line, i)}</div>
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
          data-add={id}
          disabled={value.length >= max}
          onClick={() => {
            ids.current = [...ids.current, newUid()];
            onChange([...value, ""]);
            focusSoon(`#${CSS.escape(`${id}-${value.length}`)}`, `#${CSS.escape(id)}`);
          }}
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

/**
 * Cặp nút lên/xuống như trang Danh mục. Sau khi di chuyển giữ focus trên nút cùng hướng
 * (hoặc nút còn lại nếu đã tới đầu/cuối) và thông báo vị trí mới qua `announce`.
 */
export function MoveButtons({
  uid,
  index,
  count,
  label,
  onMove,
  announce,
  disabled,
}: {
  /** Khoá ổn định của dòng - dùng để tìm lại nút sau khi DOM sắp xếp lại. */
  uid: string;
  index: number;
  count: number;
  /** VD "tiêu chí 3" → "Đưa tiêu chí 3 lên". */
  label: string;
  onMove: (to: number) => void;
  announce?: (msg: string) => void;
  disabled?: boolean;
}) {
  const move = (dir: "up" | "down") => {
    const to = dir === "up" ? index - 1 : index + 1;
    onMove(to);
    announce?.(`Đã chuyển ${label} ${dir === "up" ? "lên" : "xuống"} vị trí ${to + 1}.`);
    focusSoon(`[data-move="${uid}-${dir}"]`, `[data-move="${uid}-${dir === "up" ? "down" : "up"}"]`);
  };
  return (
    <div className="flex shrink-0 flex-col">
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="size-8 md:size-6"
        data-move={`${uid}-up`}
        aria-label={`Đưa ${label} lên`}
        disabled={disabled || index === 0}
        onClick={() => move("up")}
      >
        <Icon icon={ArrowUp01Icon} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="size-8 md:size-6"
        data-move={`${uid}-down`}
        aria-label={`Đưa ${label} xuống`}
        disabled={disabled || index === count - 1}
        onClick={() => move("down")}
      >
        <Icon icon={ArrowDown01Icon} />
      </Button>
    </div>
  );
}

/** Chọn 1 trong vài lựa chọn - kiểu thanh tab bo tròn của admin. Radiogroup có roving tabindex + phím mũi tên. */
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
  const refs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const current = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const pick = (i: number) => {
    const n = (i + options.length) % options.length;
    onChange(options[n].value);
    refs.current[n]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-4xl bg-muted p-1"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") pick(current + 1);
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") pick(current - 1);
        else if (e.key === "Home") pick(0);
        else if (e.key === "End") pick(options.length - 1);
        else return;
        e.preventDefault();
      }}
    >
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          tabIndex={i === current ? 0 : -1}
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

/** Chọn nhiều cấp bậc dạng nút bật/tắt. Đặt trong `<fieldset>` có `<legend>` hoặc truyền `labelledBy`. */
export function SeniorityMulti({
  value,
  onChange,
  labelledBy,
}: {
  value: Seniority[];
  onChange: (v: Seniority[]) => void;
  labelledBy?: string;
}) {
  return (
    <div role="group" aria-labelledby={labelledBy} className="flex flex-wrap gap-1.5">
      {SENIORITIES.map((s) => {
        const on = value.includes(s);
        return (
          <button
            key={s}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(on ? value.filter((x) => x !== s) : SENIORITIES.filter((x) => x === s || value.includes(x)))
            }
            className={cn(
              "h-8 rounded-4xl border px-3 text-xs font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              on
                ? "border-primary/40 bg-primary/10 text-primary"
                : "bg-input/30 text-muted-foreground hover:text-foreground",
            )}
          >
            {SENIORITY_LABELS[s]}
          </button>
        );
      })}
    </div>
  );
}
