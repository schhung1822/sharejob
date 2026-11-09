"use client";

import * as React from "react";
import type { McpKeyStatus } from "@prisma/client";
import { Activity03Icon, CancelCircleIcon, LockIcon, SquareUnlock02Icon, ViewIcon } from "@hugeicons/core-free-icons";
import { ConfirmDialog, MoreMenu } from "@/components/dialogs";
import { revokeKey, suspendKey, unsuspendKey } from "@/server/mcp/admin";
import { TextAreaField, useAction } from "../../_components/client";

type KeyRef = { id: string; prefix: string; status: McpKeyStatus };

/**
 * Menu thao tác cho 1 khoá MCP: xem chi tiết / nhật ký, tạm khoá, mở khoá, thu hồi (có ô lý do).
 * `label=""` = nút chỉ có icon (dùng trong hàng của bảng).
 */
export function KeyActionsMenu({
  keyRef,
  perms,
  label = "",
  links = true,
}: {
  keyRef: KeyRef;
  perms: { suspend: boolean; manage: boolean };
  label?: string;
  links?: boolean;
}) {
  const { run } = useAction();
  const [dialog, setDialog] = React.useState<null | "suspend" | "revoke">(null);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();

  React.useEffect(() => {
    if (!dialog) {
      setReason("");
      setError(undefined);
    }
  }, [dialog]);

  const items: Parameters<typeof MoreMenu>[0]["items"] = [
    ...(links
      ? [
          { label: "Xem chi tiết", icon: ViewIcon, href: `/admin/mcp/${keyRef.id}` },
          { label: "Xem nhật ký", icon: Activity03Icon, href: `/admin/mcp/nhat-ky?key=${keyRef.id}` },
        ]
      : []),
  ];
  const actions: typeof items = [];
  if (perms.suspend && keyRef.status === "ACTIVE")
    actions.push({ label: "Tạm khoá", icon: LockIcon, onSelect: () => setDialog("suspend") });
  if (perms.suspend && keyRef.status === "SUSPENDED")
    actions.push({
      label: "Mở khoá",
      icon: SquareUnlock02Icon,
      onSelect: () => void run(() => unsuspendKey({ id: keyRef.id })),
    });
  if (perms.manage && keyRef.status !== "REVOKED")
    actions.push({ label: "Thu hồi", icon: CancelCircleIcon, destructive: true, onSelect: () => setDialog("revoke") });
  if (items.length && actions.length) items.push("separator");
  items.push(...actions);
  if (!items.length) return null;

  const confirm = async () => {
    const fn = dialog === "revoke" ? revokeKey : suspendKey;
    const r = await run(() => fn({ id: keyRef.id, reason }));
    if (!r.ok) setError(r.fieldErrors?.reason);
    return r.ok;
  };

  return (
    <>
      <MoreMenu label={label} items={items} />
      <ConfirmDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog === "revoke" ? `Thu hồi khoá ${keyRef.prefix}…?` : `Tạm khoá ${keyRef.prefix}…?`}
        description={
          dialog === "revoke"
            ? "Khoá bị vô hiệu vĩnh viễn, không mở lại được. Ứng viên cần tạo khoá mới để kết nối lại."
            : "Ứng dụng AI dùng khoá này sẽ bị từ chối cho tới khi bạn mở khoá. Ứng viên thấy trạng thái tạm khoá."
        }
        confirmLabel={dialog === "revoke" ? "Thu hồi khoá" : "Tạm khoá"}
        destructive={dialog === "revoke"}
        onConfirm={confirm}
      >
        <TextAreaField
          id={`reason-${keyRef.id}`}
          label="Lý do"
          rows={3}
          maxLength={300}
          value={reason}
          error={error}
          hint="Ghi ngắn gọn, không ghi email, số điện thoại hay thông tin cá nhân. Lý do được lưu vào nhật ký kiểm toán."
          placeholder="VD: Dùng từ quá nhiều IP, nghi chia sẻ khoá"
          onChange={(e) => {
            setReason(e.target.value);
            setError(undefined);
          }}
        />
      </ConfirmDialog>
    </>
  );
}
