"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight01Icon, FireIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Icon } from "@/components/icon";
import { NavLink } from "@/components/nav-link";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  JOB_GROUPS,
  JOB_GROUP_OTHER_LABEL,
  jobGroupColor,
  jobHref,
  jobsHref,
  type JobGroupKey,
  type MapJobsResult,
} from "@/lib/jobboard";

type Status = "ready" | "loading" | "error";

const LIST_LIMIT = 40;

const groupLabel = (key: JobGroupKey) => JOB_GROUPS.find((g) => g.key === key)?.label ?? JOB_GROUP_OTHER_LABEL;

/** Danh sách việc làm của khu vực đang xem - cùng dữ liệu với các chấm trên bản đồ, đồng bộ chấm đang chọn. */
export function AreaList({
  name,
  slug,
  listHref,
  data,
  status,
  groups,
  onToggleGroup,
  onResetGroups,
  activeId,
  onActive,
  onRetry,
  className,
}: {
  name: string;
  slug: string;
  /** Link nút "Xem tất cả việc làm" khi cần giữ thêm bộ lọc (trang bản đồ); mặc định chỉ lọc theo tỉnh */
  listHref?: string;
  data: MapJobsResult;
  status: Status;
  groups: ReadonlySet<JobGroupKey> | null;
  onToggleGroup: (g: JobGroupKey) => void;
  onResetGroups: () => void;
  activeId: string | null;
  onActive: (id: string | null) => void;
  onRetry: () => void;
  className?: string;
}) {
  const listRef = React.useRef<HTMLUListElement>(null);
  const counts = React.useMemo(() => {
    const m = new Map<JobGroupKey, number>();
    for (const j of data.jobs) m.set(j.group, (m.get(j.group) ?? 0) + 1);
    return m;
  }, [data.jobs]);
  const present = ([...JOB_GROUPS.map((g) => g.key), "other"] as JobGroupKey[]).filter((k) => counts.has(k));
  const shown = data.jobs.filter((j) => groups === null || groups.has(j.group));

  // Chọn chấm trên bản đồ → cuộn dòng tương ứng vào tầm nhìn
  React.useEffect(() => {
    if (!activeId) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-job="${CSS.escape(activeId)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  return (
    <div className={cn("flex min-h-0 flex-col", className)} aria-busy={status === "loading"}>
      <div className="flex flex-col gap-3 border-b p-4">
        <div aria-live="polite">
          <p className="text-base font-semibold">{name}</p>
          <p className="text-sm text-muted-foreground">
            <span className="tabular text-xl font-semibold text-foreground">{formatNumber(data.total)}</span> việc làm
            đang tuyển
            {status === "ready" && data.jobs.length < data.total ? (
              <> · bản đồ hiện {formatNumber(data.jobs.length)} tin có địa chỉ</>
            ) : null}
          </p>
        </div>
        {present.length > 1 ? (
          <div role="group" aria-label="Lọc chấm theo nhóm ngành" className="flex flex-wrap gap-1.5">
            {present.map((key) => {
              const on = groups === null || groups.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={groups !== null && groups.has(key)}
                  onClick={() => onToggleGroup(key)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-4xl border px-2.5 text-xs font-medium outline-none transition-colors hover:border-primary/50 focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    on ? "bg-card" : "bg-muted text-muted-foreground",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn("size-2.5 rounded-full", !on && "opacity-30")}
                    style={{ background: jobGroupColor(key) }}
                  />
                  {groupLabel(key)}
                  <span className="tabular text-muted-foreground">{formatNumber(counts.get(key) ?? 0)}</span>
                </button>
              );
            })}
            {groups !== null ? (
              <button
                type="button"
                onClick={onResetGroups}
                className="h-7 rounded-4xl px-2 text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                Hiện tất cả
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        {status === "loading" ? (
          <div role="status" className="flex flex-1 flex-col gap-2 p-4">
            <span className="sr-only">Đang tải việc làm</span>
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : status === "error" ? (
          <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-sm text-muted-foreground">Chưa tải được việc làm của khu vực này. Bạn thử lại nhé.</p>
            <Button type="button" variant="outline" onClick={onRetry}>
              <Icon icon={RefreshIcon} /> Thử lại
            </Button>
          </div>
        ) : shown.length ? (
          <ul ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-2">
            {shown.slice(0, LIST_LIMIT).map((job) => (
              <li key={job.id} data-job={job.id}>
                <NavLink
                  href={jobHref(job)}
                  onMouseEnter={() => onActive(job.id)}
                  onFocus={() => onActive(job.id)}
                  className={cn(
                    "flex items-start gap-2.5 rounded-xl px-2 py-2 outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    activeId === job.id && "bg-accent ring-1 ring-brand-blue/60",
                  )}
                >
                  <span
                    aria-hidden
                    className="mt-1.5 size-2.5 shrink-0 rounded-full"
                    style={{ background: jobGroupColor(job.group) }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start gap-1.5">
                      <span className="line-clamp-2 text-sm leading-snug font-medium">{job.title}</span>
                      {job.hot ? (
                        <Badge className="mt-0.5 bg-warning/20 text-warning-foreground">
                          <Icon icon={FireIcon} /> Gấp
                        </Badge>
                      ) : null}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {job.company} · <span className="font-medium text-primary">{job.salary}</span>
                    </span>
                  </span>
                </NavLink>
              </li>
            ))}
            {shown.length > LIST_LIMIT ? (
              <li className="px-2 py-2 text-xs text-muted-foreground">
                Còn {formatNumber(shown.length - LIST_LIMIT)} việc khác - xem đầy đủ ở trang danh sách.
              </li>
            ) : null}
          </ul>
        ) : (
          <p className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
            {data.total === 0
              ? "Chưa có việc làm tại đây."
              : data.jobs.length === 0
                ? "Các việc ở đây chưa có địa chỉ để hiện trên bản đồ. Bạn xem ở trang danh sách nhé."
                : "Không có việc thuộc nhóm ngành đang chọn."}
          </p>
        )}
      </div>

      <div className="border-t p-3">
        <Button asChild className="w-full" size="lg">
          <Link href={listHref ?? jobsHref(data.total > 0 ? { province: slug } : {})}>
            {data.total > 0 ? `Xem tất cả việc làm tại ${name}` : "Xem việc ở nơi khác"}{" "}
            <Icon icon={ArrowRight01Icon} />
          </Link>
        </Button>
      </div>
    </div>
  );
}
