"use client";

import * as React from "react";
import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export type TrendPoint = { date: string; values: number[] };
export type TrendSeries = { name: string };

/**
 * Biểu đồ đường nhiều chuỗi (cùng đơn vị, một trục).
 * Màu đã kiểm tra bằng validator dataviz: sáng #d6303c/#2f6fd6, tối #e8505a/#5288e6.
 */
const COLORS = ["var(--s1)", "var(--s2)"];

export function TrendChart({
  series,
  points,
  height = 220,
}: {
  series: TrendSeries[];
  points: TrendPoint[];
  height?: number;
}) {
  const [hover, setHover] = React.useState<number | null>(null);
  const [table, setTable] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(640);
  React.useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  const pad = { l: 36, r: 64, t: 12, b: 26 };
  const w = width - pad.l - pad.r;
  const h = height - pad.t - pad.b;
  const max = Math.max(1, ...points.flatMap((p) => p.values));
  const niceMax = (() => {
    const pow = 10 ** Math.floor(Math.log10(max));
    const n = Math.ceil(max / pow);
    return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
  })();
  const x = (i: number) => pad.l + (points.length <= 1 ? w / 2 : (i / (points.length - 1)) * w);
  const y = (v: number) => pad.t + h - (v / niceMax) * h;
  const ticks = [0, niceMax / 2, niceMax];
  const last = points.length - 1;

  return (
    <div
      className="flex flex-col gap-3 [--s1:#d6303c] [--s2:#2f6fd6] dark:[--s1:#e8505a] dark:[--s2:#5288e6]"
      style={{} as React.CSSProperties}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ul className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground" aria-label="Chú giải">
          {series.map((s, i) => (
            <li key={s.name} className="flex items-center gap-2">
              <span aria-hidden className="inline-block h-0.5 w-4 rounded-full" style={{ background: COLORS[i] }} />
              {s.name}
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setTable((t) => !t)}
          className="rounded-4xl px-3 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          {table ? "Xem biểu đồ" : "Xem dạng bảng"}
        </button>
      </div>
      {table ? (
        <div className="max-h-64 overflow-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Ngày</th>
                {series.map((s) => (
                  <th key={s.name} className="px-3 py-2 text-right font-semibold">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.date} className="border-t">
                  <td className="px-3 py-1.5">{formatDate(p.date)}</td>
                  {p.values.map((v, i) => (
                    <td key={i} className="px-3 py-1.5 text-right font-mono tabular">
                      {formatNumber(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={ref} className="relative w-full">
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={`Biểu đồ ${series.map((s) => s.name).join(" và ")} theo ngày`}
            className="block overflow-visible"
            onMouseLeave={() => setHover(null)}
            onMouseMove={(e) => {
              const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
              const px = e.clientX - rect.left - pad.l;
              const i = Math.round((px / w) * (points.length - 1));
              setHover(i >= 0 && i < points.length ? i : null);
            }}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={pad.l + w} y1={y(t)} y2={y(t)} className="stroke-border" strokeWidth={1} />
                <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px]">
                  {formatNumber(t)}
                </text>
              </g>
            ))}
            {points.length > 0
              ? [0, Math.floor(last / 2), last].map((i) => (
                  <text
                    key={i}
                    x={x(i)}
                    y={height - 6}
                    textAnchor={i === 0 ? "start" : i === last ? "end" : "middle"}
                    className="fill-muted-foreground text-[11px]"
                  >
                    {formatDate(points[i].date).slice(0, 5)}
                  </text>
                ))
              : null}
            {series.map((s, si) => (
              <polyline
                key={s.name}
                fill="none"
                stroke={COLORS[si]}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                points={points.map((p, i) => `${x(i)},${y(p.values[si] ?? 0)}`).join(" ")}
              />
            ))}
            {points.length
              ? series.map((s, si) => (
                  <text
                    key={s.name}
                    x={x(last) + 8}
                    y={y(points[last].values[si] ?? 0) + (si === 0 ? -6 : 10)}
                    className="fill-foreground text-[11px] font-semibold"
                  >
                    {formatNumber(points[last].values[si] ?? 0)}
                  </text>
                ))
              : null}
            {hover !== null && points[hover] ? (
              <g>
                <line
                  x1={x(hover)}
                  x2={x(hover)}
                  y1={pad.t}
                  y2={pad.t + h}
                  className="stroke-muted-foreground/50"
                  strokeDasharray="3 3"
                />
                {series.map((s, si) => (
                  <circle
                    key={s.name}
                    cx={x(hover)}
                    cy={y(points[hover].values[si] ?? 0)}
                    r={4.5}
                    fill={COLORS[si]}
                    className="stroke-card"
                    strokeWidth={2}
                  />
                ))}
              </g>
            ) : null}
          </svg>
          {hover !== null && points[hover] ? (
            <div
              className={cn(
                "pointer-events-none absolute top-1 z-10 rounded-xl border bg-popover px-3 py-2 text-xs shadow-lg",
                x(hover) > width / 2 ? "-translate-x-[calc(100%+12px)]" : "translate-x-3",
              )}
              style={{ left: x(hover) }}
            >
              <p className="mb-1 font-semibold">{formatDate(points[hover].date)}</p>
              {series.map((s, si) => (
                <p key={s.name} className="flex items-center gap-2 text-muted-foreground">
                  <span aria-hidden className="inline-block size-2 rounded-full" style={{ background: COLORS[si] }} />
                  {s.name}:{" "}
                  <span className="font-mono font-semibold text-foreground">
                    {formatNumber(points[hover].values[si] ?? 0)}
                  </span>
                </p>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
