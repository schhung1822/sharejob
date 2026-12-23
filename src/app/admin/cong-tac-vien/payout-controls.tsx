"use client";

import * as React from "react";
import { toast } from "sonner";
import { Copy01Icon, Download04Icon, ViewIcon } from "@hugeicons/core-free-icons";
import { Field, TextField, downloadText, useAction } from "@/app/admin/_components/client";
import { ConfirmDialog, ReauthField, ResponsiveDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency } from "@/lib/format";
import { REJECT_REASONS, type RejectReason } from "@/lib/payout";
import {
  exportPayoutBatchAction,
  payWithdrawalAction,
  rejectWithdrawalAction,
  revealPayeeAction,
} from "@/server/collaborator/payout-admin";

/** Tài khoản hiện bao lâu thì tự ẩn (giây): người chi rời máy thì số không nằm lại trên màn hình. */
const AUTO_HIDE_SECONDS = 120;

type Revealed = { bank: string; number: string; holder: string; netVnd: number; memo: string };

function CopyRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className={mono ? "font-mono text-base tracking-wide wrap-anywhere" : "break-words"}>{value}</dd>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`Sao chép ${label.toLowerCase()}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            toast.success(`Đã sao chép ${label.toLowerCase()}.`);
          } catch {
            toast.error("Trình duyệt không cho sao chép. Bạn chép tay nhé.");
          }
        }}
      >
        <Icon icon={Copy01Icon} />
      </Button>
    </div>
  );
}

/**
 * "Xem tài khoản": nhập mã 2FA, máy chủ ghi nhật ký rồi mới trả tài khoản. Dữ liệu chỉ nằm trong state của hộp này
 * (không vào dữ liệu trang), tự ẩn sau 2 phút và bị xoá khỏi bộ nhớ trang khi đóng hộp.
 */
export function RevealPayeeButton({ withdrawalId, name }: { withdrawalId: string; name: string }) {
  const [asking, setAsking] = React.useState(false);
  const [shown, setShown] = React.useState<Revealed | null>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const wasShown = React.useRef(false);

  React.useEffect(() => {
    if (!shown) return;
    const t = window.setTimeout(() => setShown(null), AUTO_HIDE_SECONDS * 1000);
    return () => window.clearTimeout(t);
  }, [shown]);

  React.useEffect(() => {
    if (shown) wasShown.current = true;
    else if (wasShown.current) {
      wasShown.current = false;
      buttonRef.current?.focus();
    }
  }, [shown]);

  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        size="sm"
        variant="outline"
        className="max-md:h-10"
        aria-label={`Xem tài khoản nhận tiền của ${name}`}
        onClick={() => setAsking(true)}
      >
        <Icon icon={ViewIcon} /> Xem tài khoản
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        destructive={false}
        reauth
        title="Xem tài khoản nhận tiền?"
        description={`Của ${name}, để chuyển khoản cho yêu cầu này. Lần xem được ghi vào nhật ký kiểm toán.`}
        confirmLabel="Xem tài khoản"
        onConfirm={async (code) => {
          const r = await revealPayeeAction({ withdrawalId, code: code ?? "" });
          if (!r.ok) {
            toast.error(r.error);
            return false;
          }
          setShown(r.data);
        }}
      />
      <ResponsiveDialog
        open={shown !== null}
        onOpenChange={(o) => !o && setShown(null)}
        title={`Chuyển khoản cho ${name}`}
        description={`Tự ẩn sau ${AUTO_HIDE_SECONDS / 60} phút. Chuyển xong bạn bấm Đã chuyển ở dòng yêu cầu.`}
        footer={
          <Button variant="outline" size="lg" onClick={() => setShown(null)}>
            Đóng và ẩn tài khoản
          </Button>
        }
      >
        {shown ? (
          <dl className="flex flex-col gap-3 rounded-xl bg-muted px-4 py-3" data-testid="revealed-payee">
            <CopyRow label="Ngân hàng" value={shown.bank} />
            <CopyRow label="Số tài khoản" value={shown.number} mono />
            <CopyRow label="Tên chủ tài khoản" value={shown.holder} />
            <CopyRow label="Số tiền chuyển" value={formatCurrency(shown.netVnd)} mono />
            <CopyRow label="Nội dung chuyển khoản" value={shown.memo} mono />
          </dl>
        ) : null}
      </ResponsiveDialog>
    </>
  );
}

/** "Đã chuyển": chỉ bấm sau khi đã chuyển khoản. Cần mã 2FA; mã giao dịch ngân hàng là tuỳ chọn. */
export function PayWithdrawalButton({
  withdrawalId,
  name,
  netVnd,
  taxVnd,
  disabled,
}: {
  withdrawalId: string;
  name: string;
  netVnd: number;
  taxVnd: number;
  disabled?: boolean;
}) {
  const { pending, run } = useAction();
  const [open, setOpen] = React.useState(false);
  const [code, setCode] = React.useState("");
  const [bankRef, setBankRef] = React.useState("");
  const [error, setError] = React.useState<string>();
  React.useEffect(() => {
    if (!open) {
      setCode("");
      setBankRef("");
      setError(undefined);
    }
  }, [open]);
  const submit = async () => {
    const r = await run(() => payWithdrawalAction({ withdrawalId, code, bankRef }));
    if (r.ok) setOpen(false);
    else setError(r.fieldErrors?.bankRef);
  };
  return (
    <>
      <Button
        size="sm"
        className="max-md:h-10"
        disabled={disabled}
        aria-label={`Đã chuyển khoản cho ${name}`}
        onClick={() => setOpen(true)}
      >
        Đã chuyển
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={(o) => !pending && setOpen(o)}
        title={`Đã chuyển ${formatCurrency(netVnd)}?`}
        description={`Cho ${name}. ${
          taxVnd ? `Đã khấu trừ thuế ${formatCurrency(taxVnd)}. ` : ""
        }Chỉ bấm sau khi tiền đã rời tài khoản sharejob.vn. Không hoàn tác được.`}
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setOpen(false)} disabled={pending}>
              Huỷ
            </Button>
            <Button variant="brand" size="lg" onClick={submit} disabled={pending || !/^\d{6}$/.test(code)}>
              {pending ? "Đang lưu..." : "Ghi nhận đã chuyển"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4 pb-2">
          <TextField
            id={`bank-ref-${withdrawalId}`}
            label="Mã giao dịch ngân hàng (không bắt buộc)"
            hint="Để đối soát sau này. Chỉ chữ, số và dấu . - _ /"
            maxLength={40}
            autoComplete="off"
            spellCheck={false}
            className="[&_input]:font-mono"
            value={bankRef}
            error={error}
            onChange={(e) => {
              setBankRef(e.target.value);
              setError(undefined);
            }}
          />
          <ReauthField value={code} onChange={setCode} />
        </div>
      </ResponsiveDialog>
    </>
  );
}

/** "Không chi": chọn một lý do trong danh sách cố định; các khoản quay lại ví của cộng tác viên. */
export function RejectWithdrawalButton({ withdrawalId, name }: { withdrawalId: string; name: string }) {
  const { pending, run } = useAction();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState<RejectReason | "">("");
  const id = `reject-reason-${withdrawalId}`;
  const submit = async () => {
    const r = await run(() => rejectWithdrawalAction({ withdrawalId, reason }));
    if (r.ok) setOpen(false);
  };
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        className="max-md:h-10"
        aria-label={`Không chi yêu cầu của ${name}`}
        onClick={() => setOpen(true)}
      >
        Không chi
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={(o) => !pending && setOpen(o)}
        title={`Không chi yêu cầu của ${name}?`}
        description="Các khoản quay lại mục Khả dụng trong ví của cộng tác viên. Họ nhận email kèm lý do và gửi lại yêu cầu được."
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setOpen(false)} disabled={pending}>
              Huỷ
            </Button>
            <Button variant="destructive" size="lg" onClick={submit} disabled={pending || !reason}>
              {pending ? "Đang lưu..." : "Không chi"}
            </Button>
          </>
        }
      >
        <div className="pb-2">
          <Field id={id} label="Lý do" hint="Lý do này hiện cho cộng tác viên.">
            <Select value={reason} onValueChange={(v) => setReason(v as RejectReason)}>
              <SelectTrigger id={id} className="w-full">
                <SelectValue placeholder="Chọn lý do" />
              </SelectTrigger>
              <SelectContent>
                {(Object.entries(REJECT_REASONS) as [RejectReason, string][]).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </ResponsiveDialog>
    </>
  );
}

/** Xuất danh sách chi (CSV có số tài khoản) của mọi yêu cầu đang chờ. Cần mã 2FA, mỗi người trong tệp đều được ghi nhật ký. */
export function ExportPayoutBatchButton({ count }: { count: number }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="lg" disabled={!count} onClick={() => setOpen(true)}>
        <Icon icon={Download04Icon} /> Xuất danh sách chi
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive={false}
        reauth
        title="Xuất danh sách chi?"
        description="Tệp CSV gồm ngân hàng, số tài khoản, tên chủ tài khoản và số tiền của mọi yêu cầu đang chờ, dùng để chuyển khoản theo lô. Lần xuất được ghi nhật ký cho từng người. Chuyển xong bạn xoá tệp khỏi máy."
        confirmLabel="Xuất tệp"
        onConfirm={async (code) => {
          const r = await exportPayoutBatchAction({ code: code ?? "" });
          if (!r.ok) {
            toast.error(r.error);
            return false;
          }
          downloadText(r.data.csv, `danh-sach-chi-${new Date().toISOString().slice(0, 10)}.csv`);
          toast.success(`Đã xuất ${r.data.count} dòng.`);
        }}
      />
    </>
  );
}
