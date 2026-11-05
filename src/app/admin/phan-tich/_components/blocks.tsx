import Link from "next/link";
import { formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Hiển thị biến động so với kỳ trước (màu trạng thái + mũi tên + chữ, không chỉ màu). */
export function DeltaText({ value, invert = false }: { value: number | null; invert?: boolean }) {
  if (value === null) return <span className="text-muted-foreground">Chưa có dữ liệu kỳ trước</span>;
  if (value === 0) return <span className="text-muted-foreground">Không đổi so với kỳ trước</span>;
  const up = value > 0;
  const good = invert ? !up : up;
  return (
    <span className={good ? "text-success-foreground" : "text-destructive"}>
      {up ? "▲" : "▼"} {formatPercent(Math.abs(value))} so với kỳ trước
    </span>
  );
}

/** Danh sách thanh ngang: nhãn + giá trị + thanh tỉ lệ (dùng cho trang, thiết bị, sự kiện...). */
export function BarList({
  rows,
  valueLabel,
  empty = "Chưa có dữ liệu trong khoảng này.",
}: {
  rows: Array<{ key: string; label: React.ReactNode; value: number; href?: string; sub?: React.ReactNode }>;
  valueLabel: string;
  empty?: string;
}) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="flex flex-col">
      <div className="flex justify-between px-1 pb-2 text-xs font-medium text-muted-foreground">
        <span>&nbsp;</span>
        <span>{valueLabel}</span>
      </div>
      <ul className="flex flex-col gap-1">
        {rows.map((r) => {
          const inner = (
            <>
              <span
                aria-hidden
                className="absolute inset-y-0.5 left-0 rounded-lg bg-chart-1/12"
                style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }}
              />
              <span className="relative min-w-0 truncate">
                {r.label}
                {r.sub ? <span className="ml-2 text-xs text-muted-foreground">{r.sub}</span> : null}
              </span>
              <span className="relative font-mono tabular">{formatNumber(r.value)}</span>
            </>
          );
          return (
            <li key={r.key}>
              {r.href ? (
                <Link
                  href={r.href}
                  className="relative flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-muted"
                >
                  {inner}
                </Link>
              ) : (
                <div className="relative flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm">
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Phễu chuyển đổi: thanh ngang + tỉ lệ so với bước trước và bước đầu. */
export function Funnel({ steps }: { steps: Array<{ key: string; label: string; value: number }> }) {
  const top = Math.max(1, steps[0]?.value ?? 1);
  return (
    <ol className="flex flex-col gap-3">
      {steps.map((s, i) => {
        const prev = i > 0 ? steps[i - 1].value : null;
        const stepRate = prev ? s.value / prev : null;
        return (
          <li key={s.key} className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">
                <span className="mr-2 font-mono text-xs text-muted-foreground">{i + 1}</span>
                {s.label}
              </span>
              <span className="flex items-baseline gap-3">
                <span className="font-mono font-semibold tabular">{formatNumber(s.value)}</span>
                <span className="w-24 text-right text-xs text-muted-foreground">
                  {i === 0 ? "100%" : `${formatPercent(s.value / top)} tổng`}
                </span>
              </span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div
                className="h-full rounded-full bg-chart-1"
                style={{ width: `${Math.max(1, (s.value / top) * 100)}%` }}
              />
            </div>
            {stepRate !== null ? (
              <span className="text-xs text-muted-foreground">
                {formatPercent(stepRate)} từ bước trước
                {prev && prev > s.value ? ` · rơi ${formatNumber(prev - s.value)}` : ""}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

export function TabLinks({
  items,
  active,
  className,
}: {
  items: Array<{ key: string; label: string; href: string }>;
  active: string;
  className?: string;
}) {
  return (
    <nav
      aria-label="Chọn chiều dữ liệu"
      className={cn("inline-flex flex-wrap gap-1 rounded-4xl bg-muted p-1", className)}
    >
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          scroll={false}
          aria-current={active === it.key ? "page" : undefined}
          className={cn(
            "flex h-8 items-center rounded-4xl px-3 text-sm font-medium text-muted-foreground",
            active === it.key && "bg-background text-foreground shadow-sm",
          )}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}
