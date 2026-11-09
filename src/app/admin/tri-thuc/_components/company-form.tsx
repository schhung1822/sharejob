"use client";

import { Add01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/icon";
import { Combobox } from "@/app/admin/_components/combobox";
import { Field, TextAreaField, TextField } from "@/app/admin/_components/client";
import { TagsInput } from "./inputs";
import type { CompanyFormValue, FieldErrors, Opt } from "./values";

/**
 * Form công ty (controlled). Không có nút lưu.
 * Gửi đi: `toCompanyData(value)` → `saveCompanyAction({ ...data, id, publish })`.
 * Chỉ ghi thông tin có nguồn kiểm chứng - ghi nguồn ở mục "Nguồn tham khảo".
 */
export function CompanyForm({
  value,
  onChange,
  fields,
  errors = {},
  idPrefix = "company",
}: {
  value: CompanyFormValue;
  onChange: (v: CompanyFormValue) => void;
  fields: Opt[];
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
      <Field id={id("aliases")} label="Tên gọi khác" error={errors.aliases} hint="Tên viết tắt, tên tiếng Anh, tên thương hiệu.">
        <TagsInput id={id("aliases")} value={value.aliases} onChange={(v) => set("aliases", v)} max={10} maxLength={120} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={id("field")} label="Ngành chính" error={errors.fieldId}>
          <Combobox
            id={id("field")}
            value={value.fieldId}
            onChange={(v) => set("fieldId", v)}
            options={fields}
            allLabel="Không chọn ngành"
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
      <TextAreaField
        id={id("overview")}
        label="Tổng quan"
        rows={3}
        maxLength={3000}
        value={value.overview}
        error={errors.overview}
        onChange={(e) => set("overview", e.target.value)}
      />
      <TextAreaField
        id={id("culture")}
        label="Văn hoá làm việc"
        rows={3}
        maxLength={3000}
        value={value.culture}
        error={errors.culture}
        onChange={(e) => set("culture", e.target.value)}
      />
      <TextAreaField
        id={id("process")}
        label="Quy trình tuyển dụng"
        rows={3}
        maxLength={3000}
        value={value.hiringProcess}
        error={errors.hiringProcess}
        placeholder="Các vòng tuyển, bài test, thời gian phản hồi..."
        onChange={(e) => set("hiringProcess", e.target.value)}
      />
      <TextAreaField
        id={id("notes")}
        label="Lưu ý khi ứng tuyển"
        rows={3}
        maxLength={3000}
        value={value.notes}
        error={errors.notes}
        onChange={(e) => set("notes", e.target.value)}
      />
      <Field
        id={id("source-0")}
        label="Nguồn tham khảo"
        error={errors.sources}
        hint="Ghi nguồn cho thông tin trên (trang tuyển dụng chính thức, bài báo...). Tối đa 10 nguồn."
      >
        <div className="flex flex-col gap-2">
          {value.sources.map((s, i) => (
            <div key={i} className="flex flex-col gap-1">
              <div className="flex items-start gap-2">
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                  <Input
                    id={id(`source-${i}`)}
                    aria-label={`Tên nguồn ${i + 1}`}
                    placeholder="Tên nguồn"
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
                  onClick={() => set("sources", value.sources.filter((_, j) => j !== i))}
                >
                  <Icon icon={Delete02Icon} />
                </Button>
              </div>
              {errors[`sources.${i}.label`] || errors[`sources.${i}.url`] ? (
                <p className="text-xs text-destructive" role="alert">
                  {errors[`sources.${i}.label`] ?? "Link chưa đúng định dạng (bắt đầu bằng https://)."}
                </p>
              ) : null}
            </div>
          ))}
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
      </Field>
    </div>
  );
}
