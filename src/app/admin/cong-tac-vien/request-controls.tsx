"use client";

import * as React from "react";
import { Field, TextField, useAction } from "@/app/admin/_components/client";
import { ResponsiveDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format";
import { Textarea } from "@/components/ui/textarea";
import { approveServiceRequestAction, rejectServiceRequestAction } from "@/server/recruiting/actions";

export function ApproveRequestButton({
  postingId,
  title,
  feeMillion,
  agreedMillion,
  company,
  quotedMillion,
}: {
  postingId: string;
  title: string;
  feeMillion: number;
  /** Mức doanh nghiệp đã tích đồng ý; 0 = chưa có */
  agreedMillion: number;
  company: string;
  /** Mức đã gửi cho doanh nghiệp và đang chờ họ đồng ý (null = chưa gửi) */
  quotedMillion: number | null;
}) {
  const { pending, run } = useAction();
  const [open, setOpen] = React.useState(false);
  const [fee, setFee] = React.useState(feeMillion ? String(feeMillion) : "");
  const [error, setError] = React.useState<string>();
  const same = agreedMillion > 0 && Number(fee) === agreedMillion;
  const quoted = quotedMillion !== null;
  const unchanged = quoted && Number(fee) === quotedMillion;
  const note = same
    ? "Đúng mức doanh nghiệp đã đồng ý: tin được mở tuyển hộ ngay."
    : unchanged
      ? "Mức này đã gửi cho doanh nghiệp, đang chờ họ đồng ý."
      : agreedMillion > 0
        ? "Khác mức doanh nghiệp đã đồng ý: doanh nghiệp phải đồng ý mức này thì tin mới được mở."
        : "Doanh nghiệp chưa thấy mức phí nào: họ phải đồng ý mức bạn gửi thì tin mới được mở.";
  const submit = async () => {
    const r = await run(() => approveServiceRequestAction({ postingId, feeMillion: Number(fee) }));
    if (r.ok) setOpen(false);
    else setError(r.fieldErrors?.feeMillion);
  };
  return (
    <>
      <Button
        size="sm"
        variant={quoted ? "outline" : "default"}
        className="max-md:h-10"
        aria-label={`${quoted ? "Đổi mức phí" : "Duyệt đề nghị"} ${title} · ${company}`}
        onClick={() => setOpen(true)}
      >
        {quoted ? "Đổi mức phí" : "Duyệt"}
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={quoted ? "Đổi mức phí đã gửi" : "Duyệt đề nghị tuyển hộ"}
        description={`${title} · ${company}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button onClick={submit} disabled={pending || !Number(fee) || unchanged}>
              {pending ? "Đang lưu..." : same ? "Mở tuyển hộ" : "Gửi mức phí"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 py-1">
          {agreedMillion > 0 ? (
            <p className="text-sm">
              Doanh nghiệp đã đồng ý: <strong>{formatCurrency(agreedMillion * 1_000_000)}</strong>
            </p>
          ) : null}
          <TextField
            id="feeMillion"
            label="Phí doanh nghiệp trả (triệu đồng)"
            type="number"
            min={0}
            step="0.5"
            value={fee}
            error={error}
            onChange={(e) => {
              setFee(e.target.value);
              setError(undefined);
            }}
          />
          <p role="status" className="text-sm text-muted-foreground">
            {note}
          </p>
        </div>
      </ResponsiveDialog>
    </>
  );
}

export function RejectRequestButton({ postingId, title }: { postingId: string; title: string }) {
  const { pending, run } = useAction();
  const [open, setOpen] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string>();
  const submit = async () => {
    const r = await run(() => rejectServiceRequestAction({ postingId, note }));
    if (r.ok) setOpen(false);
    else setError(r.fieldErrors?.note);
  };
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="max-md:h-10"
        aria-label={`Từ chối đề nghị ${title}`}
        onClick={() => setOpen(true)}
      >
        Từ chối
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title="Từ chối đề nghị tuyển hộ"
        description={title}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button variant="destructive" onClick={submit} disabled={pending || note.trim().length < 5}>
              {pending ? "Đang lưu..." : "Từ chối đề nghị"}
            </Button>
          </>
        }
      >
        <div className="py-1">
          <Field id="note" label="Lý do (doanh nghiệp sẽ đọc)" error={error}>
            <Textarea
              id="note"
              rows={3}
              maxLength={300}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setError(undefined);
              }}
            />
          </Field>
        </div>
      </ResponsiveDialog>
    </>
  );
}
