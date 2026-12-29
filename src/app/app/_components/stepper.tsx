import { Tick02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

const STEPS = ["Gửi JD", "Phân tích & chọn mẫu", "Kiểm tra hồ sơ", "Xem trước & tải về"];

/** Thanh 4 bước của luồng tạo CV. `current` bắt đầu từ 1. */
export function Stepper({ current }: { current: 1 | 2 | 3 | 4 }) {
  return (
    <nav aria-label="Các bước tạo CV" className="rounded-2xl border bg-card px-4 py-3 md:px-5">
      <ol className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const done = n < current;
          const active = n === current;
          return (
            <li
              key={label}
              className="flex min-w-0 flex-1 items-center gap-3 last:flex-none"
              aria-current={active ? "step" : undefined}
            >
              <span className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold",
                    done && "bg-success/15 text-success-foreground",
                    active && "bg-brand-gradient text-white",
                    !done && !active && "bg-muted text-muted-foreground",
                  )}
                >
                  {done ? <Icon icon={Tick02Icon} size={14} /> : n}
                </span>
                <span
                  className={cn(
                    "text-sm font-semibold whitespace-nowrap max-sm:sr-only",
                    !active && !done && "text-muted-foreground",
                  )}
                >
                  {label}
                </span>
              </span>
              {n < STEPS.length ? <span aria-hidden className="h-0.5 min-w-4 flex-1 rounded-full bg-border" /> : null}
            </li>
          );
        })}
      </ol>
      {/* Màn hẹp không đủ chỗ cho chữ cạnh số: ghi bước đang làm ở dòng riêng */}
      <p aria-hidden="true" className="mt-2 text-sm font-semibold sm:hidden">
        Bước {current}/{STEPS.length} · {STEPS[current - 1]}
      </p>
    </nav>
  );
}
