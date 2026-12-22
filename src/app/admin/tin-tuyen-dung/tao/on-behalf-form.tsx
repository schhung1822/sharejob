"use client";

import * as React from "react";
import { Search01Icon } from "@hugeicons/core-free-icons";
import { PostingForm } from "@/app/app/tin-tuyen-dung/posting-form";
import { Field, TextField, useAction } from "@/app/admin/_components/client";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AGREED_BY_LABELS, PLAN_IDS, suggestedFeeMillion, type FeeSettings } from "@/lib/collaborator";
import type { JobPostingForm, LevelThresholds } from "@/lib/job-posting";
import type { FieldOption, ProvinceOption } from "@/lib/jobboard";
import {
  lookupBusinessAccountAction,
  saveOnBehalfPostingAction,
  type BusinessLookup,
} from "@/server/recruiting/managed";

export type BehalfState = {
  mode: "account" | "external";
  accountEmail: string;
  contactName: string;
  contactTitle: string;
  contactEmail: string;
  contactPhone: string;
  contactConsent: boolean;
  consentRef: string;
  identityChecked: boolean;
  method: "EMAIL_DOMAIN" | "PHONE_CALL";
  agreedBy: string;
  plan: string;
  feeMillion: string;
};

const METHOD_LABELS = { PHONE_CALL: "Gọi điện cho doanh nghiệp", EMAIL_DOMAIN: "Email đúng tên miền công ty" } as const;

