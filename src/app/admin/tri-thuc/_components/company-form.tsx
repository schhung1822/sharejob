"use client";

import { Add01Icon, Alert02Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/icon";
import { Combobox } from "@/app/admin/_components/combobox";
import { Field, TextAreaField, TextField } from "@/app/admin/_components/client";
import { hasSourceUrl, lintCompanyText } from "@/server/knowledge/lint";
import { TagsInput } from "./inputs";
import { ProvinceMultiPicker } from "./province-picker";
import type { CompanyFormValue, FieldErrors, Opt, ProvinceOpt } from "./values";

/** Cảnh báo nhận định tiêu cực trong văn bản về công ty (không chặn lưu). Dùng lại ở màn duyệt bản nháp. */
export function CompanyTextHint({ text }: { text: string }) {
  const issues = lintCompanyText(text);
  if (!issues.length) return null;
  return (
    <ul className="flex flex-col gap-0.5">
      {issues.map((w, i) => (
        <li key={i} className="flex items-start gap-1.5 text-xs text-warning-foreground">
          <Icon icon={Alert02Icon} size={13} className="mt-0.5" />
          {w.message}
        </li>
      ))}
    </ul>
  );
}

/**
 * Form công ty (controlled). Không có nút lưu.
 * Gửi đi: `toCompanyData(value)` → `saveCompanyAction({ ...data, id, publish, attest })`.
 * Chỉ ghi thông tin có nguồn kiểm chứng - ghi nguồn ở mục "Nguồn tham khảo" (cần ≥ 1 link để xuất bản).
 */
export function CompanyForm({
  value,
  onChange,
  fields,
  provinces,
  errors = {},
  idPrefix = "company",
}: {
  value: CompanyFormValue;
  onChange: (v: CompanyFormValue) => void;
  fields: Opt[];
  provinces: ProvinceOpt[];
  errors?: FieldErrors;
  idPrefix?: string;
}) {
  const set = <K extends keyof CompanyFormValue>(k: K, v: CompanyFormValue[K]) => onChange({ ...value, [k]: v });
  const id = (s: string) => `${idPrefix}-${s}`;
  const setSource = (i: number, patch: Partial<CompanyFormValue["sources"][number]>) =>
    set(
      "sources",
      value.sources.map((s, j) => (j === i ? { ...s, ...patch } : s)),
    );
  const longText = (key: "overview" | "culture" | "hiringProcess" | "notes", label: string, placeholder?: string) => (
    <div className="flex flex-col gap-1.5">
      <TextAreaField
        id={id(key)}
        label={label}
        rows={3}
        maxLength={3000}
        value={value[key]}
        error={errors[key]}
        placeholder={placeholder}
        onChange={(e) => set(key, e.target.value)}
      />
      <CompanyTextHint text={value[key]} />
    </div>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
        <TextField
          id={id("name")}
          label="Tên công ty"
          value={value.name}
          error={errors.name}
          maxLength={160}
          onChange={(e) => set("name", e.target.value)}
        />
        <TextField
          id={id("slug")}
          label="Mã (slug)"
          className="[&_input]:font-mono"
          value={value.slug}
          error={errors.slug}
          maxLength={80}
          hint="Để trống để tự tạo từ tên."
          onChange={(e) => set("slug", e.target.value)}
        />
      </div>
      <Field
        id={id("aliases")}
        label="Tên gọi khác"
        error={errors.aliases}
        hint="Tên viết tắt, tên tiếng Anh, tên thương hiệu."
      >
        <TagsInput
          id={id("aliases")}
          value={value.aliases}
          onChange={(v) => set("aliases", v)}
          max={10}
          maxLength={120}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={id("field")} label="Ngành chính" error={errors.fieldId}>
          <Combobox
            id={id("field")}
            value={value.fieldId}
            onChange={(v) => set("fieldId", v)}
            options={fields}
            allLabel="Không chọn ngành"
            invalid={Boolean(errors.fieldId)}
          />
        </Field>
        <TextField
          id={id("size")}
          label="Quy mô"
          value={value.size}
          error={errors.size}
          maxLength={60}
          placeholder="VD: 100-499 nhân sự"
          onChange={(e) => set("size", e.target.value)}
        />
      </div>
      <Field
        id={id("provinces")}
        label="Nơi làm việc"
        error={errors.provinceIds}
        hint="Tỉnh/thành công ty có văn phòng hoặc tuyển dụng. Tìm được theo tên tỉnh cũ (VD Bình Dương → TP. Hồ Chí Minh)."
      >
        <ProvinceMultiPicker
          id={id("provinces")}
          value={value.provinceIds}
          onChange={(v) => set("provinceIds", v)}
          provinces={provinces}
          invalid={Boolean(errors.provinceIds)}
        />
      </Field>
      <TextField
        id={id("website")}
        label="Website"
        type="url"
        inputMode="url"
        value={value.website}
        error={errors.website}
        maxLength={300}
        placeholder="https://"
        onChange={(e) => set("website", e.target.value)}
      />
      {longText("overview", "Tổng quan")}
      {longText("culture", "Văn hoá làm việc")}
      {longText("hiringProcess", "Quy trình tuyển dụng", "Các vòng tuyển, bài test, thời gian phản hồi...")}
      {longText("notes", "Lưu ý khi ứng tuyển")}
      <fieldset className="flex min-w-0 flex-col gap-1.5">
        <legend className="mb-1.5 text-sm leading-none font-medium">Nguồn tham khảo</legend>
        <div className="flex flex-col gap-2">
          {value.sources.map((s, i) => {
            const err = errors[`sources.${i}.label`] ?? errors[`sources.${i}.url`];
            return (
              <div key={i} className="flex flex-col gap-1">
                <div className="flex items-start gap-2">
                  <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                    <Input
                      id={id(`source-${i}`)}
                      aria-label={`Tên nguồn ${i + 1}`}
                      placeholder="Tên nguồn, VD: Trang tuyển dụng của công ty"
                      value={s.label}
                      maxLength={120}
                      aria-invalid={errors[`sources.${i}.label`] ? true : undefined}
                      onChange={(e) => setSource(i, { label: e.target.value })}
                    />
                    <Input
                      aria-label={`Link nguồn ${i + 1}`}
                      placeholder="https://"
                      type="url"
                      inputMode="url"
                      value={s.url}
                      maxLength={500}
                      aria-invalid={errors[`sources.${i}.url`] ? true : undefined}
                      onChange={(e) => setSource(i, { url: e.target.value })}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Xoá nguồn ${i + 1}`}
                    onClick={() =>
                      set(
                        "sources",
                        value.sources.filter((_, j) => j !== i),
                      )
                    }
                  >
                    <Icon icon={Delete02Icon} />
                  </Button>
                </div>
                {err ? (
                  <p className="text-xs text-destructive" role="alert">
                    {err}
                  </p>
                ) : null}
              </div>
            );
          })}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={value.sources.length >= 10}
              onClick={() => set("sources", [...value.sources, { label: "", url: "" }])}
            >
              <Icon icon={Add01Icon} /> Thêm nguồn
            </Button>
          </div>
        </div>
        {errors.sources ? (
          <p className="text-xs text-destructive" role="alert">
            {errors.sources}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Ghi nguồn cho thông tin trên (trang tuyển dụng của công ty, bài báo...). Cần ít nhất 1 nguồn có link để xuất
            bản{hasSourceUrl(value.sources) ? "" : " - hiện chưa có"}. Tối đa 10 nguồn.
          </p>
        )}
      </fieldset>
    </div>
  );
}
