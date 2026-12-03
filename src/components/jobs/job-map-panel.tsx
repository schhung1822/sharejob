"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowExpand01Icon,
  ArrowRight01Icon,
  FireIcon,
  Globe02Icon,
  Location01Icon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Icon } from "@/components/icon";
import { NavLink } from "@/components/nav-link";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  JOB_GROUPS,
  JOB_GROUP_OTHER_LABEL,
  REGION_LABELS,
  jobGroupColor,
  jobHref,
  jobsHref,
  mapJobsResultSchema,
  type JobGroupKey,
  type MapJob,
  type MapJobsResult,
  type ProvinceStat,
  type Region,
} from "@/lib/jobboard";
import { PROVINCE_GEO, hasProvinceGeo } from "@/lib/vn-geo";
import { JobMap } from "./job-map";
import { JobStreetMap, type MapTiles } from "./job-street-map";
import { computeMapBreaks } from "./map-scale";
import { NativeSelect } from "./native-select";

type Mode = "area" | "country";
type Status = "ready" | "loading" | "error";

const REGIONS: Region[] = ["NORTH", "CENTRAL", "SOUTH"];
const REGION_TABS: Array<{ value: Region | "ALL"; label: string }> = [
  { value: "ALL", label: "Cả nước" },
  ...REGIONS.map((r) => ({ value: r, label: REGION_LABELS[r] })),
];
const LIST_LIMIT = 40;
const STREET_MAP_KEY = "sj_street_map";
const TOP_ROWS = 8;
const segment =
  "min-w-0 flex-1 rounded-4xl! px-2.5 text-[13px] text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm sm:text-sm";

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
  compact = false,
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
  /** Dưới 768px chỉ hiện nút "Xem tất cả việc làm" (dùng trong hộp thoại bản đồ lớn, nơi bản đồ cần chỗ) */
  compact?: boolean;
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
      <div className={cn("flex-col gap-3 border-b p-4", compact ? "hidden md:flex" : "flex")}>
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

      <div className={cn("min-h-0 flex-1 flex-col", compact ? "hidden md:flex" : "flex")}>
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

      <div className={cn("p-3", compact ? "md:border-t" : "border-t")}>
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

/**
 * Khối bản đồ việc làm ở trang chủ. Mặc định là bản đồ đường phố của một tỉnh/thành với chấm việc làm;
 * chuyển sang "Cả nước" để xem phân bổ theo 34 tỉnh/thành.
 */
