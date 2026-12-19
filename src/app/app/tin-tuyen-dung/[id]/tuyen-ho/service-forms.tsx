"use client";

import * as React from "react";
import { SentIcon } from "@hugeicons/core-free-icons";
import { useAction } from "@/app/admin/_components/client";
import { ConfirmDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { PlanId, SchedulePlan } from "@/lib/fee-schedule";
import { formatCurrency } from "@/lib/format";
import { buildServiceConsent } from "@/lib/recruiting";
import {
  cancelServiceRequestAction,
  confirmServiceFeeAction,
  requestServiceAction,
} from "@/server/recruiting/actions";
import type { PlanOption } from "@/server/recruiting/requests";
import { ScheduleTable } from "./schedule-table";

/** Ô đồng ý không bao giờ tích sẵn; chữ hiển thị đúng là chữ máy chủ dựng lại để đối chiếu. */
function ConsentRow({
  checked,
  onChange,
  text,
  error,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  text: string;
  error?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start gap-2.5">
        <Checkbox
          id="agreed"
          checked={checked}
          onCheckedChange={(v) => onChange(v === true)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "agreed-error" : undefined}
          className="mt-0.5"
        />
        <Label htmlFor="agreed" className="block text-sm leading-relaxed font-normal">
          {text}
        </Label>
      </div>
      {error ? (
        <p id="agreed-error" role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function RequestServiceForm({
  postingId,
  company,
  jobTitle,
  options,
  suggested,
}: {
  postingId: string;
  company: string;
  jobTitle: string;
  options: PlanOption[];
  suggested: PlanId;
}) {
  const { pending, run } = useAction();
  const [planId, setPlanId] = React.useState<string>(
    options.some((o) => o.plan.id === suggested) ? suggested : (options[0]?.plan.id ?? ""),
  );
  const [agreed, setAgreed] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const option = options.find((o) => o.plan.id === planId);
  if (!option) return null;
  const consentText = buildServiceConsent({ company, jobTitle, plan: option.plan, feeVnd: option.feeVnd });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => requestServiceAction({ postingId, plan: planId, agreed, consentText }));
    if (!r.ok) setError(r.fieldErrors?.agreed);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Nhóm phí</legend>
        <RadioGroup
          aria-label="Nhóm phí"
          value={planId}
          onValueChange={(v) => {
            setPlanId(v);
            // Đổi nhóm phí là đổi nội dung đồng ý: phải tích lại
            setAgreed(false);
          }}
          className="grid gap-2 sm:grid-cols-2"
        >
          {options.map((o) => (
            <Label
              key={o.plan.id}
              htmlFor={`plan-${o.plan.id}`}
              className="flex min-h-12 cursor-pointer items-start gap-2.5 rounded-xl border bg-card px-3 py-2.5 font-normal"
            >
              <RadioGroupItem id={`plan-${o.plan.id}`} value={o.plan.id} className="mt-0.5" />
              <span className="flex flex-col gap-0.5">
                <span className="font-semibold">{o.plan.name}</span>
                <span className="text-xs text-muted-foreground">
                  {o.feeVnd > 0 ? `Tạm tính ${formatCurrency(o.feeVnd)} mỗi người` : "sharejob.vn báo mức phí sau"} ·{" "}
                  {o.plan.guarantee}
                </span>
              </span>
            </Label>
          ))}
        </RadioGroup>
      </fieldset>
      <ScheduleTable plan={option.plan} feeVnd={option.feeVnd} />
      <ConsentRow
        checked={agreed}
        onChange={(v) => {
          setAgreed(v);
          setError(undefined);
        }}
        text={consentText}
        error={error}
      />
      <div className="flex justify-end">
        <Button type="submit" variant="brand" size="lg" disabled={pending}>
          <Icon icon={SentIcon} /> {pending ? "Đang gửi..." : "Gửi đề nghị tuyển hộ"}
        </Button>
      </div>
    </form>
  );
}

export function ConfirmFeeForm({
  postingId,
  company,
  jobTitle,
  schedule,
  feeVnd,
}: {
  postingId: string;
  company: string;
  jobTitle: string;
  schedule: SchedulePlan;
  feeVnd: number;
}) {
  const { pending, run } = useAction();
  const [agreed, setAgreed] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const consentText = buildServiceConsent({ company, jobTitle, plan: schedule, feeVnd });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => confirmServiceFeeAction({ postingId, agreed, consentText }));
    if (!r.ok) setError(r.fieldErrors?.agreed);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <ScheduleTable plan={schedule} feeVnd={feeVnd} />
      <ConsentRow
        checked={agreed}
        onChange={(v) => {
          setAgreed(v);
          setError(undefined);
        }}
        text={consentText}
        error={error}
      />
      <div className="flex justify-end">
        <Button type="submit" variant="brand" size="lg" disabled={pending}>
          {pending ? "Đang gửi..." : "Đồng ý mức phí"}
        </Button>
      </div>
    </form>
  );
}

export function CancelRequestButton({ postingId }: { postingId: string }) {
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" className="max-md:h-10" onClick={() => setOpen(true)}>
        Huỷ đề nghị
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive={false}
        title="Huỷ đề nghị tuyển hộ?"
        description="Tin vẫn hiển thị như thường. Bạn gửi đề nghị mới lúc nào cũng được."
        confirmLabel="Huỷ đề nghị"
        onConfirm={async () => (await run(() => cancelServiceRequestAction(postingId))).ok}
      />
    </>
  );
}
