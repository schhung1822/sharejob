"use client";

import * as React from "react";
import { toast } from "sonner";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { ConfirmDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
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
import { grantCandidateRole, revokeCandidateRoleGrant } from "@/server/admin/candidates";
import { useAction } from "../../_components/client";

const OPTION =
  "flex min-h-10 cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 leading-snug font-normal has-[[data-state=checked]]:border-primary/50 has-[[data-state=checked]]:bg-primary/5";

/**
 * "Mở thêm vai trò": cho phép tài khoản đã có vai trò thêm một vai trò khác (người dùng tự đăng ký chỉ được một). Ở đây
 * chỉ mở; chính người dùng xác nhận ở trang chọn vai trò thì vai trò mới có hiệu lực. Vai trò cũ giữ nguyên.
 */
export function RoleGrantDialog({
  userId,
  roles,
  grantable,
  open,
  onOpenChange,
}: {
  userId: string;
  /** Vai trò tài khoản đang có */
  roles: AccountRole[];
  /** Vai trò còn mở thêm được (chưa có, chưa được mở) */
  grantable: AccountRole[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { run } = useAction();
  const [role, setRole] = React.useState<AccountRole | "">("");
  const [method, setMethod] = React.useState<RoleResetMethod | "">("");
  // Chỉ còn một vai trò mở được thì chọn sẵn, người duyệt khỏi bấm thừa
  const only = grantable.length === 1 ? grantable[0] : "";
  React.useEffect(() => {
    setRole(open ? only : "");
    if (!open) setMethod("");
  }, [open, only]);
  const names = roles.map((r) => ROLE_INFO[r].label.toLowerCase()).join(", ");

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Mở thêm vai trò?"
      description={`Tài khoản này đang là ${names} và vẫn giữ vai trò đó. Bạn chỉ mở quyền thêm; người dùng tự xác nhận ở trang chọn vai trò thì mới có khu mới (cộng tác viên tự xác nhận đủ 18 tuổi).`}
      confirmLabel="Mở thêm vai trò"
      destructive={false}
      onConfirm={async () => {
        if (!role) {
          toast.error("Chọn vai trò cần mở thêm.");
          return false;
        }
        if (!method) {
          toast.error("Chọn cách bạn đã xác nhận yêu cầu của người dùng.");
          return false;
        }
        return (await run(() => grantCandidateRole({ userId, role, method }))).ok;
      }}
    >
      <div className="flex flex-col gap-4 pb-2">
        <fieldset className="flex flex-col gap-2">
          <legend id="role-grant-role" className="pb-1 text-sm font-medium">
            Vai trò mở thêm
          </legend>
          <RadioGroup value={role} onValueChange={(v) => setRole(v as AccountRole)} aria-labelledby="role-grant-role">
            {grantable.map((r) => (
              <Label key={r} htmlFor={`role-grant-${r}`} className={OPTION}>
                <RadioGroupItem id={`role-grant-${r}`} value={r} className="mt-0.5" />
                <span className="flex flex-col gap-0.5">
                  {ROLE_INFO[r].label}
                  <span className="text-xs text-muted-foreground">{ROLE_INFO[r].areaLabel}</span>
                </span>
              </Label>
            ))}
          </RadioGroup>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend id="role-grant-method" className="pb-1 text-sm font-medium">
            Bạn đã xác nhận yêu cầu bằng cách nào?
          </legend>
          <RadioGroup
            value={method}
            onValueChange={(v) => setMethod(v as RoleResetMethod)}
            aria-labelledby="role-grant-method"
          >
            {ROLE_RESET_METHODS.map((m) => (
              <Label key={m} htmlFor={`role-grant-method-${m}`} className={OPTION}>
                <RadioGroupItem id={`role-grant-method-${m}`} value={m} className="mt-0.5" />
                {ROLE_RESET_METHOD_LABELS[m]}
              </Label>
            ))}
          </RadioGroup>
          <p className="text-xs text-muted-foreground">
            Nhật ký chỉ ghi vai trò được mở và cách xác nhận, không ghi nội dung trao đổi.
          </p>
        </fieldset>
      </div>
    </ConfirmDialog>
  );
}

/** Vai trò đã mở, chờ người dùng xác nhận: nút thu hồi khi mở nhầm hoặc người dùng đổi ý. */
export function PendingRoleGrant({ userId, role, canEdit }: { userId: string; role: AccountRole; canEdit: boolean }) {
  const { run } = useAction();
  const [asking, setAsking] = React.useState(false);
  const label = ROLE_INFO[role].label;
  return (
    <span className="inline-flex items-center gap-0.5 rounded-4xl border border-dashed py-0.5 pr-0.5 pl-2.5 text-xs">
      {label} · chờ xác nhận
      {canEdit ? (
        <>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="max-md:size-10"
            aria-label={`Thu hồi vai trò ${label.toLowerCase()} đã mở`}
            title="Thu hồi"
            onClick={() => setAsking(true)}
          >
            <Icon icon={Cancel01Icon} />
          </Button>
          <ConfirmDialog
            open={asking}
            onOpenChange={setAsking}
            title={`Thu hồi vai trò ${label.toLowerCase()} đã mở?`}
            description="Người dùng chưa xác nhận nên chưa có khu mới. Thu hồi xong họ không thêm được vai trò này nữa; cần thì bạn mở lại sau."
            confirmLabel="Thu hồi"
            onConfirm={async () => (await run(() => revokeCandidateRoleGrant({ userId, role }))).ok}
          />
        </>
      ) : (
        <span className="w-2" />
      )}
    </span>
  );
}
