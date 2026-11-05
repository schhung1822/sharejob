"use client";

import * as React from "react";
import { formatCurrency, formatNumber } from "@/lib/format";

type Point = { date: string; label: string; cost: number; calls: number };

/**
 * Biểu đồ cột chi phí AI theo ngày - một chuỗi, một màu (không cần chú thích).
 * Cột mảnh bo 4px ở đầu dữ liệu, khe 2px, tooltip khi rê/focus, có bảng số liệu thay thế.
 */
export function CostChart({ data }: { data: Point[] }) {
  const [hover, setHover] = React.useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.cost));
  const total = data.reduce((s, d) => s + d.cost, 0);
  const h = hover !== null ? data[hover] : null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-muted-foreground">
          Tổng 30 ngày: <strong className="font-mono text-foreground">{formatCurrency(total)}</strong>
        </span>
        <span className="min-h-5 font-mono text-xs text-muted-foreground" aria-live="polite">
          {h
            ? `${h.label} · ${formatCurrency(h.cost)} · ${formatNumber(h.calls)} lượt`
            : `Cao nhất ${formatCurrency(max === 1 && total === 0 ? 0 : max)}`}
        </span>
      </div>
      {total === 0 ? (
        <p className="rounded-xl bg-muted px-3 py-2 text-[13px] text-muted-foreground">
          Chưa phát sinh chi phí. Nếu đã có lượt gọi, kiểm tra bảng giá của nhà cung cấp (đang là 0 ₫).
        </p>
      ) : null}
      <div className="relative h-44 border-b border-border">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border/70"
          aria-hidden
        />
        <div
          className="absolute inset-0 flex items-end gap-[2px]"
          role="img"
          aria-label="Chi phí AI theo ngày trong 30 ngày gần nhất"
        >
          {data.map((d, i) => (
            <button
              key={d.date}
              type="button"
              className="group relative flex h-full min-w-0 flex-1 items-end focus:outline-none"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={`${d.label}: ${formatCurrency(d.cost)}, ${d.calls} lượt gọi`}
            >
              <span
                className={`w-full rounded-t-[4px] transition-colors ${hover === i ? "bg-primary" : "bg-primary/70"} group-focus-visible:ring-2 group-focus-visible:ring-ring`}
                style={{ height: d.cost > 0 ? `${Math.max(2, (d.cost / max) * 100)}%` : "0%" }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="flex justify-between font-mono text-[11px] text-muted-foreground" aria-hidden>
        <span>{data[0]?.label}</span>
        <span>{data[Math.floor(data.length / 2)]?.label}</span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-[13px] font-medium text-muted-foreground">Xem dạng bảng</summary>
        <div className="mt-2 max-h-64 overflow-auto rounded-xl border">
          <table className="w-full text-[13px]">
            <thead className="bg-muted text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-semibold">Ngày</th>
                <th className="px-3 py-2 text-right font-semibold">Lượt gọi</th>
                <th className="px-3 py-2 text-right font-semibold">Chi phí</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.date} className="border-t">
                  <td className="px-3 py-1.5 font-mono">{d.label}</td>
                  <td className="px-3 py-1.5 text-right font-mono">{formatNumber(d.calls)}</td>
                  <td className="px-3 py-1.5 text-right font-mono">{formatCurrency(d.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
