"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Delete02Icon, SentIcon } from "@hugeicons/core-free-icons";
import { Field, TextField, useAction } from "@/app/admin/_components/client";
import { ConfirmDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  EMPLOYER_COMMITMENTS,
  EMPLOYER_CONSENT_SCOPE,
  EMPLOYER_SIZES,
  type EmployerStatus,
} from "@/lib/employer-verify";
import type { FieldOption, ProvinceOption } from "@/lib/jobboard";
import { deleteEmployerAction, saveEmployerAction } from "@/server/employer/actions";

export type EmployerFormValues = {
  companyName: string;
  legalName: string;
  taxCode: string;
  hqAddress: string;
  website: string;
  fieldSlug: string;
  sizeBand: string;
  provinceSlug: string;
  contactName: string;
  contactTitle: string;
  contactEmail: string;
  contactPhone: string;
};

export const EMPTY_EMPLOYER_VALUES: EmployerFormValues = {
  companyName: "",
  legalName: "",
  taxCode: "",
  hqAddress: "",
  website: "",
  fieldSlug: "",
  sizeBand: "",
  provinceSlug: "",
  contactName: "",
  contactTitle: "",
  contactEmail: "",
  contactPhone: "",
};

const COMMIT_KEYS = {
  authorized: "commitAuthorized",
  noFee: "commitNoFee",
  dataProtection: "commitDataProtection",
  contactConsent: "commitContact",
} as const;

/** Thứ tự các ô trên form: lỗi thì đưa con trỏ tới ô lỗi đầu tiên người dùng nhìn thấy, không theo thứ tự của máy chủ. */
const FIELD_ORDER = [
  "companyName",
  "website",
  "fieldSlug",
  "sizeBand",
  "provinceSlug",
  "taxCode",
  "legalName",
  "hqAddress",
  "contactName",
  "contactTitle",
  "contactEmail",
  "contactPhone",
  "commitAuthorized",
];

