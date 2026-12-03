"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { jobsHref, type FieldOption, type MapJobsResult, type ProvinceStat } from "@/lib/jobboard";
import { hasProvinceGeo } from "@/lib/vn-geo";
import { fieldIcon } from "./field-icon";
import { JobMapPanel } from "./job-map-panel";
import { JobSearchForm } from "./job-search-form";
import type { MapTiles } from "./job-street-map";

const FIELD_ROWS = 9;
/**
 * Hiện dần từ dưới lên khi mở trang; các phần tử nối tiếp nhau bằng delay-*.
 * fill-mode-backwards: ẩn trong lúc chờ tới lượt, chạy xong thì không để lại transform nào trên phần tử.
 */
const ENTER = "animate-in duration-700 fill-mode-backwards fade-in slide-in-from-bottom-4 motion-reduce:animate-none";

/** Cột ngành nghề cạnh bản đồ (chỉ hiện ở màn hình rộng; bên dưới trang có lưới ngành đầy đủ). */
function FieldMenu({ fields, className }: { fields: Array<FieldOption & { count: number }>; className?: string }) {
  const rows = fields.filter((f) => f.count > 0).slice(0, FIELD_ROWS);
  if (!rows.length) return null;
  return (
    <nav
      aria-label="Ngành nghề"
      className={cn("flex-col overflow-hidden rounded-3xl border bg-card shadow-card-hover", className)}
    >
      <p className="border-b px-4 py-3.5 text-lg font-semibold tracking-tight">Ngành nghề</p>
      <ul className="flex flex-1 flex-col p-2">
        {rows.map((f) => (
          <li key={f.slug}>
            <Link
              href={jobsHref({ field: f.slug })}
              prefetch={false}
              className="group flex items-center gap-2.5 rounded-xl px-2 py-2 text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon icon={fieldIcon(f.slug)} />
              </span>
              <span className="min-w-0 flex-1 truncate font-medium group-hover:text-primary">{f.name}</span>
              <span className="tabular text-xs text-muted-foreground">{formatNumber(f.count)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href={jobsHref({})}
        prefetch={false}
        className="flex items-center justify-between border-t px-4 py-3 text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        Xem tất cả việc làm <Icon icon={ArrowRight01Icon} />
      </Link>
    </nav>
  );
}

/**
 * Phần đầu trang chủ: dải màu thương hiệu với ô tìm việc, bên dưới là cột ngành nghề và khối bản đồ việc làm.
 * Chọn tỉnh ở ô tìm kiếm, trên bản đồ cả nước hay ở ô khu vực đều đồng bộ với nhau.
 */
export function HomeTop({
  stats,
  fields,
  fieldStats,
  totals,
  initialMap,
  tiles,
  askBeforeLoad,
}: {
  stats: ProvinceStat[];
  /** Ngành cho ô tìm kiếm */
  fields: FieldOption[];
  fieldStats: Array<FieldOption & { count: number }>;
  totals: { jobs: number; companies: number; provinces: number };
  initialMap: MapJobsResult;
  tiles: MapTiles;
  askBeforeLoad: boolean;
}) {
  const [selected, setSelected] = React.useState<string | null>(null);
  const [area, setArea] = React.useState(initialMap.province);
  const select = (slug: string | null) => {
    setSelected(slug);
    if (slug && hasProvinceGeo(slug)) setArea(slug);
  };

  return (
    <>
      <section aria-labelledby="hero-title" className="bg-brand-gradient relative isolate overflow-hidden text-white">
        <div aria-hidden className="hero-glow absolute inset-0 -z-10" />
        <div className="mx-auto flex max-w-page flex-col items-center gap-4 px-4 pt-9 pb-28 text-center md:gap-5 md:pt-14 md:pb-36">
          <p className={cn(ENTER, "w-fit rounded-4xl bg-black/15 px-3 py-1 text-sm font-medium")}>
            <span aria-hidden className="mr-2 inline-block size-2 rounded-full bg-white align-middle" />
            <span className="tabular">{formatNumber(totals.jobs)}</span> việc làm đang tuyển ·{" "}
            <span className="tabular whitespace-nowrap">{formatNumber(totals.provinces)} tỉnh/thành</span>
          </p>
          <h1
            id="hero-title"
            className={cn(ENTER, "text-3xl font-semibold tracking-tight text-balance delay-100 md:text-5xl")}
          >
            Tìm việc làm trên khắp Việt Nam
          </h1>
          <p className={cn(ENTER, "max-w-2xl text-[15px] text-pretty text-white/90 delay-200 md:text-base")}>
            Xem nơi nào đang tuyển trên bản đồ, lọc theo ngành và mức lương, rồi tạo CV khớp đúng vị trí bạn chọn.
          </p>
          <div className={cn(ENTER, "w-full max-w-4xl text-left text-foreground delay-300")}>
            <JobSearchForm
              provinces={stats}
              fields={fields}
              province={selected}
              onProvinceChange={select}
              className="border-transparent bg-card shadow-card-hover"
            />
          </div>
        </div>
      </section>

      <div
        className={cn(
          ENTER,
          "relative z-10 mx-auto -mt-20 grid w-full max-w-page grid-cols-[minmax(0,1fr)] gap-4 px-3 delay-300 md:-mt-24 md:px-4 xl:grid-cols-[18rem_minmax(0,1fr)]",
        )}
      >
        <FieldMenu fields={fieldStats} className="hidden xl:flex" />
        <JobMapPanel
          stats={stats}
          totals={totals}
          initial={initialMap}
          tiles={tiles}
          askBeforeLoad={askBeforeLoad}
          area={area}
          selected={selected}
          onSelect={select}
        />
      </div>
    </>
  );
}
