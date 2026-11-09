"use client";

import { Combobox } from "@/app/admin/_components/combobox";
import { Field, TextAreaField, TextField } from "@/app/admin/_components/client";
import { SeniorityMulti, TagsInput } from "./inputs";
import type { FieldErrors, Opt, RoleFormValue } from "./values";

/**
 * Form vị trí (controlled). Không có nút lưu - đặt trong ResponsiveDialog hoặc màn duyệt bản nháp.
 * Gửi đi: `toRoleData(value)` → `saveRoleAction({ ...data, id, publish })`.
 */
export function RoleForm({
  value,
  onChange,
  fields,
  errors = {},
  idPrefix = "role",
}: {
  value: RoleFormValue;
  onChange: (v: RoleFormValue) => void;
  fields: Opt[];
  errors?: FieldErrors;
  idPrefix?: string;
}) {
  const set = <K extends keyof RoleFormValue>(k: K, v: RoleFormValue[K]) => onChange({ ...value, [k]: v });
  const id = (s: string) => `${idPrefix}-${s}`;
  return (
    <div className="flex flex-col gap-4">
      <Field id={id("field")} label="Ngành" error={errors.fieldId}>
        <Combobox
          id={id("field")}
          value={value.fieldId}
          onChange={(v) => set("fieldId", v)}
          options={fields}
          placeholder="Chọn ngành"
          invalid={Boolean(errors.fieldId)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
        <TextField
          id={id("name")}
          label="Tên vị trí"
          value={value.name}
          error={errors.name}
          maxLength={120}
          placeholder="VD: Nhân viên Digital Marketing"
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
        hint="Tên tiếng Anh, cách gọi khác trong JD. VD: Digital Marketing Executive"
      >
        <TagsInput
          id={id("aliases")}
          value={value.aliases}
          onChange={(v) => set("aliases", v)}
          max={20}
          maxLength={80}
        />
      </Field>
      <fieldset className="flex min-w-0 flex-col gap-1.5">
        <legend id={id("levels-label")} className="mb-1.5 text-sm leading-none font-medium">
          Cấp bậc phổ biến
        </legend>
        <SeniorityMulti value={value.levels} onChange={(v) => set("levels", v)} labelledBy={id("levels-label")} />
        {errors.levels ? (
          <p className="text-xs text-destructive" role="alert">
            {errors.levels}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">Bỏ trống nếu áp dụng mọi cấp bậc.</p>
        )}
      </fieldset>
      <TextAreaField
        id={id("summary")}
        label="Mô tả ngắn"
        value={value.summary}
        error={errors.summary}
        maxLength={1000}
        rows={3}
        placeholder="Vị trí này làm gì, thường báo cáo cho ai, phối hợp với bộ phận nào."
        onChange={(e) => set("summary", e.target.value)}
      />
      <Field
        id={id("keywords")}
        label="Từ khoá nhận diện"
        error={errors.keywords}
        hint="Dùng để so khớp JD với vị trí. Enter hoặc dấu phẩy để thêm."
      >
        <TagsInput id={id("keywords")} value={value.keywords} onChange={(v) => set("keywords", v)} max={40} />
      </Field>
    </div>
  );
}
