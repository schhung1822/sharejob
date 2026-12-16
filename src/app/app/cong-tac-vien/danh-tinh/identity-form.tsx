"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { TextField, useAction } from "@/app/admin/_components/client";
import { ConfirmDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  deleteCollaboratorIdentityAction,
  saveCollaboratorIdentityAction,
} from "@/server/identity/collaborator-actions";

/** Form nhập họ tên và số CCCD. Số không bao giờ được gửi lại cho trình duyệt: lưu xong ô được xoá trống. */
export function IdentityForm({
  consentText,
  consentHash,
  replacing,
}: {
  consentText: string;
  consentHash: string;
  replacing: boolean;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [fullName, setFullName] = React.useState("");
  const [idNumber, setIdNumber] = React.useState("");
  const [consent, setConsent] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => saveCollaboratorIdentityAction({ fullName, idNumber, consent, consentHash }), {
      refresh: false,
    });
    if (r.ok) {
      setFullName("");
      setIdNumber("");
      setConsent(false);
      setErrors({});
      router.refresh();
      return;
    }
    const errs = r.fieldErrors ?? {};
    setErrors(errs);
    const first = ["fullName", "idNumber", "consent"].find((k) => errs[k]);
    if (first) document.getElementById(first)?.focus();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <TextField
          id="fullName"
          label="Họ tên trên CCCD"
          maxLength={80}
          autoComplete="off"
          value={fullName}
          error={errors.fullName}
          onChange={(e) => {
            setFullName(e.target.value);
            setErrors(({ fullName: _fixed, ...rest }) => rest);
          }}
        />
        <TextField
          id="idNumber"
          label="Số CCCD"
          placeholder="012345678901"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          maxLength={20}
          hint="12 số. Số CMND 9 số và hộ chiếu không nhận."
          value={idNumber}
          error={errors.idNumber}
          onChange={(e) => {
            setIdNumber(e.target.value);
            setErrors(({ idNumber: _fixed, ...rest }) => rest);
          }}
        />
      </div>
      <div className="flex items-start gap-2.5">
        <Checkbox
          id="consent"
          checked={consent}
          onCheckedChange={(v) => {
            setConsent(v === true);
            setErrors(({ consent: _fixed, ...rest }) => rest);
          }}
          aria-invalid={errors.consent ? true : undefined}
          aria-describedby={errors.consent ? "consent-error" : undefined}
          className="mt-0.5"
        />
        <Label htmlFor="consent" className="block text-sm leading-relaxed font-normal">
          {consentText}
        </Label>
      </div>
      {errors.consent ? (
        <p id="consent-error" role="alert" className="text-xs text-destructive">
          {errors.consent}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Xem thêm{" "}
        <Link href="/bao-mat" target="_blank" className="font-medium text-primary underline underline-offset-4">
          Chính sách bảo mật
        </Link>
        .
      </p>
      <div>
        <Button type="submit" variant="brand" size="lg" disabled={pending}>
          {pending ? "Đang lưu..." : replacing ? "Lưu thông tin mới" : "Lưu thông tin"}
        </Button>
      </div>
    </form>
  );
}

/** Xoá họ tên và số CCCD đã nhập (rút đồng ý). */
export function DeleteIdentityButton() {
  const router = useRouter();
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="lg" onClick={() => setOpen(true)}>
        <Icon icon={Delete02Icon} /> Xoá thông tin
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Xoá họ tên và số CCCD?"
        description="Thông tin bị xoá ngay và bạn rút đồng ý đã cho. Khi chương trình chi trả bắt đầu, bạn nhập lại nếu cần."
        confirmLabel="Xoá thông tin"
        onConfirm={async () => {
          const r = await run(() => deleteCollaboratorIdentityAction(), { refresh: false });
          if (!r.ok) return false;
          router.refresh();
        }}
      />
    </>
  );
}