function SelectField({
  id,
  label,
  value,
  onChange,
  options,
  placeholder,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  placeholder: string;
  error?: string;
}) {
  return (
    <Field id={id} label={label} error={error}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          className="w-full data-[size=default]:h-10"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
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

/**
 * Hồ sơ xác minh doanh nghiệp. "Lưu nháp" chỉ cần tên công ty; "Gửi xác minh" cần đủ thông tin và cả bốn cam kết (ô cam
 * kết luôn bỏ trống khi mở form: mỗi lần gửi là một lần cam kết mới, có ghi nhận riêng). Doanh nghiệp đã xác minh chỉ sửa
 * thông tin hiển thị hay liên hệ thì "Lưu thay đổi" là đủ; đổi mã số thuế hoặc tên pháp lý thì phải gửi xác minh lại.
 */
export function EmployerForm({
  initial,
  id,
  status,
  postings,
  fields,
  provinces,
  commitHash,
}: {
  initial: EmployerFormValues;
  id?: string;
  status: EmployerStatus;
  postings: number;
  fields: FieldOption[];
  provinces: ProvinceOption[];
  /** Mã băm của nội dung cam kết đang hiển thị: máy chủ từ chối gửi nếu trang này đã cũ so với văn bản hiện hành */
  commitHash: string;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [form, setForm] = React.useState(initial);
  const [commit, setCommit] = React.useState({
    commitAuthorized: false,
    commitNoFee: false,
    commitDataProtection: false,
    commitContact: false,
  });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  // Nút nào đang chạy thì chỉ nút đó đổi nhãn
  const [saving, setSaving] = React.useState<"draft" | "submit" | null>(null);

  function set<K extends keyof EmployerFormValues>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors(({ [key]: _fixed, ...rest }) => rest);
  }
  const text = (key: keyof EmployerFormValues) => ({
    id: key,
    value: form[key],
    error: errors[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(key, e.target.value),
  });

  async function save(submit: boolean) {
    setSaving(submit ? "submit" : "draft");
    try {
      const r = await run(() => saveEmployerAction({ ...form, ...commit, submit, id, commitHash }), {
        refresh: false,
      });
      if (r.ok) {
        router.push("/app/doanh-nghiep/xac-minh");
        router.refresh();
        return;
      }
      const errs = r.fieldErrors ?? {};
      setErrors(errs);
      const keys = Object.keys(errs).map((k) => (k === "commitments" ? "commitAuthorized" : k));
      const first = FIELD_ORDER.find((k) => keys.includes(k)) ?? keys[0];
      if (first) document.getElementById(first)?.focus();
    } finally {
      setSaving(null);
    }
  }

  const verified = status === "VERIFIED";
  const identityChanged =
    form.taxCode.trim() !== initial.taxCode.trim() || form.legalName.trim() !== initial.legalName.trim();
  // Đã xác minh và không đổi mã số thuế, tên pháp lý: lưu thẳng, không cần cam kết lại
  const quickSave = verified && !identityChanged;
  const canDelete = Boolean(id) && postings === 0;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save(!quickSave);
      }}
      className="flex flex-col gap-5"
    >
      <Panel title="Thông tin hiển thị" description="Tên và giới thiệu ngắn về doanh nghiệp.">
        <div className="grid gap-4 md:grid-cols-2">
          <TextField
            label="Tên công ty"
            maxLength={120}
            autoComplete="organization"
            readOnly={Boolean(id)}
            hint={
              id ? "Không đổi được sau khi tạo vì tin đăng gắn với đúng tên này." : "Tên hiển thị trên tin tuyển dụng."
            }
            {...text("companyName")}
          />
          <TextField
            label="Website hoặc fanpage"
            placeholder="https://..."
            inputMode="url"
            hint="Dùng để đối chiếu với email công việc của người liên hệ."
            {...text("website")}
          />
          <SelectField
            id="fieldSlug"
            label="Ngành"
            placeholder="Chọn ngành"
            value={form.fieldSlug}
            onChange={(v) => set("fieldSlug", v)}
            error={errors.fieldSlug}
            options={fields.map((f) => ({ value: f.slug, label: f.name }))}
          />
          <SelectField
            id="sizeBand"
            label="Quy mô"
            placeholder="Chọn quy mô"
            value={form.sizeBand}
            onChange={(v) => set("sizeBand", v)}
            error={errors.sizeBand}
            options={EMPLOYER_SIZES.map((s) => ({ value: s.value, label: s.label }))}
          />
          <SelectField
            id="provinceSlug"
            label="Tỉnh/thành của trụ sở"
            placeholder="Chọn tỉnh/thành"
            value={form.provinceSlug}
            onChange={(v) => set("provinceSlug", v)}
            error={errors.provinceSlug}
            options={provinces.map((p) => ({ value: p.slug, label: p.name }))}
          />
        </div>
      </Panel>

      <Panel
        title="Thông tin pháp lý"
        description="Quản trị viên đối chiếu với đăng ký kinh doanh. Không hiển thị công khai."
      >
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              label="Mã số thuế doanh nghiệp"
              placeholder="0101234567"
              inputMode="numeric"
              maxLength={20}
              hint="10 số (hoặc 13 số nếu là đơn vị phụ thuộc). Không nhập mã số thuế cá nhân vì trùng số CCCD."
              {...text("taxCode")}
            />
            <TextField
              label="Tên pháp lý"
              placeholder="Công ty TNHH Ví Dụ"
              maxLength={160}
              hint="Đúng như giấy đăng ký kinh doanh."
              {...text("legalName")}
            />
          </div>
          <TextField label="Địa chỉ trụ sở" maxLength={200} autoComplete="street-address" {...text("hqAddress")} />
          {verified ? (
            <p className="text-xs text-muted-foreground">
              Doanh nghiệp đã được xác minh. Đổi mã số thuế hoặc tên pháp lý thì phải xác minh lại: trong lúc chờ, doanh
              nghiệp tạm không nhận và không xem được hồ sơ ứng viên qua sharejob.vn.
            </p>
          ) : null}
        </div>
      </Panel>

      <Panel
        title="Người liên hệ"
        description="Người sharejob.vn liên hệ khi cần làm rõ hồ sơ. Không hiển thị công khai. Nếu người liên hệ không phải bạn, bạn cần được họ đồng ý trước."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="Họ tên" maxLength={80} autoComplete="name" {...text("contactName")} />
          <TextField label="Chức danh" maxLength={80} autoComplete="organization-title" {...text("contactTitle")} />
          <TextField
            label="Email công việc"
            type="email"
            maxLength={120}
            autoComplete="email"
            placeholder="ten@congty.vn"
            hint="Dùng email cùng tên miền với website để xác minh nhanh hơn."
            {...text("contactEmail")}
          />
          <TextField
            label="Số điện thoại (không bắt buộc)"
            type="tel"
            maxLength={20}
            autoComplete="tel"
            hint="Chỉ dùng để liên hệ khi cần làm rõ hồ sơ. Chưa được xác minh bằng mã OTP."
            {...text("contactPhone")}
          />
        </div>
      </Panel>

      {quickSave ? null : (
        <div
          role="group"
          aria-labelledby="commit-heading"
          className="flex flex-col gap-4 rounded-2xl border bg-card p-5 md:p-6"
        >
          <h2 id="commit-heading" className="text-base font-semibold">
            Cam kết khi gửi xác minh
          </h2>
          {EMPLOYER_COMMITMENTS.map((c) => {
            const key = COMMIT_KEYS[c.key];
            return (
              <div key={c.key} className="flex items-start gap-2.5">
                <Checkbox
                  id={key}
                  checked={commit[key]}
                  onCheckedChange={(v) => {
                    setCommit((s) => ({ ...s, [key]: v === true }));
                    setErrors(({ commitments: _fixed, ...rest }) => rest);
                  }}
                  aria-invalid={errors.commitments ? true : undefined}
                  aria-describedby={errors.commitments ? "commitments-error" : undefined}
                  className="mt-0.5"
                />
                <Label htmlFor={key} className="block text-sm leading-relaxed font-normal">
                  {c.text}
                </Label>
              </div>
            );
          })}
          {errors.commitments ? (
            <p id="commitments-error" role="alert" className="text-xs text-destructive">
              {errors.commitments}
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            {EMPLOYER_CONSENT_SCOPE} Xem thêm{" "}
            <Link href="/bao-mat" target="_blank" className="font-medium text-primary underline underline-offset-4">
              Chính sách bảo mật
            </Link>
            .
          </p>
        </div>
      )}

      {/* Thứ tự trong DOM = thứ tự Tab: nút gửi trước, nút xoá sau (trên màn rộng nút xoá nằm bên trái) */}
      <div className="flex flex-col gap-3 sm:flex-row-reverse sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row">
          {verified ? null : (
            <Button type="button" variant="outline" size="lg" onClick={() => void save(false)} disabled={pending}>
              {saving === "draft" ? "Đang lưu..." : "Lưu nháp"}
            </Button>
          )}
          <Button type="submit" variant="brand" size="lg" disabled={pending}>
            {quickSave ? null : <Icon icon={SentIcon} />}
            {quickSave
              ? saving
                ? "Đang lưu..."
                : "Lưu thay đổi"
              : saving === "submit"
                ? "Đang gửi..."
                : verified
                  ? "Gửi xác minh lại"
                  : "Gửi xác minh"}
          </Button>
        </div>
        {canDelete ? (
          <div>
            <Button type="button" variant="ghost" size="lg" onClick={() => setConfirmDelete(true)} disabled={pending}>
              <Icon icon={Delete02Icon} /> Xoá doanh nghiệp
            </Button>
          </div>
        ) : id ? (
          <p className="text-xs text-muted-foreground">
            Doanh nghiệp còn tin tuyển dụng nên chưa xoá được. Bạn xoá các tin trước rồi quay lại đây.
          </p>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Xoá doanh nghiệp này?"
        description="Hồ sơ xác minh của doanh nghiệp bị xoá. Bạn tạo lại được, nhưng nếu doanh nghiệp đã được xác minh thì phải gửi xác minh lại."
        confirmLabel="Xoá doanh nghiệp"
        onConfirm={async () => {
          if (!id) return false;
          const r = await run(() => deleteEmployerAction({ id }), { refresh: false });
          if (!r.ok) return false;
          router.push("/app/doanh-nghiep/xac-minh");
          router.refresh();
        }}
      />
    </form>
  );
}