export function JobMapPanel({
  stats,
  totals,
  initial,
  tiles,
  askBeforeLoad = false,
  area,
  selected,
  onSelect,
  className,
}: {
  stats: ProvinceStat[];
  totals: { jobs: number; companies: number; provinces: number };
  /** Dữ liệu chấm của tỉnh mở sẵn (render cùng trang) */
  initial: MapJobsResult;
  tiles: MapTiles;
  /** true = bản đồ đường phố (ảnh nền bên thứ ba) chỉ tải sau khi người xem bấm nút; mở sẵn bản đồ Cả nước */
  askBeforeLoad?: boolean;
  /** Tỉnh đang xem trên bản đồ đường phố */
  area: string;
  /** Tỉnh đang chọn chung với ô tìm kiếm */
  selected: string | null;
  onSelect: (slug: string | null) => void;
  className?: string;
}) {
  const [mode, setMode] = React.useState<Mode>(askBeforeLoad ? "country" : "area");
  // Lựa chọn "hiện bản đồ đường phố" được nhớ trên thiết bị; trình duyệt chặn lưu trữ thì hỏi lại mỗi lần
  const [allowed, setAllowed] = React.useState(!askBeforeLoad);
  React.useEffect(() => {
    if (!askBeforeLoad) return;
    try {
      if (localStorage.getItem(STREET_MAP_KEY) === "1") {
        setAllowed(true);
        setMode("area");
      }
    } catch {
      /* không đọc được lưu trữ: giữ trạng thái hỏi lại */
    }
  }, [askBeforeLoad]);
  const allow = () => {
    setAllowed(true);
    try {
      localStorage.setItem(STREET_MAP_KEY, "1");
    } catch {
      /* bỏ qua */
    }
  };
  const [region, setRegion] = React.useState<Region | "ALL">("ALL");
  const [expanded, setExpanded] = React.useState(false);
  const [big, setBig] = React.useState(false);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [groups, setGroups] = React.useState<ReadonlySet<JobGroupKey> | null>(null);
  const [data, setData] = React.useState(initial);
  const [status, setStatus] = React.useState<Status>("ready");
  const [attempt, setAttempt] = React.useState(0);
  const cache = React.useRef(new Map<string, MapJobsResult>([[initial.province, initial]]));
  const headingRef = React.useRef<HTMLHeadingElement>(null);

  React.useEffect(() => {
    const hit = cache.current.get(area);
    if (hit) {
      setData(hit);
      setStatus("ready");
      return;
    }
    const ctrl = new AbortController();
    setStatus("loading");
    fetch(`/api/viec-lam/ban-do?tinh=${encodeURIComponent(area)}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((json: unknown) => {
        const parsed = mapJobsResultSchema.parse(json);
        cache.current.set(area, parsed);
        setData(parsed);
        setStatus("ready");
      })
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setStatus("error");
      });
    return () => ctrl.abort();
  }, [area, attempt]);

  // Đổi khu vực → bỏ chấm đang chọn và bộ lọc nhóm của khu vực cũ
  React.useEffect(() => {
    setActiveId(null);
    setGroups(null);
  }, [area]);

  const mapped = React.useMemo(() => stats.filter((s) => !s.isRemote), [stats]);
  const areaStat = stats.find((s) => s.slug === area);
  const areaName = areaStat?.name ?? area;
  const geo = PROVINCE_GEO[area];
  const jobs: MapJob[] = status === "ready" && data.province === area ? data.jobs : [];
  const areaOptions = mapped.filter((s) => hasProvinceGeo(s.slug));

  const max = Math.max(0, ...mapped.map((s) => s.count));
  const breaks = React.useMemo(() => computeMapBreaks(max), [max]);
  const ranked = React.useMemo(
    () =>
      mapped
        .filter((s) => region === "ALL" || s.region === region)
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "vi")),
    [mapped, region],
  );
  const regionTotal = ranked.reduce((sum, s) => sum + s.count, 0);
  const rows = expanded ? ranked : ranked.slice(0, TOP_ROWS);
  const current = selected ? stats.find((s) => s.slug === selected) : undefined;
  const remote = stats.find((s) => s.isRemote && s.count > 0);

  const toggleGroup = (key: JobGroupKey) =>
    setGroups((prev) => {
      const next = new Set(prev ?? []);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next.size ? next : null;
    });

  const listProps = {
    name: areaName,
    slug: area,
    data: data.province === area ? data : { province: area, total: areaStat?.count ?? 0, jobs: [] },
    status,
    groups,
    onToggleGroup: toggleGroup,
    onResetGroups: () => setGroups(null),
    activeId,
    onActive: setActiveId,
    onRetry: () => setAttempt((n) => n + 1),
  };
  const activeJob = activeId ? jobs.find((j) => j.id === activeId) : undefined;
  const activeCard = activeJob ? (
    <div className="absolute top-3 right-3 z-10 flex w-64 max-w-[calc(100%-4.5rem)] flex-col gap-1.5 rounded-2xl border bg-card p-3 shadow-card-hover">
      <p className="line-clamp-2 text-sm leading-snug font-semibold">{activeJob.title}</p>
      <p className="truncate text-xs text-muted-foreground">
        {activeJob.company} · <span className="font-medium text-primary">{activeJob.salary}</span>
      </p>
      <NavLink
        href={jobHref(activeJob)}
        className="inline-flex items-center gap-1 text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        Xem việc này <Icon icon={ArrowRight01Icon} />
      </NavLink>
    </div>
  ) : null;
  const mapProps = geo
    ? { jobs, center: geo.center, zoom: geo.zoom, tiles, activeId, visibleGroups: groups, onActiveChange: setActiveId }
    : null;

  return (
    <section
      aria-labelledby="ban-do-viec-lam"
      className={cn("flex flex-col overflow-hidden rounded-3xl border bg-card shadow-card-hover", className)}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b px-4 py-3">
        <h2
          id="ban-do-viec-lam"
          ref={headingRef}
          tabIndex={-1}
          className="scroll-mt-24 text-lg font-semibold tracking-tight outline-none"
        >
          Bản đồ việc làm
        </h2>
        <ToggleGroup
          type="single"
          value={mode}
          onValueChange={(v) => v && setMode(v as Mode)}
          spacing={0}
          aria-label="Chế độ xem bản đồ"
          className="rounded-4xl bg-muted p-[3px]"
        >
          <ToggleGroupItem value="area" size="sm" className={segment}>
            <Icon icon={Location01Icon} /> Tỉnh thành
          </ToggleGroupItem>
          <ToggleGroupItem value="country" size="sm" className={segment}>
            <Icon icon={Globe02Icon} /> Cả nước
          </ToggleGroupItem>
        </ToggleGroup>
        <div className="w-full sm:ml-auto sm:w-auto">
          {mode === "area" ? (
            <label className="flex min-w-0">
              <span className="sr-only">Khu vực hiển thị trên bản đồ</span>
              <NativeSelect
                icon={Location01Icon}
                className="w-full sm:w-60"
                value={area}
                onChange={(e) => onSelect(e.target.value)}
              >
                {REGIONS.map((r) => (
                  <optgroup key={r} label={REGION_LABELS[r]}>
                    {areaOptions
                      .filter((s) => s.region === r)
                      .map((s) => (
                        <option key={s.slug} value={s.slug}>
                          {s.name} ({formatNumber(s.count)})
                        </option>
                      ))}
                  </optgroup>
                ))}
              </NativeSelect>
            </label>
          ) : (
            <ToggleGroup
              type="single"
              value={region}
              onValueChange={(v) => {
                if (!v) return;
                const next = v as Region | "ALL";
                setRegion(next);
                setExpanded(false);
                if (current && !current.isRemote && next !== "ALL" && current.region !== next) onSelect(null);
              }}
              spacing={0}
              aria-label="Chọn miền"
              className="w-full rounded-4xl bg-muted p-[3px] sm:w-fit"
            >
              {REGION_TABS.map((t) => (
                <ToggleGroupItem key={t.value} value={t.value} size="sm" className={segment}>
                  {t.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        </div>
      </div>

      {mode === "area" ? (
        <div className="grid lg:h-[32rem] lg:grid-cols-[minmax(0,1fr)_22rem]">
          {!allowed ? (
            <div className="flex h-[22rem] flex-col items-center justify-center gap-3 bg-map-sea p-6 text-center sm:h-[26rem] lg:h-auto">
              <p className="max-w-sm text-sm text-muted-foreground">
                Bản đồ đường phố dùng ảnh nền của nhà cung cấp bên ngoài. Khi bạn bật, trình duyệt của bạn kết nối tới
                máy chủ của họ và họ nhận được địa chỉ IP của bạn.
              </p>
              <Button type="button" size="lg" onClick={allow}>
                <Icon icon={Location01Icon} /> Hiện bản đồ đường phố
              </Button>
              <Link href="/bao-mat" prefetch={false} className="text-xs font-medium text-primary hover:underline">
                Xem Chính sách bảo mật
              </Link>
            </div>
          ) : mapProps ? (
            <JobStreetMap {...mapProps} className="h-[22rem] sm:h-[26rem] lg:h-auto">
              <Button
                type="button"
                size="lg"
                onClick={() => setBig(true)}
                className="absolute bottom-7 left-3 z-10 bg-foreground text-background shadow-lg hover:bg-foreground/85 sm:bottom-3"
              >
                <Icon icon={ArrowExpand01Icon} /> Mở bản đồ lớn
              </Button>
              {activeCard}
            </JobStreetMap>
          ) : (
            <p className="flex h-[22rem] items-center justify-center bg-map-sea p-6 text-center text-sm text-muted-foreground lg:h-auto">
              Khu vực này chưa có bản đồ đường phố. Bạn chuyển sang chế độ Cả nước nhé.
            </p>
          )}
          <AreaList {...listProps} className="max-h-[26rem] border-t lg:max-h-none lg:border-t-0 lg:border-l" />
        </div>
      ) : (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="bg-map-sea p-4">
            <JobMap
              stats={stats}
              breaks={breaks}
              selected={selected}
              region={region}
              onSelect={onSelect}
              legend="below"
              className="mx-auto w-full max-w-[24rem]"
            />
          </div>
          <div className="flex flex-col gap-3 border-t p-4 lg:border-t-0 lg:border-l">
            <div aria-live="polite" className="flex flex-col gap-2 rounded-2xl border bg-background/60 p-3">
              {current ? (
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="text-base font-semibold">{current.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {current.region ? REGION_LABELS[current.region] : "Không giới hạn địa điểm"}
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    <span className="tabular text-xl font-semibold text-foreground">{formatNumber(current.count)}</span>{" "}
                    việc làm đang tuyển
                  </p>
                  {current.topFields.length ? (
                    <ul className="flex flex-wrap gap-1.5">
                      {current.topFields.map((f) => (
                        <li key={f.slug}>
                          <Link
                            href={jobsHref({ province: current.slug, field: f.slug })}
                            prefetch={false}
                            className="inline-flex items-center gap-1.5 rounded-4xl border bg-card px-2.5 py-1 text-xs font-medium hover:border-primary/50 hover:text-primary"
                          >
                            {f.name} <span className="tabular text-muted-foreground">{formatNumber(f.count)}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {hasProvinceGeo(current.slug) && current.count > 0 ? (
                      <Button
                        type="button"
                        onClick={() => {
                          setMode("area");
                          // Nút này biến mất cùng chế độ Cả nước → đưa focus về tiêu đề khối bản đồ
                          headingRef.current?.focus();
                        }}
                      >
                        <Icon icon={Location01Icon} /> Xem bản đồ {current.name}
                      </Button>
                    ) : null}
                    <Button asChild variant="outline">
                      <Link href={jobsHref(current.count > 0 ? { province: current.slug } : {})}>
                        {current.count > 0 ? "Xem danh sách việc" : "Xem việc ở nơi khác"}
                      </Link>
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-base font-semibold">{region === "ALL" ? "Cả nước" : REGION_LABELS[region]}</p>
                  <p className="text-sm text-muted-foreground">
                    <span className="tabular text-xl font-semibold text-foreground">
                      {formatNumber(region === "ALL" ? totals.jobs : regionTotal)}
                    </span>{" "}
                    việc làm đang tuyển
                    {region === "ALL" ? <> · {formatNumber(totals.companies)} công ty</> : null}
                  </p>
                  <p className="text-sm text-muted-foreground">Chọn một tỉnh/thành trên bản đồ hoặc trong danh sách.</p>
                </>
              )}
            </div>
            <ol className="flex flex-col gap-0.5" aria-label="Tỉnh/thành theo số việc làm">
              {rows.map((s, i) => (
                <li key={s.slug}>
                  <button
                    type="button"
                    aria-pressed={selected === s.slug}
                    onClick={() => onSelect(selected === s.slug ? null : s.slug)}
                    className={cn(
                      "grid w-full grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-2 rounded-xl px-2 py-1.5 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50",
                      selected === s.slug && "bg-accent ring-1 ring-brand-blue/60",
                    )}
                  >
                    <span className="tabular text-xs text-muted-foreground">{i + 1}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{s.name}</span>
                      <span aria-hidden className="mt-1 block h-1 rounded-full bg-border">
                        <span
                          className="block h-1 rounded-full bg-map-4"
                          style={{ width: max ? `${Math.max(s.count ? 1.5 : 0, (s.count / max) * 100)}%` : 0 }}
                        />
                      </span>
                    </span>
                    <span className="tabular text-sm font-semibold">{formatNumber(s.count)}</span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap items-center gap-2">
              {ranked.length > TOP_ROWS ? (
                <Button type="button" variant="outline" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
                  {expanded ? "Thu gọn danh sách" : `Xem tất cả ${formatNumber(ranked.length)} tỉnh/thành`}
                </Button>
              ) : null}
              {remote ? (
                <Button asChild variant="ghost">
                  <Link href={jobsHref({ province: remote.slug })} prefetch={false}>
                    <Icon icon={Globe02Icon} /> Xem <span className="tabular">{formatNumber(remote.count)}</span> việc
                    làm từ xa
                  </Link>
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Ngoại lệ có chủ đích với quy tắc "dưới 640px dùng bottom sheet": bản đồ cần gần trọn màn hình để kéo, thu phóng */}
      <Dialog open={big} onOpenChange={setBig}>
        <DialogContent className="flex h-[92svh] w-[min(96vw,85rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none">
          <DialogHeader className="border-b px-5 py-4 pr-14">
            <DialogTitle>Bản đồ việc làm - {areaName}</DialogTitle>
            <DialogDescription>
              Kéo để di chuyển, dùng nút + - để thu phóng. Bấm một chấm để hiện việc làm đó kèm link xem chi tiết.
            </DialogDescription>
          </DialogHeader>
          <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_22rem] md:grid-rows-1">
            {big && mapProps ? (
              <JobStreetMap {...mapProps} mode="full">
                {activeCard}
              </JobStreetMap>
            ) : null}
            <AreaList {...listProps} compact className="border-t md:border-t-0 md:border-l" />
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