function Choice({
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
  options: Array<[string, string]>;
  placeholder?: string;
  error?: string;
}) {
  return (
    <Field id={id} label={label} error={error}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full data-[size=default]:h-10" aria-invalid={error ? true : undefined}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map(([v, text]) => (
            <SelectItem key={v} value={v}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function Tick({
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

export function OnBehalfForm({
  initial,
  initialBehalf,
  postingId,
  currentLogo,
  fields,
  provinces,
  postingDays,
  screeningMax,
  thresholds,
  aiDraft,
  aiDraftLink,
  descriptionMin,
  canReceive,
  plans,
  partner,
}: {
  initial: JobPostingForm;
  initialBehalf: BehalfState;
  postingId?: string;
  currentLogo: string | null;
  fields: FieldOption[];
  provinces: ProvinceOption[];
  postingDays: number;
  screeningMax: number;
  thresholds: LevelThresholds;
  aiDraft: boolean;
  aiDraftLink: boolean;
  descriptionMin: number;
  /** Có quyền nhận hồ sơ thay (applications.handle) */
  canReceive: boolean;
  plans: Array<{ id: string; name: string }>;
  partner: FeeSettings;
}) {
  const [behalf, setBehalf] = React.useState(initialBehalf);
  const [companies, setCompanies] = React.useState<BusinessLookup["companies"] | null>(null);
  const [households, setHouseholds] = React.useState(0);
  const { pending, run } = useAction();
  const put = <K extends keyof BehalfState>(key: K, value: BehalfState[K]) =>
    setBehalf((b) => ({ ...b, [key]: value }));
  async function lookup() {
    const r = await run(() => lookupBusinessAccountAction(behalf.accountEmail), {
      success: "Đã tìm thấy tài khoản.",
      refresh: false,
    });
    setCompanies(r.ok ? r.data.companies : null);
    setHouseholds(r.ok ? r.data.households : 0);
  }

  return (
    <PostingForm
      initial={initial}
      postingId={postingId}
      currentLogo={currentLogo}
      fields={fields}
      provinces={provinces}
      postingDays={postingDays}
      screeningMax={screeningMax}
      thresholds={thresholds}
      aiDraft={aiDraft}
      aiDraftLink={aiDraftLink}
      descriptionMin={descriptionMin}
      admin={{
        save: saveOnBehalfPostingAction,
        values: () => ({ ...behalf, feeMillion: Number(behalf.feeMillion.replace(",", ".")) }),
        panels: ({ errors, form, fill, clearError }) => {
          const change = <K extends keyof BehalfState>(key: K, value: BehalfState[K]) => {
            put(key, value);
            clearError(key);
          };
          const text = (
            key: "accountEmail" | "contactName" | "contactTitle" | "contactEmail" | "contactPhone" | "consentRef",
          ) => ({
            id: key,
            value: behalf[key],
            onChange: (e: React.ChangeEvent<HTMLInputElement>) => change(key, e.target.value),
          });
          const number = (v: string) => Number(v.replace(",", ".")) || null;
          const suggested = (PLAN_IDS as readonly string[]).includes(behalf.plan)
            ? suggestedFeeMillion(
                behalf.plan as (typeof PLAN_IDS)[number],
                { min: number(form.salaryMin), max: number(form.salaryMax) },
                partner,
              )
            : 0;
          return (
            <>
              <Panel title="Doanh nghiệp đề nghị đăng tin">
                <div className="flex flex-col gap-4">
                  {postingId ? null : (
                    <RadioGroup
                      aria-label="Doanh nghiệp"
                      value={behalf.mode}
                      onValueChange={(v) => change("mode", v as BehalfState["mode"])}
                      className="grid gap-2 sm:grid-cols-2"
                    >
                      {(
                        [
                          ["account", "Đã có tài khoản", "Tin gắn vào tài khoản đó, họ tự xem hồ sơ."],
                          ["external", "Chưa có tài khoản", "sharejob.vn nhận hồ sơ rồi gửi cho họ."],
                        ] as const
                      ).map(([value, label, hint]) => (
                        <Label
                          key={value}
                          htmlFor={`mode-${value}`}
                          className="flex cursor-pointer items-start gap-2.5 rounded-xl border bg-card px-3 py-2.5 font-normal"
                        >
                          <RadioGroupItem
                            id={`mode-${value}`}
                            value={value}
                            disabled={value === "external" && !canReceive}
                            className="mt-0.5"
                          />
                          <span className="flex flex-col gap-0.5">
                            <span className="font-semibold">{label}</span>
                            <span className="text-xs text-muted-foreground">{hint}</span>
                          </span>
                        </Label>
                      ))}
                    </RadioGroup>
                  )}
                  {behalf.mode === "account" ? (
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                        <div className="min-w-0 flex-1">
                          <TextField
                            label="Email đăng nhập của doanh nghiệp"
                            type="email"
                            maxLength={120}
                            error={errors.accountEmail}
                            {...text("accountEmail")}
                            onChange={(e) => {
                              change("accountEmail", e.target.value);
                              // Đổi email thì bỏ danh sách công ty của email cũ, tránh gắn nhầm mã số thuế
                              setCompanies(null);
                              setHouseholds(0);
                            }}
                            onKeyDown={(e) => {
                              // Enter ở ô này là tìm tài khoản, không phải đăng tin
                              if (e.key !== "Enter") return;
                              e.preventDefault();
                              if (behalf.accountEmail.trim() && !pending) void lookup();
                            }}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-10 sm:mt-5"
                          disabled={pending || !behalf.accountEmail.trim()}
                          onClick={lookup}
                        >
                          <Icon icon={Search01Icon} /> Tìm tài khoản
                        </Button>
                      </div>
                      {companies?.length ? (
                        <div className="flex flex-col gap-1.5">
                          <p className="text-sm text-muted-foreground">Chọn doanh nghiệp đã có để điền sẵn:</p>
                          <div className="flex flex-wrap gap-2">
                            {companies.map((c) => (
                              <Button
                                key={c.name}
                                type="button"
                                size="sm"
                                className="h-auto min-h-8 text-left whitespace-normal"
                                variant={form.companyName === c.name ? "secondary" : "outline"}
                                onClick={() =>
                                  fill({
                                    companyName: c.name,
                                    taxCode: c.taxCode,
                                    legalName: c.legalName,
                                    companyWebsite: c.website || form.companyWebsite,
                                  })
                                }
                              >
                                {c.name} · {c.verified ? "Đã xác minh" : "Chưa xác minh"}
                              </Button>
                            ))}
                          </div>
                        </div>
                      ) : companies && !households ? (
                        <p className="text-sm text-muted-foreground">
                          Tài khoản này chưa có doanh nghiệp nào. Tin sẽ chờ tới khi họ gửi hồ sơ xác minh.
                        </p>
                      ) : null}
                      {households ? (
                        <p className="text-sm text-muted-foreground">
                          Tài khoản này có hộ kinh doanh. Chưa đăng tin hộ cho hộ kinh doanh được vì số CCCD chỉ do chủ
                          hộ tự nhập.
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <div className="grid gap-3 md:grid-cols-2">
                        <TextField
                          label="Người nhận hồ sơ"
                          maxLength={80}
                          error={errors.contactName}
                          {...text("contactName")}
                        />
                        <TextField
                          label="Chức danh"
                          maxLength={80}
                          error={errors.contactTitle}
                          {...text("contactTitle")}
                        />
                        <TextField
                          label="Email công việc"
                          type="email"
                          maxLength={120}
                          error={errors.contactEmail}
                          {...text("contactEmail")}
                        />
                        <TextField
                          label="Số điện thoại (không bắt buộc)"
                          inputMode="tel"
                          maxLength={20}
                          error={errors.contactPhone}
                          {...text("contactPhone")}
                        />
                      </div>
                      <Choice
                        id="method"
                        label="Bạn đã xác nhận người đề nghị bằng"
                        value={behalf.method}
                        onChange={(v) => change("method", v as BehalfState["method"])}
                        options={Object.entries(METHOD_LABELS)}
                      />
                      <Tick
                        id="contactConsent"
                        checked={behalf.contactConsent}
                        onChange={(v) => change("contactConsent", v)}
                        error={errors.contactConsent}
                      >
                        Người liên hệ đã đồng ý để sharejob.vn lưu thông tin của họ, đăng tin này và gửi hồ sơ ứng viên
                        cho họ.
                      </Tick>
                      <TextField
                        label="Bằng chứng đồng ý của người liên hệ"
                        maxLength={160}
                        hint="Ví dụ: email ngày 19/12 lưu ở hộp thư tuyển hộ, hoặc số hợp đồng."
                        error={errors.consentRef}
                        {...text("consentRef")}
                      />
                      <Tick
                        id="identityChecked"
                        checked={behalf.identityChecked}
                        onChange={(v) => change("identityChecked", v)}
                        error={errors.identityChecked}
                      >
                        Tôi đã đối chiếu mã số thuế và tên pháp lý với đăng ký kinh doanh.
                      </Tick>
                    </div>
                  )}
                </div>
              </Panel>
              <Panel
                title="Tuyển hộ"
                description={
                  behalf.mode === "account"
                    ? "Doanh nghiệp nhận mức phí này trong tài khoản và phải tự tích đồng ý thì tuyển hộ mới mở."
                    : "Mức phí doanh nghiệp đã đồng ý ngoài hệ thống."
                }
              >
                <div className="grid gap-3 md:grid-cols-3">
                  <Choice
                    id="plan"
                    label="Nhóm phí"
                    value={behalf.plan}
                    onChange={(v) => change("plan", v)}
                    options={plans.map((p) => [p.id, p.name])}
                    error={errors.plan}
                  />
                  <TextField
                    id="feeMillion"
                    label="Phí mỗi người (triệu đồng)"
                    inputMode="decimal"
                    value={behalf.feeMillion}
                    error={errors.feeMillion}
                    hint={suggested > 0 ? `Gợi ý theo lương: ${String(suggested).replace(".", ",")} triệu.` : undefined}
                    onChange={(e) => change("feeMillion", e.target.value)}
                  />
                  <Choice
                    id="agreedBy"
                    label={behalf.mode === "account" ? "Doanh nghiệp đề nghị qua" : "Doanh nghiệp đã đồng ý qua"}
                    value={behalf.agreedBy}
                    onChange={(v) => change("agreedBy", v)}
                    options={Object.entries(AGREED_BY_LABELS)}
                    placeholder="Chọn cách xác nhận"
                    error={errors.agreedBy}
                  />
                </div>
              </Panel>
            </>
          );
        },
      }}
    />
  );
}
