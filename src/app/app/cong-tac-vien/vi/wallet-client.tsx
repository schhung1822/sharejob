"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Delete02Icon, Logout03Icon, MoneySend01Icon } from "@hugeicons/core-free-icons";
import { Field, TextField, useAction } from "@/app/admin/_components/client";
import { ConfirmDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency } from "@/lib/format";
import { normalizeHolder } from "@/lib/payout";
import {
  cancelWithdrawalAction,
  deletePayeeAction,
  leaveProgramAction,
  requestWithdrawalAction,
  savePayeeAction,
} from "@/server/collaborator/payout";

/** Nút chính của trang: rút toàn bộ số đang khả dụng. Hộp xác nhận nêu rõ số trước thuế, thuế và số thực nhận. */
export function WithdrawButton({
  grossVnd,
  taxVnd,
  netVnd,
  account,
  payoutNote,
  disabled,
}: {
  grossVnd: number;
  taxVnd: number;
  netVnd: number;
  /** "Ngân hàng ••••1234" */
  account: string | null;
  payoutNote: string;
  disabled: boolean;
}) {
  const router = useRouter();
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button type="button" variant="brand" size="lg" disabled={disabled} onClick={() => setOpen(true)}>
        <Icon icon={MoneySend01Icon} /> Rút tiền
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive={false}
        title="Gửi yêu cầu rút tiền?"
        description="Bạn rút toàn bộ số đang khả dụng trong một lần. sharejob.vn chuyển khoản vào tài khoản bên dưới."
        confirmLabel="Gửi yêu cầu"
        onConfirm={async () => {
          const r = await run(() => requestWithdrawalAction({ expectedVnd: grossVnd }), { refresh: false });
          router.refresh();
          if (!r.ok) return false;
        }}
      >
        <dl className="flex flex-col gap-2 rounded-xl border p-3 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">Số rút</dt>
            <dd className="font-mono tabular">{formatCurrency(grossVnd)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">Thuế thu nhập cá nhân khấu trừ</dt>
            <dd className="font-mono tabular">{taxVnd ? `- ${formatCurrency(taxVnd)}` : formatCurrency(0)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 border-t pt-2 font-semibold">
            <dt>Thực nhận</dt>
            <dd className="font-mono tabular">{formatCurrency(netVnd)}</dd>
          </div>
          {account ? (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-muted-foreground">Chuyển vào</dt>
              <dd className="min-w-0 text-right wrap-anywhere">{account}</dd>
            </div>
          ) : null}
        </dl>
        <p className="text-sm text-muted-foreground">{payoutNote}</p>
      </ConfirmDialog>
    </>
  );
}

export function CancelWithdrawalButton({ id }: { id: string }) {
  const router = useRouter();
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="lg" onClick={() => setOpen(true)}>
        Huỷ yêu cầu
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Huỷ yêu cầu rút này?"
        description="Các khoản quay lại mục Khả dụng, bạn gửi yêu cầu mới bất cứ lúc nào. Nếu sharejob.vn đã chuyển khoản thì không huỷ được."
        confirmLabel="Huỷ yêu cầu"
        onConfirm={async () => {
          const r = await run(() => cancelWithdrawalAction(id), { refresh: false });
          router.refresh();
          if (!r.ok) return false;
        }}
      />
    </>
  );
}

/**
 * Form tài khoản nhận tiền. Số tài khoản không bao giờ được gửi lại cho trình duyệt (trang chỉ có bốn số cuối) nên đổi
 * tài khoản là nhập lại cả ba ô; lưu xong các ô được xoá trống.
 */
