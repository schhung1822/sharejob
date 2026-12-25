import * as React from "react";
import { Field } from "@/app/admin/_components/client";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Radix không nhận giá trị rỗng cho một mục */
const NONE = "__none";

/** Ô chọn một giá trị, có nhãn và lỗi. */
export function SelectField({
  id,
  label,
  value,
  onChange,
  options,
  placeholder,
  error,
  clearable = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  error?: string;
  /** Ô không bắt buộc: có mục "Không chọn" để bỏ giá trị đã chọn */
  clearable?: boolean;
}) {
  return (
    <Field id={id} label={label} error={error}>
      <Select value={value} onValueChange={(v) => onChange(v === NONE ? "" : v)}>
        <SelectTrigger
          id={id}
          className="w-full data-[size=default]:h-10"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {clearable && value ? <SelectItem value={NONE}>Không chọn</SelectItem> : null}
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/** Ô tích kèm câu dài (cam kết, đồng ý). */
export function CheckRow({
  id,
  checked,
  onChange,
  error,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start gap-2.5">
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(v) => onChange(v === true)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-0.5"
        />
        <Label htmlFor={id} className="block text-sm leading-relaxed font-normal">
          {children}
        </Label>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
