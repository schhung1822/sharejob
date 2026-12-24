"use client";

import * as React from "react";
import type { CandidateFilter } from "@/server/candidates/filter";
import type { FilterOptions } from "@/server/messaging/options";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, MultiSelect } from "@/app/admin/chien-dich/_components/bits";
import { SENIORITIES, SENIORITY_LABELS } from "@/server/knowledge/schema";
import { ProvinceMultiPicker } from "@/app/admin/tri-thuc/_components/province-picker";

const SENIORITY_OPTIONS = SENIORITIES.map((s) => ({ value: s, label: SENIORITY_LABELS[s] }));

/** Ghi chú khi bộ lọc dùng điều kiện nhu cầu tìm việc (người nhận cần đồng ý riêng). */
export const INTEREST_CONSENT_NOTE = "Chỉ gửi cho người đã bật 'Gợi ý theo nhu cầu tìm việc'.";

/** Bộ lọc có điều kiện nhu cầu tìm việc không (bản client của hasInterestFilter). */
export function filterUsesInterest(f: CandidateFilter): boolean {
  return (
    f.jobSeeking !== undefined ||
    Boolean(
      f.interestFieldIds?.length ||
      f.interestRoleIds?.length ||
      f.interestCompanyIds?.length ||
      f.interestProvinceIds?.length ||
      f.interestSeniorities?.length,
    )
  );
}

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
  showInterest = false,
}: {
  value: CandidateFilter;
  onChange: (v: CandidateFilter) => void;
  options: FilterOptions;
  hideConsent?: boolean;
  /** Hiện điều kiện nhu cầu tìm việc (cần quyền mcp.view - dữ liệu hành vi). */
  showInterest?: boolean;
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
      <Field label="Thẻ người dùng" htmlFor="f-tags">
        <MultiSelect
          id="f-tags"
          options={options.tags}
          value={value.tagIds ?? []}
          onChange={(v) => set("tagIds", v)}
          placeholder="Tất cả thẻ"
          emptyText="Chưa có thẻ. Tạo thẻ ở Admin › Thẻ người dùng."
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
      {showInterest ? (
        <fieldset className="grid grid-cols-1 gap-4 border-t pt-4 md:col-span-2 md:grid-cols-2">
          <legend className="float-left mb-1 w-full text-xs font-semibold text-muted-foreground md:col-span-2">
            Nhu cầu tìm việc (ghi nhận khi ứng viên tra cứu qua Kết nối AI)
          </legend>
          {filterUsesInterest(value) ? (
            <p className="rounded-xl bg-warning/15 px-3 py-2 text-xs text-warning-foreground md:col-span-2" role="note">
              {INTEREST_CONSENT_NOTE} Tin giao dịch không được lọc theo các điều kiện này.
            </p>
          ) : null}
          <Field label="Đang tìm việc" htmlFor="f-seeking" hint="Tra cứu qua Kết nối AI trong thời gian cài đặt MCP">
            <TriSelect
              id="f-seeking"
              value={triOf(value.jobSeeking)}
              onChange={(t) => set("jobSeeking", fromTri(t))}
              yes="Đang tìm việc"
              no="Không tra cứu gần đây"
            />
          </Field>
          <Field label="Ngành quan tâm" htmlFor="f-ifields">
            <MultiSelect
              id="f-ifields"
              options={options.fields}
              value={value.interestFieldIds ?? []}
              onChange={(v) => set("interestFieldIds", v)}
              placeholder="Tất cả ngành"
            />
          </Field>
          <Field label="Vị trí quan tâm" htmlFor="f-iroles">
            <MultiSelect
              id="f-iroles"
              options={options.roles ?? []}
              value={value.interestRoleIds ?? []}
              onChange={(v) => set("interestRoleIds", v)}
              placeholder="Tất cả vị trí"
              emptyText="Chưa có vị trí đã xuất bản trong kho tri thức."
            />
          </Field>
          <Field label="Công ty quan tâm" htmlFor="f-icompanies">
            <MultiSelect
              id="f-icompanies"
              options={options.companies ?? []}
              value={value.interestCompanyIds ?? []}
              onChange={(v) => set("interestCompanyIds", v)}
              placeholder="Tất cả công ty"
              emptyText="Chưa có công ty đã xuất bản trong kho tri thức."
            />
          </Field>
          <Field label="Khu vực quan tâm" htmlFor="f-iprovinces">
            <ProvinceMultiPicker
              id="f-iprovinces"
              provinces={options.provinceOpts ?? []}
              value={value.interestProvinceIds ?? []}
              onChange={(v) => set("interestProvinceIds", v)}
              placeholder="Tất cả khu vực"
            />
          </Field>
          <Field label="Cấp bậc quan tâm" htmlFor="f-ilevels">
            <MultiSelect
              id="f-ilevels"
              options={SENIORITY_OPTIONS}
              value={value.interestSeniorities ?? []}
              onChange={(v) =>
                set(
                  "interestSeniorities",
                  v.filter((s): s is (typeof SENIORITIES)[number] => (SENIORITIES as readonly string[]).includes(s)),
                )
              }
              placeholder="Tất cả cấp bậc"
            />
          </Field>
        </fieldset>
      ) : null}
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
