"use client";

import * as React from "react";
import { toast } from "sonner";
import { ConfirmDialog, ResponsiveDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  ROLE_INFO,
  ROLE_RESET_METHODS,
  ROLE_RESET_METHOD_LABELS,
  type AccountRole,
  type RoleResetMethod,
} from "@/lib/account-role";
import { resetCandidateRoles } from "@/server/admin/candidates";
import { useAction } from "../../_components/client";

/**
 * "Cho phép đổi vai trò": gỡ vai trò hiện có để người dùng tự chọn lại. Còn lý do chưa gỡ được (tin đang hiển thị, hồ sơ
 * ứng tuyển chưa rút) thì chỉ hiện lý do, không có nút gỡ.
 */
export function RoleResetDialog({
  userId,
  roles,
  blockers,
  open,
  onOpenChange,
}: {
  userId: string;
  roles: AccountRole[];
  blockers: string[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { run } = useAction();
  const [method, setMethod] = React.useState<RoleResetMethod | "">("");
  React.useEffect(() => {
    if (!open) setMethod("");
  }, [open]);
  const names = roles.map((r) => ROLE_INFO[r].label.toLowerCase()).join(", ");

  if (blockers.length) {
    return (
      <ResponsiveDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Chưa gỡ vai trò được"
        description={`Tài khoản này đang là ${names}.`}
        footer={
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
            Đã hiểu
          </Button>
        }
      >
        <ul className="flex flex-col gap-2 pb-2 text-sm">
          {blockers.map((b) => (
            <li key={b} className="rounded-xl border bg-muted/40 px-3 py-2">
              {b}
            </li>
          ))}
        </ul>
      </ResponsiveDialog>
    );
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Cho phép đổi vai trò?"
      description={`Tài khoản này đang là ${names}. Vai trò sẽ bị gỡ. Lần đăng nhập tới, người dùng tự chọn lại vai trò (cộng tác viên tự xác nhận đủ 18 tuổi). Bạn không chọn thay được.`}
      confirmLabel="Gỡ vai trò"
      destructive={false}
      onConfirm={async () => {
        if (!method) {
          toast.error("Chọn cách bạn đã xác nhận yêu cầu của người dùng.");
          return false;
        }
        return (await run(() => resetCandidateRoles({ userId, method }))).ok;
      }}
    >
      <fieldset className="flex flex-col gap-2 pb-2">
        <legend id="role-reset-legend" className="pb-1 text-sm font-medium">
          Bạn đã xác nhận yêu cầu bằng cách nào?
        </legend>
        <RadioGroup
          value={method}
          onValueChange={(v) => setMethod(v as RoleResetMethod)}
          aria-labelledby="role-reset-legend"
        >
          {ROLE_RESET_METHODS.map((m) => (
            <Label
              key={m}
              htmlFor={`role-reset-${m}`}
              className="flex min-h-10 cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 leading-snug font-normal has-[[data-state=checked]]:border-primary/50 has-[[data-state=checked]]:bg-primary/5"
            >
              <RadioGroupItem id={`role-reset-${m}`} value={m} className="mt-0.5" />
              {ROLE_RESET_METHOD_LABELS[m]}
            </Label>
          ))}
        </RadioGroup>
        <p className="text-xs text-muted-foreground">
          Nhật ký chỉ ghi vai trò bị gỡ và cách xác nhận, không ghi nội dung trao đổi.
        </p>
      </fieldset>
    </ConfirmDialog>
  );
}
