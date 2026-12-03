"use client";

import * as React from "react";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProvinceStat, Region } from "@/lib/jobboard";
import { mapClass, mapLegendLabels, pickSpacedLabels } from "./map-scale";
import { VN_MAP_ISLANDS, VN_MAP_SHAPES, VN_MAP_SIZE } from "./vn-map-data";

const { width: W, height: H } = VN_MAP_SIZE;
const pct = (v: number, total: number) => `${(v / total) * 100}%`;
const EMPTY_SWATCH: React.CSSProperties = {
  background: "repeating-linear-gradient(45deg, var(--map-hatch) 0 1.5px, var(--map-0) 1.5px 4px)",
};

type Hover = { slug: string; x: number; y: number; flip: boolean };

/**
 * Bản đồ phân bổ việc làm theo tỉnh/thành: 1 sắc xanh lá, càng nhiều việc càng đậm.
 * Bản đồ chỉ là lớp nhìn nhanh - mọi con số đều có trong danh sách bên cạnh (bàn phím, trình đọc màn hình dùng danh sách).
 */
export function JobMap({
  stats,
  breaks,
  selected,
  region,
  onSelect,
  legend: legendPlacement = "auto",
  className,
}: {
  stats: ProvinceStat[];
  breaks: number[];
  selected: string | null;
  region: Region | "ALL";
  onSelect: (slug: string | null) => void;
  /** "auto": chú giải nổi góc phải từ 640px, dưới bản đồ khi hẹp hơn. "below": luôn nằm dưới (khung bản đồ hẹp). */
  legend?: "auto" | "below";
  className?: string;
}) {
  const wrapRef = React.useRef<HTMLDivElement>(null);
  // Hoạ tiết gạch chéo cho tỉnh chưa có việc: phân biệt với lớp nhạt nhất mà không dựa vào sắc màu
  const hatchId = `map-empty-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const fillOf = (count: number) => {
    const cls = mapClass(count, breaks);
    return cls === 0 ? `url(#${hatchId})` : `var(--map-${cls})`;
  };
  const [hover, setHover] = React.useState<Hover | null>(null);
  const bySlug = React.useMemo(() => new Map(stats.map((s) => [s.slug, s])), [stats]);
  const inRegion = React.useCallback(
    (slug: string) => region === "ALL" || bySlug.get(slug)?.region === region,
    [region, bySlug],
  );

  const labels = React.useMemo(
    () =>
      pickSpacedLabels(
        VN_MAP_SHAPES.filter((s) => inRegion(s.slug)).map((s) => ({
          slug: s.slug,
          x: s.cx,
          y: s.cy,
          value: bySlug.get(s.slug)?.count ?? 0,
        })),
        46,
        7,
      ),
    [bySlug, inRegion],
  );

  const hovered = hover ? bySlug.get(hover.slug) : undefined;
  const hoveredShape = hover ? VN_MAP_SHAPES.find((s) => s.slug === hover.slug) : undefined;
  const selectedShape = selected ? VN_MAP_SHAPES.find((s) => s.slug === selected) : undefined;
  const legend = mapLegendLabels(breaks, formatNumber);

  return (
    <figure className={cn("m-0", className)}>
      <div ref={wrapRef} className="relative w-full select-none" style={{ aspectRatio: `${W} / ${H}` }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="absolute inset-0 size-full overflow-visible"
          role="img"
          aria-label="Bản đồ Việt Nam tô màu theo số việc làm của từng tỉnh/thành. Danh sách bên cạnh có cùng số liệu."
        >
          <defs>
            <pattern id={hatchId} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width={5} height={5} fill="var(--map-0)" />
              <line x1={0} y1={0} x2={0} y2={5} stroke="var(--map-hatch)" strokeWidth={1.6} />
            </pattern>
          </defs>
          <g style={{ filter: "drop-shadow(var(--map-land-shadow))" }}>
            {VN_MAP_SHAPES.map((shape) => {
              const stat = bySlug.get(shape.slug);
              const active = inRegion(shape.slug);
              return (
                <path
                  key={shape.slug}
                  d={shape.d}
                  fill={fillOf(stat?.count ?? 0)}
                  stroke="var(--map-stroke)"
                  strokeWidth={0.8}
                  strokeLinejoin="round"
                  opacity={active ? 1 : 0.3}
                  className={cn("transition-opacity duration-200", stat && "cursor-pointer")}
                  onPointerMove={(e) => {
                    if (!stat || e.pointerType === "touch") return;
                    const box = wrapRef.current?.getBoundingClientRect();
                    if (!box) return;
                    const x = e.clientX - box.left;
                    setHover({ slug: shape.slug, x, y: e.clientY - box.top, flip: x > box.width * 0.5 });
                  }}
                  onPointerLeave={() => setHover(null)}
                  onClick={() => stat && onSelect(selected === shape.slug ? null : shape.slug)}
                />
              );
            })}
          </g>
          {VN_MAP_ISLANDS.map((group) =>
            group.dots.map(([x, y], i) => (
              <circle
                key={`${group.key}-${i}`}
                cx={x}
                cy={y}
                r={2}
                fill={`var(--map-${mapClass(bySlug.get(group.province)?.count ?? 0, breaks)})`}
                stroke="var(--muted-foreground)"
                strokeWidth={0.5}
                opacity={inRegion(group.province) ? 1 : 0.3}
                pointerEvents="none"
              />
            )),
          )}
          {hoveredShape && hoveredShape.slug !== selected ? (
            <path
              d={hoveredShape.d}
              fill="none"
              stroke="var(--foreground)"
              strokeWidth={1.4}
              strokeLinejoin="round"
              pointerEvents="none"
            />
          ) : null}
          {selectedShape ? (
            <g fill="none" strokeLinejoin="round" pointerEvents="none">
              {/* Nét nền sáng bên dưới để viền xanh dương nổi trên cả tỉnh tô đậm */}
              <path d={selectedShape.d} stroke="var(--card)" strokeWidth={5} />
              <path d={selectedShape.d} stroke="var(--brand-blue)" strokeWidth={2.4} />
            </g>
          ) : null}
        </svg>

        {/* Nhãn số việc cho các điểm nóng - chọn lọc, không gắn số lên mọi tỉnh */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {labels.map((l) => (
            <span
              key={l.slug}
              className="tabular absolute -translate-x-1/2 -translate-y-1/2 rounded-4xl bg-foreground px-1.5 py-0.5 text-[11px] leading-none font-semibold text-background shadow-sm"
              style={{ left: pct(l.x, W), top: pct(l.y, H) }}
            >
              {formatNumber(l.value)}
            </span>
          ))}
          {VN_MAP_ISLANDS.map((group) => (
            <span
              key={group.key}
              className="absolute -translate-x-1/2 -translate-y-full pb-1.5 text-center text-[10px] leading-tight whitespace-nowrap text-muted-foreground"
              style={{ left: pct(group.cx, W), top: pct(group.top, H) }}
            >
              {group.name}
              {bySlug.get(group.province) ? (
                <>
                  <br />({bySlug.get(group.province)?.name})
                </>
              ) : null}
            </span>
          ))}
        </div>

        <div
          className={cn(
            "absolute top-0 right-0 hidden rounded-2xl border bg-card/90 px-3 py-2.5 text-[11px] leading-none",
            legendPlacement === "auto" && "sm:block",
          )}
        >
          <p className="mb-2 font-semibold">Số việc làm</p>
          <ul className="flex flex-col gap-1.5 text-muted-foreground">
            {legend.map((label, i) => (
              <li key={label} className="flex items-center gap-2">
                <span aria-hidden className="size-3 rounded-[4px]" style={{ background: `var(--map-${i + 1})` }} />
                <span className="tabular">{label}</span>
              </li>
            ))}
            <li className="flex items-center gap-2">
              <span aria-hidden className="size-3 rounded-[4px]" style={EMPTY_SWATCH} />
              Chưa có việc
            </li>
          </ul>
        </div>

        {hover && hovered ? (
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute z-10 w-max max-w-56 rounded-xl border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg",
              hover.flip && "-translate-x-full",
            )}
            style={{ left: hover.x + (hover.flip ? -14 : 14), top: hover.y + 14 }}
          >
            <p className="text-muted-foreground">{hovered.name}</p>
            <p className="tabular text-sm font-semibold">{formatNumber(hovered.count)} việc làm</p>
            {hovered.topFields[0] ? (
              <p className="mt-0.5 text-muted-foreground">Tuyển nhiều: {hovered.topFields[0].name}</p>
            ) : null}
          </div>
        ) : null}
      </div>
      {/* Màn hình hẹp: chú giải nằm dưới bản đồ để không che quần đảo */}
      <ul
        aria-label="Chú giải số việc làm"
        className={cn(
          "mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] leading-none text-muted-foreground",
          legendPlacement === "auto" && "sm:hidden",
        )}
      >
        {legend.map((label, i) => (
          <li key={label} className="flex items-center gap-1.5">
            <span aria-hidden className="size-3 rounded-[4px]" style={{ background: `var(--map-${i + 1})` }} />
            <span className="tabular">{label}</span>
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-[4px]" style={EMPTY_SWATCH} />
          Chưa có việc
        </li>
      </ul>
      <figcaption className="sr-only">
        Bản đồ phân bổ việc làm theo tỉnh/thành. Dùng danh sách tỉnh/thành để xem số việc làm và chọn khu vực.
      </figcaption>
    </figure>
  );
}
