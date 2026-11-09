"use client";

import * as React from "react";
import type { McpKeyStatus } from "@prisma/client";
import { Activity03Icon, CancelCircleIcon, LockIcon, SquareUnlock02Icon, ViewIcon } from "@hugeicons/core-free-icons";
import { ConfirmDialog, MoreMenu, ResponsiveDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { revokeKey, suspendKey, unsuspendKey } from "@/server/mcp/admin";
import { Icon } from "@/components/icon";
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
  const { pending, run } = useAction();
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

  const reasonField = (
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
  );

  return (
    <>
      <MoreMenu label={label} ariaLabel={`Thao tác cho khoá ${keyRef.prefix}…`} items={items} />
      {/* Tạm khoá: đảo ngược được nên dùng nút viền cảnh báo, không dùng nút chính */}
      <ResponsiveDialog
        open={dialog === "suspend"}
        onOpenChange={(o) => !o && !pending && setDialog(null)}
        title={`Tạm khoá ${keyRef.prefix}…?`}
        description="Ứng dụng AI dùng khoá này sẽ bị từ chối cho tới khi bạn mở khoá. Ứng viên thấy trạng thái tạm khoá."
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setDialog(null)} disabled={pending}>
              Huỷ
            </Button>
            <Button
              variant="outline"
              size="lg"
              disabled={pending || reason.trim().length < 3}
              className="border-warning/50 bg-warning/10 text-warning-foreground hover:bg-warning/20"
              onClick={async () => {
                const r = await run(() => suspendKey({ id: keyRef.id, reason }));
                if (r.ok) setDialog(null);
                else setError(r.fieldErrors?.reason);
              }}
            >
              <Icon icon={LockIcon} /> {pending ? "Đang xử lý..." : "Tạm khoá"}
            </Button>
          </>
        }
      >
        <div className="pb-2">{reasonField}</div>
      </ResponsiveDialog>
      <ConfirmDialog
        open={dialog === "revoke"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Thu hồi khoá ${keyRef.prefix}…?`}
        description="Khoá bị vô hiệu vĩnh viễn, không mở lại được. Ứng viên cần tạo khoá mới để kết nối lại."
        confirmLabel="Thu hồi khoá"
        reauth
        onConfirm={async (code) => {
          const r = await run(() => revokeKey({ id: keyRef.id, reason, code: code ?? "" }));
          if (!r.ok) setError(r.fieldErrors?.reason);
          return r.ok;
        }}
      >
        {reasonField}
      </ConfirmDialog>
    </>
  );
}
