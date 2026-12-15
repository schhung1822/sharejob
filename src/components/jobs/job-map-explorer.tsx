"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowExpand01Icon,
  ArrowRight01Icon,
  ArrowShrink01Icon,
  Briefcase01Icon,
  Cancel01Icon,
  Clock01Icon,
  FilterHorizontalIcon,
  FireIcon,
  Globe02Icon,
  Layers01Icon,
  Location01Icon,
  Money03Icon,
  Search01Icon,
  UserIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Icon, type IconType } from "@/components/icon";
import { NavLink } from "@/components/nav-link";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  EXPERIENCE_BUCKETS,
  JOB_LEVELS,
  JOB_LEVEL_LABELS,
  JOB_MAP_PATH,
  JOB_PARAMS,
  JOB_TYPES,
  JOB_TYPE_LABELS,
  REGION_LABELS,
  SALARY_BUCKETS,
  jobHref,
  jobMapHref,
  jobsHref,
  type FieldOption,
  type JobGroupKey,
  type JobMapFilters,
  type MapJobsResult,
  type ProvinceStat,
  type Region,
} from "@/lib/jobboard";
import { PROVINCE_GEO, hasProvinceGeo } from "@/lib/vn-geo";
import { SampleDataNotice } from "./job-card";
import { JobMap } from "./job-map";
import { AreaList } from "./area-list";
import { JobStreetMap, type MapTiles } from "./job-street-map";
import { computeMapBreaks } from "./map-scale";
import { NativeSelect } from "./native-select";

type Mode = "area" | "country";
type SelectKey = "field" | "salary" | "experience" | "level" | "type";

const REGIONS: Region[] = ["NORTH", "CENTRAL", "SOUTH"];
const STREET_MAP_KEY = "sj_street_map";
const segment =
  "min-w-0 flex-1 rounded-4xl! px-2.5 text-[13px] text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm sm:text-sm";
const MAP_BUTTON = "bg-foreground text-background shadow-lg hover:bg-foreground/85";

/**
 * Trang bản đồ việc làm: bản đồ lớn chiếm gần trọn màn hình, bên cạnh là bộ lọc tìm kiếm và danh sách việc.
 * Mọi bộ lọc nằm trên URL (cùng tên tham số với trang danh sách) nên chia sẻ link được và nút quay lại hoạt động;
 * đổi bộ lọc thì máy chủ trả lại số liệu mới, bản đồ không bị dựng lại.
 */
