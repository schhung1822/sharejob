"use client";

import * as React from "react";
import type { CandidateFilter } from "@/server/candidates/filter";
import type { FilterOptions } from "@/server/messaging/options";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, MultiSelect } from "@/app/admin/chien-dich/_components/bits";

type Tri = "any" | "yes" | "no";
const triOf = (v: boolean | undefined): Tri => (v === undefined ? "any" : v ? "yes" : "no");
const fromTri = (t: Tri): boolean | undefined => (t === "any" ? undefined : t === "yes");

function TriSelect({
  id,
  value,
  onChange,
  yes,
  no,
}: {
  id: string;
  value: Tri;
  onChange: (v: Tri) => void;
  yes: string;
  no: string;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as Tri)}>
      <SelectTrigger id={id} className="h-10 w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="any">Bất kỳ</SelectItem>
        <SelectItem value="yes">{yes}</SelectItem>
        <SelectItem value="no">{no}</SelectItem>
      </SelectContent>
    </Select>
  );
}

/** Trình dựng điều kiện lọc ứng viên (phân khúc). Các điều kiện kết hợp theo "VÀ". */
export function FilterBuilder({
  value,
  onChange,
  options,
  hideConsent = false,
}: {
  value: CandidateFilter;
  onChange: (v: CandidateFilter) => void;
  options: FilterOptions;
  hideConsent?: boolean;
}) {
  const set = <K extends keyof CandidateFilter>(k: K, v: CandidateFilter[K]) => {
    const next = { ...value, [k]: v };
    if (v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) delete next[k];
    onChange(next);
  };
  const num = (s: string) => (s === "" ? undefined : Math.max(0, Math.floor(Number(s)) || 0));
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Field label="Lĩnh vực làm việc" htmlFor="f-fields" hint="Ứng viên thuộc ít nhất một lĩnh vực đã chọn">
        <MultiSelect
          id="f-fields"
          options={options.fields}
          value={value.fieldIds ?? []}
          onChange={(v) => set("fieldIds", v)}
          placeholder="Tất cả lĩnh vực"
        />
      </Field>
      <Field label="Trường học" htmlFor="f-schools">
        <MultiSelect
          id="f-schools"
          options={options.schools}
          value={value.schoolIds ?? []}
          onChange={(v) => set("schoolIds", v)}
          placeholder="Tất cả trường"
        />
      </Field>
      <Field label="Thẻ ứng viên" htmlFor="f-tags">
        <MultiSelect
          id="f-tags"
          options={options.tags}
          value={value.tagIds ?? []}
          onChange={(v) => set("tagIds", v)}
          placeholder="Tất cả thẻ"
          emptyText="Chưa có thẻ. Tạo thẻ ở Admin › Thẻ ứng viên."
        />
      </Field>
      <Field label="Tỉnh/thành" htmlFor="f-city">
        <Input
          id="f-city"
          value={value.city ?? ""}
          onChange={(e) => set("city", e.target.value || undefined)}
          placeholder="VD: Hà Nội"
        />
      </Field>
      {!hideConsent ? (
        <>
          <Field label="Nhận email marketing" htmlFor="f-me">
            <TriSelect
              id="f-me"
              value={triOf(value.marketingEmail)}
              onChange={(t) => set("marketingEmail", fromTri(t))}
              yes="Đã đồng ý"
              no="Chưa đồng ý"
            />
          </Field>
          <Field label="Nhận ZNS marketing" htmlFor="f-mz">
            <TriSelect
              id="f-mz"
              value={triOf(value.marketingZns)}
              onChange={(t) => set("marketingZns", fromTri(t))}
              yes="Đã đồng ý"
              no="Chưa đồng ý"
            />
          </Field>
        </>
      ) : null}
      <Field label="Hồ sơ" htmlFor="f-profile">
        <TriSelect
          id="f-profile"
          value={triOf(value.hasProfile)}
          onChange={(t) => set("hasProfile", fromTri(t))}
          yes="Đã hoàn thiện"
          no="Chưa có hồ sơ"
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Số CV tối thiểu" htmlFor="f-mincv">
          <Input
            id="f-mincv"
            type="number"
            min={0}
            inputMode="numeric"
            className="font-mono"
            value={value.minCv ?? ""}
            onChange={(e) => set("minCv", num(e.target.value))}
          />
        </Field>
        <Field label="Năm kinh nghiệm ≥" htmlFor="f-years">
          <Input
            id="f-years"
            type="number"
            min={0}
            inputMode="numeric"
            className="font-mono"
            value={value.minYears ?? ""}
            onChange={(e) => set("minYears", num(e.target.value))}
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4 md:col-span-2">
        <Field label="Đăng ký từ ngày" htmlFor="f-from">
          <Input
            id="f-from"
            type="date"
            className="font-mono"
            value={value.createdFrom ?? ""}
            onChange={(e) => set("createdFrom", e.target.value || undefined)}
          />
        </Field>
        <Field label="Đến ngày" htmlFor="f-to">
          <Input
            id="f-to"
            type="date"
            className="font-mono"
            value={value.createdTo ?? ""}
            onChange={(e) => set("createdTo", e.target.value || undefined)}
          />
        </Field>
      </div>
    </div>
  );
}
