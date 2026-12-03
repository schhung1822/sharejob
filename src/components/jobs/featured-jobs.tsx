"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { REGION_LABELS, jobsHref, type JobSummary, type Region } from "@/lib/jobboard";
import { JobCard } from "./job-card";

const PAGE_SIZE = 9;
const REGIONS: Region[] = ["NORTH", "CENTRAL", "SOUTH"];

type Chip = { key: string; label: string; match: (job: JobSummary) => boolean };

/** Việc làm nổi bật: lọc nhanh theo nơi làm việc và lật trang ngay tại chỗ (không tải lại trang). */
export function FeaturedJobs({ jobs }: { jobs: JobSummary[] }) {
  const chips = React.useMemo<Chip[]>(() => {
    const byProvince = new Map<string, { name: string; count: number }>();
    for (const job of jobs)
      for (const p of job.provinces) {
        if (p.isRemote) continue;
        const entry = byProvince.get(p.slug) ?? { name: p.name, count: 0 };
        entry.count++;
        byProvince.set(p.slug, entry);
      }
    const top = [...byProvince.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 3);
    return [
      { key: "all", label: "Tất cả", match: () => true },
      ...top.map(([slug, p]) => ({
        key: slug,
        label: p.name,
        match: (job: JobSummary) => job.provinces.some((x) => x.slug === slug),
      })),
      ...REGIONS.map((r) => ({
        key: r,
        label: REGION_LABELS[r],
        match: (job: JobSummary) => job.provinces.some((x) => x.region === r),
      })),
    ];
  }, [jobs]);

  const [chip, setChip] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const active = chips.find((c) => c.key === chip) ?? chips[0]!;
  const found = jobs.filter(active.match);
  const pageCount = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const shown = found.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <section aria-labelledby="viec-noi-bat" className="reveal flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div className="flex flex-col gap-1">
          <h2 id="viec-noi-bat" className="text-2xl font-semibold tracking-tight">
            Việc làm nổi bật
          </h2>
          <p className="text-[15px] text-muted-foreground">Vị trí được nhà tuyển dụng ưu tiên tìm người.</p>
        </div>
        <Link
          href={jobsHref({})}
          prefetch={false}
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          Xem tất cả việc làm <Icon icon={ArrowRight01Icon} />
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Lọc theo nơi làm việc" className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={c.key === active.key}
              onClick={() => {
                setChip(c.key);
                setPage(1);
              }}
              className={cn(
                "h-9 rounded-4xl border px-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                c.key === active.key
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground",
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
        {pageCount > 1 ? (
          <div className="ml-auto flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Trang trước"
              disabled={current <= 1}
              onClick={() => setPage(current - 1)}
            >
              <Icon icon={ArrowLeft01Icon} />
            </Button>
            <span className="tabular text-sm text-muted-foreground" aria-live="polite">
              <span className="sr-only">
                Trang {formatNumber(current)} trên {formatNumber(pageCount)}
              </span>
              <span aria-hidden>
                {formatNumber(current)} / {formatNumber(pageCount)}
              </span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Trang sau"
              disabled={current >= pageCount}
              onClick={() => setPage(current + 1)}
            >
              <Icon icon={ArrowRight01Icon} />
            </Button>
          </div>
        ) : null}
      </div>

      {shown.length ? (
        <div
          key={`${active.key}-${current}`}
          className="grid animate-in gap-3 duration-500 fade-in slide-in-from-bottom-3 motion-reduce:animate-none md:grid-cols-2 xl:grid-cols-3"
        >
          {shown.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
          Chưa có việc nổi bật ở khu vực này. Bạn chọn khu vực khác nhé.
        </p>
      )}
    </section>
  );
}
