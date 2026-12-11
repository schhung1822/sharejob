"use client";

import * as React from "react";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { ResponsiveDialog } from "@/components/dialogs";
import { approveJobPostingAction, rejectJobPostingAction } from "@/server/jobposting/admin";
import { TextAreaField, TextField, useAction } from "../_components/client";

export function ReviewActions({
  id,
  version,
  title,
  status,
}: {
  id: string;
  version: string;
  title: string;
  status: "PENDING" | "PUBLISHED";
}) {
  const { pending, run } = useAction();
  const [open, setOpen] = React.useState<"approve" | "reject" | null>(null);
  const [coordinates, setCoordinates] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const published = status === "PUBLISHED";
  const rejectLabel = published ? "Gỡ tin" : "Từ chối";

  async function submit(kind: "approve" | "reject") {
    const r = await run(() =>
      kind === "approve"
        ? approveJobPostingAction({ id, version, coordinates })
        : rejectJobPostingAction({ id, version, reason }),
    );
    if (r.ok) setOpen(null);
    else setErrors(r.fieldErrors ?? {});
  }

  return (
    <div className="flex flex-wrap gap-2">
      {!published ? (
        <Button size="sm" onClick={() => setOpen("approve")}>
          <Icon icon={CheckmarkCircle02Icon} /> Duyệt
        </Button>
      ) : null}
      <Button size="sm" variant="outline" onClick={() => setOpen("reject")}>
        {rejectLabel}
      </Button>

      <ResponsiveDialog
        open={open === "approve"}
        onOpenChange={(o) => !pending && !o && setOpen(null)}
        title="Duyệt và hiển thị tin này?"
        description={`Bạn đã kiểm tra website công ty và nội dung tin "${title}".`}
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setOpen(null)} disabled={pending}>
              Huỷ
            </Button>
            <Button variant="brand" size="lg" onClick={() => submit("approve")} disabled={pending}>
              {pending ? "Đang duyệt..." : "Duyệt tin"}
            </Button>
          </>
        }
      >
        <TextField
          id={`coords-${id}`}
          label="Toạ độ nơi làm việc (không bắt buộc)"
          placeholder="21.0285, 105.8542"
          hint="Chép từ bản đồ theo đúng địa chỉ trên tin. Để trống thì tin không có chấm trên bản đồ đường phố."
          value={coordinates}
          error={errors.coordinates}
          onChange={(e) => {
            setCoordinates(e.target.value);
            setErrors({});
          }}
        />
      </ResponsiveDialog>

      <ResponsiveDialog
        open={open === "reject"}
        onOpenChange={(o) => !pending && !o && setOpen(null)}
        title={published ? "Gỡ tin đang hiển thị?" : "Từ chối tin này?"}
        description="Người đăng sẽ thấy lý do, sửa tin rồi gửi duyệt lại."
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setOpen(null)} disabled={pending}>
              Huỷ
            </Button>
            <Button
              variant="destructive"
              size="lg"
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => submit("reject")}
              disabled={pending}
            >
              {pending ? "Đang xử lý..." : rejectLabel}
            </Button>
          </>
        }
      >
        <TextAreaField
          id={`reason-${id}`}
          label="Lý do"
          rows={3}
          maxLength={300}
          placeholder="Ví dụ: Website công ty không mở được."
          value={reason}
          error={errors.reason}
          onChange={(e) => {
            setReason(e.target.value);
            setErrors({});
          }}
        />
      </ResponsiveDialog>
    </div>
  );
}
