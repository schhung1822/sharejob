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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  EMPLOYER_COMMITMENTS,
  EMPLOYER_CONSENT_SCOPE,
  EMPLOYER_SIZES,
  type EmployerStatus,
} from "@/lib/employer-verify";
import {
  BUSINESS_TYPE_LABELS,
  BUSINESS_TYPES,
  HOUSEHOLD_ID_DELETED_NOTE,
  HOUSEHOLD_ID_GONE_NOTE,
  HOUSEHOLD_ID_HINT,
  type BusinessType,
  type HouseholdGateView,
} from "@/lib/identity-id";
import type { FieldOption, ProvinceOption } from "@/lib/jobboard";
import { deleteEmployerAction, saveEmployerAction, withdrawEmployerIdAction } from "@/server/employer/actions";

export type EmployerFormValues = {
  businessType: BusinessType;
  /** Luôn rỗng khi mở form: số CCCD không bao giờ được gửi lại cho người nhập */
  idNumber: string;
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
  businessType: "COMPANY",
  idNumber: "",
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
type TextKey = Exclude<keyof EmployerFormValues, "businessType">;

const FIELD_ORDER = [
  "businessType",
  "companyName",
  "website",
  "fieldSlug",
  "sizeBand",
  "provinceSlug",
  "taxCode",
  "idNumber",
  "legalName",
  "hqAddress",
  "contactName",
  "contactTitle",
  "contactEmail",
  "contactPhone",
  "commitAuthorized",
  "commitHouseholdId",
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
  household,
  idStored = false,
  idChecked = false,
  idHeld = false,
}: {
  initial: EmployerFormValues;
  id?: string;
  status: EmployerStatus;
  postings: number;
  fields: FieldOption[];
  provinces: ProvinceOption[];
  /** Mã băm của nội dung cam kết đang hiển thị: máy chủ từ chối gửi nếu trang này đã cũ so với văn bản hiện hành */
  commitHash: string;
  /** Bước hộ kinh doanh (số CCCD của chủ hộ) đang mở không, kèm câu đồng ý hiện hành */
  household: HouseholdGateView;
  /** Hồ sơ đang lưu số CCCD của chủ hộ chờ đối chiếu (chỉ cờ) */
  idStored?: boolean;
  /** Số CCCD đã được đối chiếu và xoá */
  idChecked?: boolean;
  /** Hồ sơ còn giữ dữ liệu CCCD nào (số hoặc mã băm): còn thì người đăng rút đồng ý và xoá được, kể cả khi bước đã đóng */
  idHeld?: boolean;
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
  const [commitHouseholdId, setCommitHouseholdId] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = React.useState(false);
  // Nút nào đang chạy thì chỉ nút đó đổi nhãn
  const [saving, setSaving] = React.useState<"draft" | "submit" | null>(null);

  function set<K extends TextKey>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors(({ [key]: _fixed, ...rest }) => rest);
  }
  function setType(value: BusinessType) {
    setForm((f) => ({ ...f, businessType: value, idNumber: value === "HOUSEHOLD" ? f.idNumber : "" }));
    setErrors({});
  }
  const text = (key: TextKey) => ({
    id: key,
    value: form[key],
    error: errors[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(key, e.target.value),
  });

  async function save(submit: boolean) {
    setSaving(submit ? "submit" : "draft");
    try {
      const r = await run(
        () =>
          saveEmployerAction({
            ...form,
            ...commit,
            // Bản nháp không lưu số CCCD (máy chủ cũng bỏ qua): chỉ gửi số khi gửi xác minh
            idNumber: submit ? form.idNumber : "",
            commitHouseholdId,
            submit,
            id,
            commitHash,
            idConsentHash: household.open ? household.consentHash : undefined,
          }),
        { refresh: false },
      );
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
  const isHousehold = form.businessType === "HOUSEHOLD";
  // Bước hộ kinh doanh đóng mà hồ sơ đang là hộ kinh doanh: chưa lưu được gì cho tới khi mở lại (hoặc chuyển về doanh nghiệp)
  const householdBlocked = isHousehold && !household.open;
  const showTypeChoice = household.open || initial.businessType === "HOUSEHOLD";
  const identityChanged =
    form.businessType !== initial.businessType ||
    form.legalName.trim() !== initial.legalName.trim() ||
    (isHousehold ? form.idNumber.trim() !== "" : form.taxCode.trim() !== initial.taxCode.trim());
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
      {showTypeChoice ? (
        <Panel
          title="Loại hình"
          description="Doanh nghiệp xác minh bằng mã số thuế, hộ kinh doanh bằng số CCCD của chủ hộ."
        >
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">Loại hình</legend>
            <RadioGroup
              value={form.businessType}
              onValueChange={(v) => setType(v as BusinessType)}
              className="grid gap-2 sm:grid-cols-2"
            >
              {BUSINESS_TYPES.map((t) => (
                <Label
                  key={t}
                  htmlFor={`businessType-${t}`}
                  className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 font-normal"
                >
                  <RadioGroupItem id={`businessType-${t}`} value={t} />
                  {BUSINESS_TYPE_LABELS[t]}
                </Label>
              ))}
            </RadioGroup>
          </fieldset>
          {householdBlocked ? (
            <p role="alert" className="mt-3 rounded-xl bg-warning/15 px-3 py-2.5 text-sm">
              Xác minh hộ kinh doanh chưa mở nên bạn chưa lưu được hồ sơ này. Bạn quay lại sau, hoặc chọn Doanh nghiệp /
              công ty nếu có mã số thuế doanh nghiệp.
            </p>
          ) : null}
        </Panel>
      ) : null}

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
            {isHousehold ? (
              <TextField
                label="Số CCCD của chủ hộ"
                placeholder="012345678901"
                inputMode="numeric"
                autoComplete="off"
                spellCheck={false}
                maxLength={20}
                hint={
                  idChecked
                    ? HOUSEHOLD_ID_DELETED_NOTE
                    : idStored
                      ? "Số đang được lưu (mã hoá) chờ đối chiếu. Bạn để trống ô này nếu không đổi số."
                      : status !== "DRAFT"
                        ? HOUSEHOLD_ID_GONE_NOTE
                        : HOUSEHOLD_ID_HINT
                }
                {...text("idNumber")}
              />
            ) : (
              <TextField
                label="Mã số thuế doanh nghiệp"
                placeholder="0101234567"
                inputMode="numeric"
                maxLength={20}
                hint="10 số (hoặc 13 số nếu là đơn vị phụ thuộc). Không nhập mã số thuế cá nhân vì trùng số CCCD."
                {...text("taxCode")}
              />
            )}
            <TextField
              label={isHousehold ? "Tên hộ kinh doanh" : "Tên pháp lý"}
              placeholder={isHousehold ? "Hộ kinh doanh Nguyễn Văn A" : "Công ty TNHH Ví Dụ"}
              maxLength={160}
              hint={
                isHousehold ? "Đúng như giấy chứng nhận đăng ký hộ kinh doanh." : "Đúng như giấy đăng ký kinh doanh."
              }
              {...text("legalName")}
            />
          </div>
          {isHousehold ? (
            <p className="text-xs text-muted-foreground">
              Số CCCD chỉ được lưu khi bạn bấm Gửi xác minh (bản nháp không lưu số). Bạn không phải nhập CCCD ở bất kỳ ô
              nào khác trên trang.
              {form.idNumber.trim() ? (
                <strong className="font-medium text-foreground"> Bấm Lưu nháp sẽ không giữ số bạn vừa nhập.</strong>
              ) : null}
            </p>
          ) : null}
          {isHousehold && idHeld && id ? (
            <div className="flex flex-col gap-2 rounded-xl border bg-muted/40 p-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                Hồ sơ còn lưu dữ liệu số CCCD (số mã hoá hoặc mã băm một chiều). Bạn xoá và rút đồng ý bất cứ lúc nào,
                kể cả khi bước nhập số đã đóng.
              </p>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setConfirmWithdraw(true)}
                disabled={pending}
              >
                <Icon icon={Delete02Icon} /> Xoá số CCCD và rút đồng ý
              </Button>
            </div>
          ) : null}
          <TextField label="Địa chỉ trụ sở" maxLength={200} autoComplete="street-address" {...text("hqAddress")} />
          {verified ? (
            <p className="text-xs text-muted-foreground">
              Doanh nghiệp đã được xác minh. Đổi{" "}
              {isHousehold ? "số CCCD, tên hộ kinh doanh hoặc loại hình" : "mã số thuế hoặc tên pháp lý"} thì phải xác
              minh lại: trong lúc chờ, doanh nghiệp tạm không nhận và không xem được hồ sơ ứng viên qua sharejob.vn.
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

      {quickSave || !isHousehold || !household.open ? null : (
        <div
          role="group"
          aria-labelledby="household-consent-heading"
          className="flex flex-col gap-3 rounded-2xl border bg-card p-5 md:p-6"
        >
          <h2 id="household-consent-heading" className="text-base font-semibold">
            Đồng ý lưu số CCCD của chủ hộ
          </h2>
          <div className="flex items-start gap-2.5">
            <Checkbox
              id="commitHouseholdId"
              checked={commitHouseholdId}
              onCheckedChange={(v) => {
                setCommitHouseholdId(v === true);
                setErrors(({ commitHouseholdId: _fixed, ...rest }) => rest);
              }}
              aria-invalid={errors.commitHouseholdId ? true : undefined}
              aria-describedby={errors.commitHouseholdId ? "commitHouseholdId-error" : undefined}
              className="mt-0.5"
            />
            <Label htmlFor="commitHouseholdId" className="block text-sm leading-relaxed font-normal">
              {household.consentText}
            </Label>
          </div>
          {errors.commitHouseholdId ? (
            <p id="commitHouseholdId-error" role="alert" className="text-xs text-destructive">
              {errors.commitHouseholdId}
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Số được xoá tối đa sau {household.maxDays} ngày nếu chưa xử lý. Bạn rút đồng ý bất cứ lúc nào bằng nút
            &ldquo;Xoá số CCCD và rút đồng ý&rdquo; ở mục Thông tin pháp lý (sau khi đã lưu số), hoặc bằng cách xoá
            doanh nghiệp này. Xem thêm{" "}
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
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => void save(false)}
              disabled={pending || householdBlocked}
            >
              {saving === "draft" ? "Đang lưu..." : "Lưu nháp"}
            </Button>
          )}
          <Button type="submit" variant="brand" size="lg" disabled={pending || householdBlocked}>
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
        open={confirmWithdraw}
        onOpenChange={setConfirmWithdraw}
        title="Xoá số CCCD và rút đồng ý?"
        description="Số CCCD và mã băm của nó bị xoá khỏi hệ thống. Hồ sơ quay về bản nháp và mất xác minh: trong lúc chưa xác minh lại, doanh nghiệp không nhận và không xem được hồ sơ ứng viên qua sharejob.vn. Bạn nhập lại số khi muốn xác minh tiếp."
        confirmLabel="Xoá số và rút đồng ý"
        onConfirm={async () => {
          if (!id) return false;
          const r = await run(() => withdrawEmployerIdAction({ id }), { refresh: false });
          if (!r.ok) return false;
          router.refresh();
        }}
      />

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
