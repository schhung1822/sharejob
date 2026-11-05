"use client";

import * as React from "react";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export type TrendPoint = {
  day: string;
  users: number;
  sessions: number;
  pageviews: number;
  signups: number;
  cvs: number;
};

const METRICS = [
  { key: "users", label: "Người dùng" },
  { key: "sessions", label: "Phiên" },
  { key: "pageviews", label: "Lượt xem trang" },
  { key: "signups", label: "Đăng ký" },
  { key: "cvs", label: "CV đã tạo" },
] as const;
type MetricKey = (typeof METRICS)[number]["key"];

function dd(day: string) {
  const [, m, d] = day.split("-");
  return `${d}/${m}`;
}

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

/**
 * Biểu đồ đường theo ngày: kỳ hiện tại (màu chart-1, nét liền 2px) và kỳ trước (xám, nét đứt).
 * Có crosshair + tooltip khi rê chuột, chú giải, và bảng dữ liệu thay thế.
 */
export function TrendChart({
  current,
  previous,
  currentLabel,
}: {
  current: TrendPoint[];
  previous: TrendPoint[] | null;
  currentLabel: string;
}) {
  const [metric, setMetric] = React.useState<MetricKey>("users");
  const [hover, setHover] = React.useState<number | null>(null);
  const wrap = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(800);
  React.useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => setWidth(Math.max(280, Math.floor(entries[0].contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const height = 260;
  const pad = { l: 44, r: 12, t: 12, b: 28 };
  const cur = current.map((p) => p[metric]);
  const prev = previous ? previous.map((p) => p[metric]) : null;
  const max = niceMax(Math.max(1, ...cur, ...(prev ?? [])));
  const n = current.length;
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const x = (i: number) => pad.l + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => pad.t + innerH - (v / max) * innerH;
  const path = (vals: number[]) =>
    vals
      .slice(0, n)
      .map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
      .join(" ");
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f));
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(innerW / 64))));

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = (e.currentTarget as SVGRectElement).getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i = n <= 1 ? 0 : Math.round((px / rect.width) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  const metricLabel = METRICS.find((m) => m.key === metric)?.label ?? "";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Chỉ số" className="inline-flex flex-wrap gap-1 rounded-4xl bg-muted p-1">
          {METRICS.map((m) => (
            <button
              key={m.key}
              role="tab"
              type="button"
              aria-selected={metric === m.key}
              onClick={() => setMetric(m.key)}
              className={cn(
                "h-8 rounded-4xl px-3 text-sm font-medium text-muted-foreground transition-colors",
                metric === m.key && "bg-background text-foreground shadow-sm",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-4 text-xs text-muted-foreground" aria-label="Chú giải">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-5 rounded bg-chart-1" aria-hidden />
            {currentLabel}
          </span>
          {prev ? (
            <span className="flex items-center gap-1.5">
              <span className="h-0 w-5 border-t-2 border-dashed border-muted-foreground/60" aria-hidden />
              Kỳ trước
            </span>
          ) : null}
        </div>
      </div>
      <div ref={wrap} className="relative w-full">
        <svg width={width} height={height} role="img" aria-label={`${metricLabel} theo ngày`} className="block">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} className="stroke-border" strokeWidth={1} />
              <text
                x={pad.l - 8}
                y={y(t)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-muted-foreground text-[11px] tabular"
              >
                {formatNumber(t)}
              </text>
            </g>
          ))}
          {current.map((p, i) =>
            i % labelEvery === 0 || i === n - 1 ? (
              <text
                key={p.day}
                x={x(i)}
                y={height - 8}
                textAnchor="middle"
                className="fill-muted-foreground text-[11px] tabular"
              >
                {dd(p.day)}
              </text>
            ) : null,
          )}
          {prev ? (
            <path
              d={path(prev)}
              fill="none"
              className="stroke-muted-foreground/60"
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />
          ) : null}
          <path
            d={path(cur)}
            fill="none"
            stroke="var(--chart-1)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {n === 1 ? <circle cx={x(0)} cy={y(cur[0] ?? 0)} r={4} fill="var(--chart-1)" /> : null}
          {hover !== null ? (
            <g pointerEvents="none">
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={pad.t}
                y2={pad.t + innerH}
                className="stroke-foreground/30"
                strokeWidth={1}
              />
              {prev && prev[hover] !== undefined ? (
                <circle
                  cx={x(hover)}
                  cy={y(prev[hover])}
                  r={4}
                  className="fill-muted-foreground stroke-card"
                  strokeWidth={2}
                />
              ) : null}
              <circle
                cx={x(hover)}
                cy={y(cur[hover] ?? 0)}
                r={5}
                fill="var(--chart-1)"
                className="stroke-card"
                strokeWidth={2}
              />
            </g>
          ) : null}
          <rect
            x={pad.l}
            y={pad.t}
            width={innerW}
            height={innerH}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {hover !== null && current[hover] ? (
          <div
            className="pointer-events-none absolute top-2 z-10 min-w-40 rounded-2xl border bg-popover px-3 py-2 text-xs shadow-lg"
            style={{ left: Math.min(Math.max(x(hover) + 12, 0), width - 180) }}
          >
            <p className="mb-1 font-semibold">{metricLabel}</p>
            <p className="flex justify-between gap-4">
              <span className="text-muted-foreground">{dd(current[hover].day)}</span>
              <span className="font-mono tabular">{formatNumber(cur[hover])}</span>
            </p>
            {prev && previous?.[hover] ? (
              <p className="flex justify-between gap-4">
                <span className="text-muted-foreground">{dd(previous[hover].day)} (kỳ trước)</span>
                <span className="font-mono tabular">{formatNumber(prev[hover])}</span>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Xem dạng bảng</summary>
        <div className="mt-2 max-h-72 overflow-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Ngày</th>
                {METRICS.map((m) => (
                  <th key={m.key} className="px-3 py-2 text-right font-medium">
                    {m.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {current.map((p) => (
                <tr key={p.day} className="border-t">
                  <td className="px-3 py-1.5">{dd(p.day)}</td>
                  {METRICS.map((m) => (
                    <td key={m.key} className="px-3 py-1.5 text-right font-mono tabular">
                      {formatNumber(p[m.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
