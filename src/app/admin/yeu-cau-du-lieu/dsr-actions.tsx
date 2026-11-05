"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, ResponsiveDialog } from "@/components/dialogs";
import { acknowledgeDsr, closeDsr, executeEraseDsr, extendDsr } from "@/server/admin/dsr";
import { TextAreaField, TextField, useAction } from "../_components/client";

export function DsrActions({
  id,
  type,
  acknowledged,
  extended,
  maxExtend,
  canErase,
}: {
  id: string;
  type: string;
  acknowledged: boolean;
  extended: boolean;
  maxExtend: number;
  canErase: boolean;
}) {
  const { pending, run } = useAction();
  const [extOpen, setExtOpen] = React.useState(false);
  const [days, setDays] = React.useState(String(maxExtend));
  const [reason, setReason] = React.useState("");
  const [close, setClose] = React.useState<null | "COMPLETED" | "REJECTED">(null);
  const [note, setNote] = React.useState("");
  const [eraseOpen, setEraseOpen] = React.useState(false);

  return (
    <div className="flex flex-wrap gap-1.5 lg:max-w-72 lg:justify-end">
      {!acknowledged ? (
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => acknowledgeDsr({ id }))}>
          Xác nhận đã nhận
        </Button>
      ) : null}
      {canErase ? (
        <Button size="sm" variant="destructive" disabled={pending} onClick={() => setEraseOpen(true)}>
          Thực hiện xoá
        </Button>
      ) : null}
      <Button size="sm" variant="outline" disabled={pending} onClick={() => setClose("COMPLETED")}>
        Hoàn tất
      </Button>
      {!extended ? (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => setExtOpen(true)}>
          Gia hạn
        </Button>
      ) : null}
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => setClose("REJECTED")}>
        Từ chối
      </Button>

      <ResponsiveDialog
        open={extOpen}
        onOpenChange={setExtOpen}
        title="Gia hạn xử lý"
        description={`Chỉ gia hạn một lần, tối đa ${maxExtend} ngày. Người dùng sẽ nhận thông báo kèm lý do.`}
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setExtOpen(false)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || reason.trim().length < 10}
              onClick={async () => {
                const r = await run(() => extendDsr({ id, days: Number(days), reason }));
                if (r.ok) setExtOpen(false);
              }}
            >
              Gia hạn
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4 pb-2">
          <TextField
            id={`ext-days-${id}`}
            label="Số ngày gia hạn"
            type="number"
            min={1}
            max={maxExtend}
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
          <TextAreaField
            id={`ext-reason-${id}`}
            label="Lý do"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            hint="Ít nhất 10 ký tự, gửi kèm thông báo cho người dùng."
          />
        </div>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={close !== null}
        onOpenChange={(o) => !o && setClose(null)}
        title={close === "REJECTED" ? "Từ chối yêu cầu" : "Hoàn tất yêu cầu"}
        description={
          close === "REJECTED"
            ? "Chỉ từ chối khi có căn cứ pháp luật. Nêu rõ lý do để gửi cho người dùng."
            : type === "ERASE"
              ? "Với yêu cầu xoá, nên dùng nút Thực hiện xoá - yêu cầu tự hoàn tất khi xoá xong."
              : "Mô tả việc đã làm. Người dùng sẽ nhận email thông báo."
        }
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setClose(null)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || note.trim().length < 5}
              onClick={async () => {
                if (!close) return;
                const r = await run(() => closeDsr({ id, outcome: close, note }));
                if (r.ok) {
                  setClose(null);
                  setNote("");
                }
              }}
            >
              {close === "REJECTED" ? "Từ chối yêu cầu" : "Đánh dấu hoàn tất"}
            </Button>
          </>
        }
      >
        <div className="pb-2">
          <TextAreaField
            id={`close-note-${id}`}
            label="Ghi chú kết quả"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </ResponsiveDialog>

      <ConfirmDialog
        open={eraseOpen}
        onOpenChange={setEraseOpen}
        title="Xoá toàn bộ dữ liệu của người này?"
        description="Tài khoản, hồ sơ, CV và JD bị xoá vĩnh viễn. Bằng chứng đồng ý và nhật ký giữ ở dạng đã tách danh tính. Yêu cầu tự hoàn tất khi xoá xong."
        confirmLabel="Xoá vĩnh viễn"
        confirmText="XOA"
        reauth
        onConfirm={async (code) => (await run(() => executeEraseDsr({ id, code: code ?? "" }))).ok}
      />
    </div>
  );
}
