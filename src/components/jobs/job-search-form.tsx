"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Layers01Icon, Location01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";
import {
  JOB_PARAMS,
  REGION_LABELS,
  jobsHref,
  type FieldOption,
  type JobFilters,
  type ProvinceOption,
  type Region,
} from "@/lib/jobboard";
import { NativeSelect } from "./native-select";

const REGIONS: Region[] = ["NORTH", "CENTRAL", "SOUTH"];

/**
 * Khung tìm việc: từ khoá + tỉnh/thành + ngành. Là form GET thật (chạy được khi chưa tải JavaScript);
 * khi có JavaScript thì chuyển trang phía client và bỏ các tham số rỗng khỏi URL.
 */
export function JobSearchForm({
  provinces,
  fields,
  defaults = {},
  keep = {},
  province,
  onProvinceChange,
  className,
}: {
  provinces: ProvinceOption[];
  fields: FieldOption[];
  /** Giá trị ban đầu của 3 ô (đọc từ URL) */
  defaults?: Pick<JobFilters, "q" | "province" | "field">;
  /** Bộ lọc khác cần giữ nguyên khi tìm lại (lương, kinh nghiệm...) */
  keep?: JobFilters;
  /** Điều khiển ô tỉnh/thành từ bên ngoài (bản đồ trang chủ) */
  province?: string | null;
  onProvinceChange?: (slug: string | null) => void;
  className?: string;
}) {
  const router = useRouter();
  const controlled = province !== undefined;
  const remote = provinces.filter((p) => p.isRemote);
  const hidden = (Object.entries(keep) as Array<[keyof JobFilters, JobFilters[keyof JobFilters]]>).filter(
    ([key, value]) => value !== undefined && !["q", "province", "field", "page"].includes(key),
  );

  return (
    <div className="@container">
      <form
        action="/viec-lam"
        method="get"
        role="search"
        aria-label="Tìm việc làm"
        className={cn(
          "grid gap-2 rounded-3xl border bg-background p-2 @md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] @4xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]",
          className,
        )}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const read = (param: string) => String(data.get(param) ?? "").trim() || undefined;
          router.push(
            jobsHref({
              ...keep,
              q: read(JOB_PARAMS.q),
              province: read(JOB_PARAMS.province),
              field: read(JOB_PARAMS.field),
            }),
          );
        }}
      >
        <label className="relative flex min-w-0 items-center @md:col-span-3 @4xl:col-span-1">
          <span className="sr-only">Vị trí, kỹ năng hoặc tên công ty</span>
          <Icon icon={Search01Icon} className="pointer-events-none absolute left-3 text-muted-foreground" />
          <Input
            name={JOB_PARAMS.q}
            type="search"
            defaultValue={defaults.q ?? ""}
            maxLength={80}
            placeholder="Vị trí, kỹ năng, công ty..."
            className="bg-card pl-9"
            autoComplete="off"
            enterKeyHint="search"
          />
        </label>
        <label className="flex min-w-0">
          <span className="sr-only">Tỉnh/thành</span>
          <NativeSelect
            name={JOB_PARAMS.province}
            icon={Location01Icon}
            className="w-full"
            selectClassName="bg-card"
            {...(controlled
              ? { value: province ?? "", onChange: (e) => onProvinceChange?.(e.target.value || null) }
              : { defaultValue: defaults.province ?? "" })}
          >
            <option value="">Tất cả tỉnh/thành</option>
            {remote.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
            {REGIONS.map((region) => (
              <optgroup key={region} label={REGION_LABELS[region]}>
                {provinces
                  .filter((p) => !p.isRemote && p.region === region)
                  .map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </NativeSelect>
        </label>
        <label className="flex min-w-0">
          <span className="sr-only">Ngành nghề</span>
          <NativeSelect
            name={JOB_PARAMS.field}
            icon={Layers01Icon}
            className="w-full"
            selectClassName="bg-card"
            defaultValue={defaults.field ?? ""}
          >
            <option value="">Tất cả ngành nghề</option>
            {fields.map((f) => (
              <option key={f.slug} value={f.slug}>
                {f.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        {hidden.map(([key, value]) => (
          <input key={key} type="hidden" name={JOB_PARAMS[key]} value={String(value)} />
        ))}
        <Button type="submit" variant="brand" size="lg" className="px-6">
          <Icon icon={Search01Icon} /> Tìm việc
        </Button>
      </form>
    </div>
  );
}
