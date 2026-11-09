"use client";

import * as React from "react";
import { RotateClockwiseIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { ConfirmDialog } from "@/components/dialogs";
import { resetUserVerification } from "@/server/mcp/admin";
import { useAction } from "../../_components/client";

/** Nút "Đặt lại xác minh" (SĐT / email) cho khối Xác minh & MCP - quyền mcp.manage. */
export function VerificationReset({ userId, channel }: { userId: string; channel: "EMAIL" | "PHONE" }) {
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  const phone = channel === "PHONE";
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Icon icon={RotateClockwiseIcon} /> {phone ? "Đặt lại xác minh SĐT" : "Đặt lại xác minh email"}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={phone ? "Đặt lại xác minh số điện thoại?" : "Đặt lại xác minh email?"}
        description={
          phone
            ? "Dùng khi ứng viên mất số hoặc số bị tranh chấp. Số đã xác minh bị gỡ khỏi tài khoản, khoá MCP bị từ chối cho tới khi ứng viên xác minh lại (nếu cài đặt bắt buộc)."
            : "Ứng viên cần xác minh lại email. Khoá MCP bị từ chối cho tới khi xác minh xong (nếu cài đặt bắt buộc)."
        }
        confirmLabel="Đặt lại xác minh"
        destructive={false}
        onConfirm={async () => (await run(() => resetUserVerification({ userId, channel }))).ok}
      />
    </>
  );
}