export function JobMapExplorer({
  filters,
  area,
  stats,
  total,
  areaJobs,
  fields,
  tiles,
  askBeforeLoad,
  sample,
}: {
  /** Bộ lọc đang áp dụng (đọc từ URL), không gồm tỉnh/thành */
  filters: Omit<JobMapFilters, "province">;
  /** Tỉnh/thành đang mở trên bản đồ đường phố */
  area: string;
  /** Số việc khớp bộ lọc theo từng tỉnh/thành */
  stats: ProvinceStat[];
  /** Tổng số việc khớp bộ lọc trên cả nước */
  total: number;
  areaJobs: MapJobsResult;
  fields: FieldOption[];
  tiles: MapTiles;
  /** Cài đặt map.askBeforeLoad: bản đồ đường phố chỉ tải sau khi người xem đồng ý */
  askBeforeLoad: boolean;
  sample: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const applied = React.useMemo<JobMapFilters>(() => ({ ...filters, province: area }), [filters, area]);
  const appliedKey = jobMapHref(applied);
  // Bản nháp để ô chọn đổi ngay khi bấm, không chờ máy chủ trả kết quả
  const [draft, setDraft] = React.useState<JobMapFilters>(applied);
  React.useEffect(() => setDraft(applied), [appliedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const [mode, setMode] = React.useState<Mode>(askBeforeLoad ? "country" : "area");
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

  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [groups, setGroups] = React.useState<ReadonlySet<JobGroupKey> | null>(null);
  const [hotOnly, setHotOnly] = React.useState(false);
  // Kết quả mới (đổi bộ lọc hoặc khu vực) → bỏ chấm đang chọn; đổi khu vực thì bỏ luôn bộ lọc nhóm ngành
  React.useEffect(() => setActiveId(null), [areaJobs]);
  React.useEffect(() => setGroups(null), [area]);

  const go = (next: JobMapFilters) => {
    setDraft(next);
    startTransition(() => router.replace(jobMapHref(next), { scroll: false }));
  };

  // Toàn màn hình cho khung bản đồ (trình duyệt không hỗ trợ thì ẩn nút)
  const slotRef = React.useRef<HTMLDivElement>(null);
  const [canFullscreen, setCanFullscreen] = React.useState(false);
  const [fullscreen, setFullscreen] = React.useState(false);
  React.useEffect(() => {
    setCanFullscreen(Boolean(document.fullscreenEnabled));
    const sync = () => setFullscreen(document.fullscreenElement === slotRef.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void slotRef.current?.requestFullscreen().catch(() => undefined);
  };

  const mapped = React.useMemo(() => stats.filter((s) => !s.isRemote), [stats]);
  const areaOptions = mapped.filter((s) => hasProvinceGeo(s.slug));
  const areaStat = stats.find((s) => s.slug === area);
  const areaName = areaStat?.name ?? area;
  const geo = PROVINCE_GEO[area];
  const remote = stats.find((s) => s.isRemote && s.count > 0);
  const max = Math.max(0, ...mapped.map((s) => s.count));
  const breaks = React.useMemo(() => computeMapBreaks(max), [max]);
  const ranked = React.useMemo(
    () => [...mapped].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "vi")),
    [mapped],
  );
  const provinceCount = mapped.filter((s) => s.count > 0).length;
  const activeCount = (["q", "field", "salary", "experience", "level", "type"] as const).filter((k) =>
    Boolean(applied[k]),
  ).length;

  const hotCount = areaJobs.jobs.filter((j) => j.hot).length;
  const shown = React.useMemo<MapJobsResult>(
    () => (hotOnly ? { ...areaJobs, jobs: areaJobs.jobs.filter((j) => j.hot) } : areaJobs),
    [areaJobs, hotOnly],
  );
  const activeJob = activeId ? shown.jobs.find((j) => j.id === activeId) : undefined;
  const listFilters = { ...filters, province: area };

  const openProvince = (slug: string | null) => {
    if (!slug || !hasProvinceGeo(slug)) return;
    setMode("area");
    if (slug !== area) go({ ...draft, province: slug });
  };

  const selects: Array<{
    key: SelectKey;
    label: string;
    icon: IconType;
    all: string;
    options: Array<[string, string]>;
  }> = [
    {
      key: "field",
      label: "Ngành nghề",
      icon: Layers01Icon,
      all: "Tất cả ngành nghề",
      options: fields.map((f) => [f.slug, f.name]),
    },
    {
      key: "salary",
      label: "Mức lương",
      icon: Money03Icon,
      all: "Mọi mức lương",
      options: SALARY_BUCKETS.map((b) => [b.key, b.label]),
    },
    {
      key: "experience",
      label: "Kinh nghiệm",
      icon: Briefcase01Icon,
      all: "Mọi kinh nghiệm",
      options: EXPERIENCE_BUCKETS.map((b) => [b.key, b.label]),
    },
    {
      key: "level",
      label: "Cấp bậc",
      icon: UserIcon,
      all: "Mọi cấp bậc",
      options: JOB_LEVELS.map((l) => [l, JOB_LEVEL_LABELS[l]]),
    },
    {
      key: "type",
      label: "Hình thức làm việc",
      icon: Clock01Icon,
      all: "Mọi hình thức",
      options: JOB_TYPES.map((t) => [t, JOB_TYPE_LABELS[t]]),
    },
  ];

  return (
    <div
      data-hide-footer
      className="isolate grid border-b bg-card lg:-mt-[4.75rem] lg:h-svh lg:min-h-[48rem] lg:grid-cols-[26.5rem_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)] lg:border-b-0"
    >
      {/* 1. Tiêu đề + bộ lọc. Chừa chỗ cho thanh đầu trang nổi (cao 4.75rem) ở phía trên; từ 2300px thanh đó (rộng tối đa
          1440px, nằm giữa) không còn che cột này nên không chừa nữa, cột lên sát mép trên */}
      <div className="flex flex-col gap-3 border-b p-4 lg:col-start-1 lg:row-start-1 lg:border-r lg:max-[2299px]:pt-[5.75rem]">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-xl font-semibold tracking-tight">Bản đồ việc làm</h1>
          <p aria-live="polite" className="text-sm text-muted-foreground">
            <span className="tabular font-semibold text-foreground">{formatNumber(total)}</span> việc làm
            {activeCount ? " khớp bộ lọc" : " đang tuyển"} ·{" "}
            <span className="tabular">{formatNumber(provinceCount)}</span> tỉnh/thành
            {pending ? <span className="sr-only"> - đang cập nhật</span> : null}
          </p>
        </div>
        {sample ? <SampleDataNotice className="px-3 py-2 text-[13px]" /> : null}

        <form
          action={JOB_MAP_PATH}
          method="get"
          role="search"
          aria-label="Tìm việc trên bản đồ"
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const q = String(new FormData(e.currentTarget).get(JOB_PARAMS.q) ?? "").trim();
            go({ ...draft, q: q || undefined });
          }}
        >
          <div className="flex gap-2">
            <label className="relative flex min-w-0 flex-1 items-center">
              <span className="sr-only">Vị trí, kỹ năng hoặc tên công ty</span>
              <Icon icon={Search01Icon} className="pointer-events-none absolute left-3 text-muted-foreground" />
              <Input
                key={applied.q ?? ""}
                name={JOB_PARAMS.q}
                type="search"
                defaultValue={applied.q ?? ""}
                maxLength={80}
                placeholder="Vị trí, kỹ năng, công ty..."
                className="pl-9"
                autoComplete="off"
                enterKeyHint="search"
              />
            </label>
            <Button type="submit" variant="brand" size="lg" className="px-4">
              Tìm
            </Button>
          </div>

          <label className="flex min-w-0">
            <span className="sr-only">Tỉnh/thành trên bản đồ</span>
            <NativeSelect
              name={JOB_PARAMS.province}
              icon={Location01Icon}
              className="w-full"
              value={draft.province ?? area}
              onChange={(e) => {
                setMode("area");
                go({ ...draft, province: e.target.value });
              }}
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

          <div className="flex items-center gap-2 lg:hidden">
            <Button
              type="button"
              variant="outline"
              aria-expanded={filtersOpen}
              aria-controls="map-filters"
              onClick={() => setFiltersOpen((v) => !v)}
              className="flex-1"
            >
              <Icon icon={FilterHorizontalIcon} /> {filtersOpen ? "Ẩn bộ lọc" : "Thêm bộ lọc"}
              {activeCount ? (
                <span className="tabular text-muted-foreground">({formatNumber(activeCount)})</span>
              ) : null}
            </Button>
          </div>

          <div
            id="map-filters"
            className={cn("grid-cols-1 gap-2 sm:grid-cols-2 lg:grid", filtersOpen ? "grid" : "hidden")}
          >
            {selects.map((s, i) => (
              <label key={s.key} className={cn("flex min-w-0", i === 0 && "sm:col-span-2")}>
                <span className="sr-only">{s.label}</span>
                <NativeSelect
                  name={JOB_PARAMS[s.key]}
                  icon={s.icon}
                  className="w-full"
                  value={draft[s.key] ?? ""}
                  onChange={(e) => go({ ...draft, [s.key]: e.target.value || undefined })}
                >
                  <option value="">{s.all}</option>
                  {s.options.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            ))}
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            value={mode}
            onValueChange={(v) => v && setMode(v as Mode)}
            spacing={0}
            aria-label="Chế độ xem bản đồ"
            className="min-w-0 flex-1 rounded-4xl bg-muted p-[3px]"
          >
            <ToggleGroupItem value="area" size="sm" className={segment}>
              <Icon icon={Location01Icon} /> Tỉnh thành
            </ToggleGroupItem>
            <ToggleGroupItem value="country" size="sm" className={segment}>
              <Icon icon={Globe02Icon} /> Cả nước
            </ToggleGroupItem>
          </ToggleGroup>
          {activeCount ? (
            <Button type="button" variant="ghost" onClick={() => go({ province: area })}>
              <Icon icon={Cancel01Icon} /> Xoá bộ lọc
            </Button>
          ) : null}
        </div>
      </div>

      {/* 2. Bản đồ */}
      <div
        ref={slotRef}
        className={cn(
          "job-map-slot relative bg-map-sea lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-auto lg:min-h-0",
          mode === "area" ? "h-[66svh] min-h-[24rem]" : "",
        )}
      >
        {mode === "country" ? (
          <div className="flex items-center justify-center p-4 lg:absolute lg:inset-0 lg:overflow-auto">
            <JobMap
              stats={stats}
              breaks={breaks}
              selected={area}
              region="ALL"
              onSelect={openProvince}
              className="w-full max-w-[26rem] lg:max-w-[min(38rem,calc((100svh-8rem)*0.78))]"
            />
          </div>
        ) : !allowed ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="max-w-sm text-sm text-muted-foreground">
              Bản đồ đường phố dùng ảnh nền của nhà cung cấp bên ngoài. Khi bạn bật, trình duyệt của bạn kết nối tới máy
              chủ của họ và họ nhận được địa chỉ IP của bạn.
            </p>
            <Button type="button" size="lg" onClick={allow}>
              <Icon icon={Location01Icon} /> Hiện bản đồ đường phố
            </Button>
            <Link href="/bao-mat" prefetch={false} className="text-xs font-medium text-primary hover:underline">
              Xem Chính sách bảo mật
            </Link>
          </div>
        ) : geo ? (
          <JobStreetMap
            jobs={shown.jobs}
            center={geo.center}
            zoom={geo.zoom}
            tiles={tiles}
            activeId={activeId}
            visibleGroups={groups}
            onActiveChange={setActiveId}
            mode="full"
            className="absolute inset-0"
          >
            <div className="absolute bottom-7 left-3 z-10 flex flex-wrap gap-2 sm:bottom-3">
              {canFullscreen ? (
                <Button type="button" size="lg" onClick={toggleFullscreen} className={MAP_BUTTON}>
                  <Icon icon={fullscreen ? ArrowShrink01Icon : ArrowExpand01Icon} />
                  {fullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
                </Button>
              ) : null}
              {hotCount ? (
                <Button
                  type="button"
                  size="lg"
                  aria-pressed={hotOnly}
                  onClick={() => setHotOnly((v) => !v)}
                  className={cn(MAP_BUTTON, hotOnly && "bg-warning text-warning-foreground hover:bg-warning/85")}
                >
                  <Icon icon={FireIcon} /> Tuyển gấp
                  <span className="tabular">{formatNumber(hotCount)}</span>
                </Button>
              ) : null}
            </div>
            {activeJob ? (
              <div className="map-top-offset absolute top-3 right-3 z-10 flex w-72 max-w-[calc(100%-4.5rem)] flex-col gap-1.5 rounded-2xl border bg-card p-3 shadow-card-hover">
                <p className="line-clamp-2 text-sm leading-snug font-semibold">{activeJob.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {activeJob.company} · <span className="font-medium text-primary">{activeJob.salary}</span>
                </p>
                <p className="truncate text-xs text-muted-foreground">{activeJob.fieldName}</p>
                <NavLink
                  href={jobHref(activeJob)}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  Xem việc này <Icon icon={ArrowRight01Icon} />
                </NavLink>
              </div>
            ) : null}
          </JobStreetMap>
        ) : (
          <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
            Khu vực này chưa có bản đồ đường phố. Bạn chuyển sang chế độ Cả nước nhé.
          </p>
        )}
      </div>

      {/* 3. Kết quả: việc làm của khu vực đang xem, hoặc xếp hạng tỉnh/thành */}
      <div
        aria-busy={pending}
        className={cn(
          "flex min-h-0 flex-col transition-opacity lg:col-start-1 lg:row-start-2 lg:border-r",
          pending && "opacity-60",
        )}
      >
        {mode === "area" ? (
          <AreaList
            name={areaName}
            slug={area}
            listHref={jobsHref(shown.total > 0 ? listFilters : {})}
            data={shown}
            status="ready"
            groups={groups}
            onToggleGroup={(key) =>
              setGroups((prev) => {
                const next = new Set(prev ?? []);
                if (next.has(key)) next.delete(key);
                else next.add(key);
                return next.size ? next : null;
              })
            }
            onResetGroups={() => setGroups(null)}
            activeId={activeId}
            onActive={setActiveId}
            onRetry={() => router.refresh()}
            className="max-h-[30rem] min-h-0 flex-1 lg:max-h-none"
          />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <p className="border-b px-4 py-3 text-sm text-muted-foreground">
              Chọn một tỉnh/thành trên bản đồ hoặc trong danh sách để mở bản đồ đường phố của nơi đó.
            </p>
            <ol
              aria-label="Tỉnh/thành theo số việc làm"
              className="flex max-h-[30rem] min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-2 lg:max-h-none"
            >
              {ranked.map((s, i) => (
                <li key={s.slug}>
                  <button
                    type="button"
                    aria-current={s.slug === area ? "true" : undefined}
                    disabled={!hasProvinceGeo(s.slug)}
                    onClick={() => openProvince(s.slug)}
                    className={cn(
                      "grid w-full grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-2 rounded-xl px-2 py-1.5 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60",
                      s.slug === area && "bg-accent ring-1 ring-brand-blue/60",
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
            <div className="flex flex-col gap-2 border-t p-3">
              {remote ? (
                <Button asChild variant="ghost">
                  <Link href={jobsHref({ ...filters, province: remote.slug })} prefetch={false}>
                    <Icon icon={Globe02Icon} /> Xem <span className="tabular">{formatNumber(remote.count)}</span> việc
                    làm từ xa
                  </Link>
                </Button>
              ) : null}
              <Button asChild size="lg" className="w-full">
                <Link href={jobsHref(filters)}>
                  Xem danh sách {formatNumber(total)} việc làm <Icon icon={ArrowRight01Icon} />
                </Link>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
