"use client";

import * as React from "react";
import { toast } from "sonner";
import { CheckmarkCircle02Icon, SentIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatNumber } from "@/lib/format";
import {
  ORDER_DETAIL_MAX,
  ORDER_PLANS,
  ORDER_PLAN_LABELS,
  orderMinHeads,
  serviceOrderSchema,
  type OrderPlan,
} from "@/lib/service-order";
import { submitServiceOrderAction } from "@/server/orders/actions";

const EMPTY = { companyName: "", contactName: "", phone: "", email: "", headcount: "", provinceSlug: "", detail: "" };
type TextKey = keyof typeof EMPTY;

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id} className="text-sm font-medium">
        {label}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/**
 * Đặt đơn tuyển dụng khu công nghiệp: không cần tài khoản. Ô đồng ý không tích sẵn; câu đồng ý do máy chủ dựng và máy
 * chủ kiểm tra lại khi nhận. Thẻ phí bên trên chọn sẵn nhóm bằng thuộc tính `data-order-plan`.
 */
export function OrderForm({
  provinces,
  minHeads,
  consentText,
}: {
  provinces: { slug: string; name: string }[];
  minHeads: { worker: number; technician: number };
  consentText: string;
}) {
  const [plan, setPlan] = React.useState<OrderPlan>("worker");
  const [values, setValues] = React.useState(EMPTY);
  const [consent, setConsent] = React.useState(false);
  const [website, setWebsite] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  React.useEffect(() => {
    const pick = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target.closest("[data-order-plan]") : null;
      const value = el?.getAttribute("data-order-plan");
      if (value === "worker" || value === "technician") {
        setPlan(value);
        setSent(false);
      }
    };
    document.addEventListener("click", pick);
    return () => document.removeEventListener("click", pick);
  }, []);

  const min = orderMinHeads(plan, { workerMinHeads: minHeads.worker, technicianMinHeads: minHeads.technician });
  const set = (key: TextKey, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };
  const input = (key: TextKey, props: React.ComponentProps<typeof Input> = {}) => (
    <Input
      id={`order-${key}`}
      value={values[key]}
      onChange={(e) => set(key, e.target.value)}
      aria-invalid={errors[key] ? true : undefined}
      aria-describedby={errors[key] ? `order-${key}-error` : undefined}
      {...props}
    />
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);
    const payload = { ...values, plan, consent, consentText, website };
    const parsed = serviceOrderSchema.safeParse(payload);
    const found: Record<string, string> = {};
    if (!parsed.success) for (const i of parsed.error.issues) found[i.path.join(".")] ||= i.message;
    if (!found.headcount && Number(values.headcount) < min)
      found.headcount = `Đơn tối thiểu ${formatNumber(min)} người.`;
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`order-${first}`)?.focus();
      return;
    }
    startTransition(async () => {
      const result = await submitServiceOrderAction(payload);
      if (result.ok) {
        setSent(true);
        setValues(EMPTY);
        setConsent(false);
        toast.success(result.message ?? "Đã nhận đơn.");
      } else {
        setErrors(result.fieldErrors ?? {});
        setServerError(result.error);
      }
    });
  }

  if (sent)
    return (
      <div role="status" className="flex flex-col items-start gap-3 rounded-3xl border bg-card p-6 md:p-8">
        <p className="flex items-center gap-2.5 text-lg font-semibold">
          <Icon icon={CheckmarkCircle02Icon} size={22} className="text-success-foreground" /> Đã nhận đơn của bạn
        </p>
        <p className="text-sm text-muted-foreground">
          Chúng tôi sẽ gọi hoặc nhắn Zalo theo số bạn để lại. Đơn này chưa phải hợp đồng và chưa phát sinh phí.
        </p>
        <Button type="button" variant="outline" onClick={() => setSent(false)}>
          Gửi đơn khác
        </Button>
      </div>
    );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-3xl border bg-card p-6 md:p-8">
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="order-plan" label="Nhóm cần tuyển" hint={`Đơn tối thiểu ${formatNumber(min)} người.`}>
          <Select value={plan} onValueChange={(v) => setPlan(v as OrderPlan)}>
            <SelectTrigger id="order-plan" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ORDER_PLANS.map((p) => (
                <SelectItem key={p} value={p}>
                  {ORDER_PLAN_LABELS[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="order-headcount" label="Số người cần tuyển" error={errors.headcount}>
          {input("headcount", { inputMode: "numeric", maxLength: 6 })}
        </Field>
        <Field id="order-companyName" label="Tên công ty" error={errors.companyName}>
          {input("companyName", { autoComplete: "organization", maxLength: 120 })}
        </Field>
        <Field id="order-provinceSlug" label="Tỉnh/thành làm việc" error={errors.provinceSlug}>
          <Select value={values.provinceSlug} onValueChange={(v) => set("provinceSlug", v)}>
            <SelectTrigger
              id="order-provinceSlug"
              className="w-full"
              aria-invalid={errors.provinceSlug ? true : undefined}
            >
              <SelectValue placeholder="Chọn tỉnh/thành" />
            </SelectTrigger>
            <SelectContent>
              {provinces.map((p) => (
                <SelectItem key={p.slug} value={p.slug}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="order-contactName" label="Họ tên người liên hệ" error={errors.contactName}>
          {input("contactName", { autoComplete: "name", maxLength: 80 })}
        </Field>
        <Field id="order-phone" label="Số điện thoại / Zalo" error={errors.phone}>
          {input("phone", { type: "tel", autoComplete: "tel", maxLength: 30 })}
        </Field>
        <Field id="order-email" label="Email (không bắt buộc)" error={errors.email}>
          {input("email", { type: "email", autoComplete: "email", maxLength: 120 })}
        </Field>
      </div>
      <Field
        id="order-detail"
        label="Mô tả đơn (không bắt buộc)"
        error={errors.detail}
        hint="Vị trí, ca làm, khu công nghiệp, thời điểm cần người. Không nhập số CCCD hay thông tin của người lao động."
      >
        <Textarea
          id="order-detail"
          rows={4}
          maxLength={ORDER_DETAIL_MAX}
          value={values.detail}
          onChange={(e) => set("detail", e.target.value)}
          aria-invalid={errors.detail ? true : undefined}
        />
      </Field>
      {/* Bẫy bot: ẩn với người dùng và trình đọc màn hình */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="order-website">Website</label>
        <input
          id="order-website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-start gap-3">
          <Checkbox
            id="order-consent"
            className="mt-0.5"
            checked={consent}
            onCheckedChange={(v) => {
              setConsent(v === true);
              setErrors((e) => ({ ...e, consent: "" }));
            }}
            aria-invalid={errors.consent ? true : undefined}
          />
          <Label htmlFor="order-consent" className="text-sm leading-relaxed font-normal">
            {consentText}
          </Label>
        </div>
        <a
          href="/bao-mat"
          target="_blank"
          rel="noopener noreferrer"
          className="w-fit pl-7 text-sm font-medium text-primary hover:underline"
        >
          Xem Chính sách bảo mật
        </a>
        {errors.consent ? (
          <p role="alert" className="text-sm text-destructive">
            {errors.consent}
          </p>
        ) : null}
      </div>
      {serverError ? (
        <p role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {serverError}
        </p>
      ) : null}
      <Button type="submit" size="lg" variant="brand" className="w-full sm:w-fit" disabled={pending}>
        <Icon icon={SentIcon} /> {pending ? "Đang gửi..." : "Gửi đơn"}
      </Button>
    </form>
  );
}