export function PayeeForm({
  banks,
  consentText,
  consentHash,
  replacing,
  locked,
}: {
  banks: string[];
  consentText: string;
  consentHash: string;
  replacing: boolean;
  /** Đang có yêu cầu rút chờ chuyển khoản: chưa đổi được nơi nhận */
  locked: boolean;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [bank, setBank] = React.useState("");
  const [number, setNumber] = React.useState("");
  const [holder, setHolder] = React.useState("");
  const [consent, setConsent] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const clear = (key: string) => setErrors(({ [key]: _fixed, ...rest }) => rest);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => savePayeeAction({ bank, number, holder, consent, consentHash }), { refresh: false });
    if (r.ok) {
      setBank("");
      setNumber("");
      setHolder("");
      setConsent(false);
      setErrors({});
      router.refresh();
      return;
    }
    const errs = r.fieldErrors ?? {};
    setErrors(errs);
    const first = ["bank", "number", "holder", "payee-consent"].find(
      (k) => errs[k === "payee-consent" ? "consent" : k],
    );
    if (first) document.getElementById(first)?.focus();
  }

  if (locked)
    return (
      <p role="note" className="rounded-xl border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
        Bạn đang có yêu cầu rút chờ chuyển khoản nên chưa đổi được tài khoản nhận tiền. Huỷ yêu cầu rồi đổi nhé.
      </p>
    );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Field id="bank" label="Ngân hàng" error={errors.bank}>
          <Select
            value={bank}
            onValueChange={(v) => {
              setBank(v);
              clear("bank");
            }}
          >
            <SelectTrigger id="bank" className="w-full" aria-invalid={errors.bank ? true : undefined}>
              <SelectValue placeholder="Chọn ngân hàng" />
            </SelectTrigger>
            <SelectContent>
              {banks.map((b) => (
                <SelectItem key={b} value={b}>
                  {b}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <TextField
          id="number"
          label="Số tài khoản"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          maxLength={30}
          hint="6 đến 19 chữ số. Không nhập số thẻ."
          className="[&_input]:font-mono"
          value={number}
          error={errors.number}
          onChange={(e) => {
            setNumber(e.target.value);
            clear("number");
          }}
        />
        <TextField
          id="holder"
          label="Tên chủ tài khoản"
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          hint="Viết không dấu như ngân hàng ghi. Phải là tài khoản của chính bạn."
          value={holder}
          error={errors.holder}
          onChange={(e) => {
            setHolder(e.target.value);
            clear("holder");
          }}
          onBlur={() => setHolder((v) => normalizeHolder(v))}
        />
      </div>
      <div className="flex items-start gap-2.5">
        <Checkbox
          id="payee-consent"
          checked={consent}
          onCheckedChange={(v) => {
            setConsent(v === true);
            clear("consent");
          }}
          aria-invalid={errors.consent ? true : undefined}
          aria-describedby={errors.consent ? "payee-consent-error" : undefined}
          className="mt-0.5"
        />
        <Label htmlFor="payee-consent" className="block min-w-0 text-sm leading-relaxed font-normal">
          {consentText}
        </Label>
      </div>
      {errors.consent ? (
        <p id="payee-consent-error" role="alert" className="text-xs text-destructive">
          {errors.consent}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Xem thêm{" "}
        <Link href="/bao-mat" target="_blank" className="font-medium text-primary underline underline-offset-4">
          Chính sách bảo mật
        </Link>
        . Mỗi lần đổi tài khoản, bạn nhận một email báo về địa chỉ đăng nhập.
      </p>
      <div>
        <Button type="submit" variant="outline" size="lg" disabled={pending}>
          {pending ? "Đang lưu..." : replacing ? "Lưu tài khoản mới" : "Lưu tài khoản"}
        </Button>
      </div>
    </form>
  );
}

export function DeletePayeeButton({ hasPending }: { hasPending: boolean }) {
  const router = useRouter();
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="lg" onClick={() => setOpen(true)}>
        <Icon icon={Delete02Icon} /> Xoá tài khoản
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Xoá tài khoản nhận tiền?"
        description={
          hasPending
            ? "Tài khoản bị xoá ngay, bạn rút đồng ý đã cho và yêu cầu rút đang chờ bị huỷ. Khoản hoa hồng vẫn còn trong ví."
            : "Tài khoản bị xoá ngay và bạn rút đồng ý đã cho. Khoản hoa hồng vẫn còn trong ví, muốn rút bạn thêm lại tài khoản."
        }
        confirmLabel="Xoá tài khoản"
        onConfirm={async () => {
          const r = await run(() => deletePayeeAction(), { refresh: false });
          router.refresh();
          if (!r.ok) return false;
        }}
      />
    </>
  );
}

export function LeaveProgramButton() {
  const router = useRouter();
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="lg" onClick={() => setOpen(true)}>
        <Icon icon={Logout03Icon} /> Rời chương trình
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Rời chương trình cộng tác viên?"
        description="Link giới thiệu ngừng hoạt động; tên hiển thị, lượt giới thiệu, tài khoản nhận tiền và danh tính đã nhập bị xoá. Các lần chi đã nhận vẫn được giữ làm chứng từ. Bạn đăng ký lại được sau này."
        confirmLabel="Rời chương trình"
        confirmText="RỜI"
        onConfirm={async () => {
          const r = await run(() => leaveProgramAction({ confirm: true }), { refresh: false });
          if (!r.ok) return false;
          router.push("/app/cong-tac-vien");
          router.refresh();
        }}
      />
    </>
  );
}
