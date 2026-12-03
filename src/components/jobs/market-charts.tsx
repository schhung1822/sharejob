"use client";

import * as React from "react";
import Link from "next/link";
import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { jobsHref, type MarketCount, type MarketToday } from "@/lib/jobboard";
import { niceTicks } from "./chart-scale";

const H = 228;
const PAD = { top: 26, right: 20, bottom: 30, left: 38 };

/** "2026-12-03" → "03/12" */
function shortDay(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

/**
 * Việc làm mới theo ngày trong 7 ngày gần nhất: một chuỗi số liệu nên chỉ một màu, không cần chú giải.
 * Rê chuột / chạm để xem từng ngày; bàn phím: focus vào biểu đồ rồi dùng mũi tên trái phải.
 * Mọi con số đều có trong bảng ẩn bên dưới cho trình đọc màn hình.
 */
export function DailyJobsChart({ data }: { data: MarketToday["daily"] }) {
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(520);
  const [active, setActive] = React.useState<number | null>(null);

  React.useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(240, Math.round(el.clientWidth)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const last = data.length - 1;
  const max = Math.max(...data.map((d) => d.count), 0);
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1]!;
  const innerW = width - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (last > 0 ? (innerW * i) / last : innerW / 2);
  const y = (v: number) => PAD.top + innerH - (innerH * v) / top;
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.count).toFixed(1)}`).join(" ");
  const area = `${line} L${x(last).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z`;
  // Chỉ ghi số ở điểm cao nhất và ngày gần nhất - các ngày còn lại xem ở trục, khi rê chuột hoặc trong bảng
  const peak = data.reduce((best, d, i) => (d.count > data[best]!.count ? i : best), 0);
  const labelled = new Set([peak, last]);
  const every = innerW / Math.max(1, last) < 44 ? 2 : 1;

  const pick = (clientX: number) => {
    const el = wrapRef.current;
    if (!el || last < 1) return;
    const ratio = (clientX - el.getBoundingClientRect().left - PAD.left) / innerW;
    setActive(Math.min(last, Math.max(0, Math.round(ratio * last))));
  };
  const point = active === null ? null : data[active];

  return (
    <div
      ref={wrapRef}
      role="group"
      tabIndex={0}
      aria-label="Biểu đồ việc làm mới 7 ngày gần nhất. Dùng phím mũi tên trái phải để xem từng ngày."
      className="relative rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-white/60"
      onPointerMove={(e) => pick(e.clientX)}
      onPointerDown={(e) => pick(e.clientX)}
      onPointerLeave={() => setActive(null)}
      onFocus={() => setActive((v) => v ?? last)}
      onBlur={() => setActive(null)}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        setActive((v) => Math.min(last, Math.max(0, (v ?? last) + (e.key === "ArrowLeft" ? -1 : 1))));
      }}
    >
      <svg aria-hidden width={width} height={H} viewBox={`0 0 ${width} ${H}`} className="block max-w-full">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="white" strokeOpacity={0.12} />
            <text
              x={PAD.left - 8}
              y={y(t)}
              dy="0.32em"
              textAnchor="end"
              className="fill-white/70 text-[11px] tabular-nums"
            >
              {formatNumber(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) =>
          (last - i) % every === 0 ? (
            <text
              key={d.day}
              x={x(i)}
              y={H - 8}
              textAnchor={i === last ? "end" : i === 0 ? "start" : "middle"}
              dx={i === last ? 12 : i === 0 ? -12 : 0}
              className={cn("text-[11px] tabular-nums", i === last ? "fill-white font-semibold" : "fill-white/70")}
            >
              {shortDay(d.day)}
            </text>
          ) : null,
        )}
        <path d={area} fill="var(--market-mark)" fillOpacity={0.14} />
        <path
          d={line}
          fill="none"
          stroke="var(--market-mark)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {active !== null ? (
          <line x1={x(active)} x2={x(active)} y1={PAD.top - 8} y2={y(0)} stroke="white" strokeOpacity={0.45} />
        ) : null}
        {data.map((d, i) => (
          <circle
            key={d.day}
            cx={x(i)}
            cy={y(d.count)}
            r={i === active ? 6 : 4}
            fill="var(--market-mark)"
            stroke="var(--market-ring)"
            strokeWidth={2}
          />
        ))}
        {data.map((d, i) =>
          labelled.has(i) && i !== active ? (
            <text
              key={d.day}
              x={x(i)}
              y={y(d.count) - 11}
              textAnchor={i === last ? "end" : i === 0 ? "start" : "middle"}
              dx={i === last ? 6 : i === 0 ? -6 : 0}
              className="fill-white text-xs font-semibold tabular-nums"
            >
              {formatNumber(d.count)}
            </text>
          ) : null,
        )}
      </svg>
      {point && active !== null ? (
        <div
          aria-hidden
          className="pointer-events-none absolute z-10 w-max rounded-xl bg-white px-3 py-2 text-left text-(--market-from) shadow-lg"
          style={{
            top: Math.max(0, y(point.count) - 62),
            left: Math.min(Math.max(x(active), 62), width - 62),
            transform: "translateX(-50%)",
          }}
        >
          <p className="text-base leading-tight font-semibold tabular-nums">
            {formatNumber(point.count)} <span className="text-xs font-medium">việc mới</span>
          </p>
          <p className="text-xs opacity-80">{active === last ? "Hôm nay" : formatDate(point.day)}</p>
        </div>
      ) : null}
      <div className="sr-only">
        <table>
          <caption>Số việc làm mới đăng theo ngày, 7 ngày gần nhất</caption>
          <thead>
            <tr>
              <th scope="col">Ngày</th>
              <th scope="col">Việc làm mới</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.day}>
                <th scope="row">{formatDate(d.day)}</th>
                <td>{formatNumber(d.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const DIMENSIONS = [
  { key: "field", label: "Ngành nghề" },
  { key: "province", label: "Tỉnh/thành" },
] as const;
type Dimension = (typeof DIMENSIONS)[number]["key"];

/**
 * Nhu cầu tuyển dụng: 5 ngành (hoặc 5 tỉnh/thành) đang có nhiều việc nhất.
 * Thanh ngang vì tên ngành dài; một chuỗi số liệu nên mọi thanh cùng một màu. Mỗi dòng là link tới danh sách việc đã lọc.
 */
export function DemandBars({ byField, byProvince }: { byField: MarketCount[]; byProvince: MarketCount[] }) {
  const [dimension, setDimension] = React.useState<Dimension>("field");
  const rows = dimension === "field" ? byField : byProvince;
  const max = Math.max(...rows.map((r) => r.count), 1);

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="nhu-cau-tuyen-dung" className="text-[15px] font-semibold">
          Nhu cầu tuyển dụng theo
        </h3>
        <div role="group" aria-labelledby="nhu-cau-tuyen-dung" className="flex rounded-4xl bg-white/10 p-0.5">
          {DIMENSIONS.map((d) => (
            <button
              key={d.key}
              type="button"
              aria-pressed={dimension === d.key}
              onClick={() => setDimension(d.key)}
              className={cn(
                "h-8 rounded-4xl px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-white/60",
                dimension === d.key ? "bg-white text-(--market-from)" : "text-white/85 hover:bg-white/10",
              )}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>
      {rows.length ? (
        <ol className="flex flex-1 flex-col justify-around gap-1">
          {rows.map((r) => (
            <li key={`${dimension}-${r.slug}`}>
              <Link
                href={jobsHref(dimension === "field" ? { field: r.slug } : { province: r.slug })}
                prefetch={false}
                className="group grid grid-cols-[minmax(0,10.5rem)_minmax(0,1fr)_2.5rem] items-center gap-3 rounded-lg px-1 py-1.5 outline-none hover:bg-white/8 focus-visible:ring-[3px] focus-visible:ring-white/60"
              >
                <span className="truncate text-sm text-white/90 group-hover:text-white">{r.name}</span>
                <span aria-hidden className="block h-3">
                  <span
                    className="block h-full min-w-1 rounded-r-[4px] bg-(--market-mark) group-hover:brightness-125 motion-safe:transition-[width] motion-safe:duration-500"
                    style={{ width: `${(r.count / max) * 100}%` }}
                  />
                </span>
                <span className="text-right text-sm font-semibold tabular-nums">
                  {formatNumber(r.count)}
                  <span className="sr-only"> việc làm</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-white/70">Chưa có dữ liệu.</p>
      )}
    </div>
  );
}
