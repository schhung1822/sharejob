"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckmarkCircle02Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { ConfirmDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { COLLABORATOR_STATUS_LABELS } from "@/lib/identity-id";
import {
  deleteCollaboratorIdentityByAdminAction,
  markCollaboratorIdentityCheckedAction,
  revealCollaboratorIdAction,
} from "@/server/identity/collaborator-admin";
import { useAction } from "../../_components/client";
import { InfoRow, ToneBadge } from "../../_components/ui";
import { RevealIdButton } from "../../_components/reveal-id";

export type IdentitySummary = {
  status: "SUBMITTED" | "VERIFIED";
  /** Đã định dạng sẵn (giờ Việt Nam) */
  submittedAt: string;
  checkedAt: string | null;
  /** Số tài khoản khác nhập cùng số CCCD (so bằng mã băm) */
  sameId: number;
};

/**
 * Danh tính cộng tác viên ở chi tiết ứng viên - chỉ Chủ sở hữu (quyền identity.view) thấy khối này. Trang không chứa họ
 * tên hay số CCCD: muốn xem phải nhập mã 2FA, máy chủ ghi nhật ký rồi mới trả số.
 */
export function IdentityPanel({ userId, data }: { userId: string; data: IdentitySummary }) {
  const router = useRouter();
  const { run } = useAction();
  const [confirmCheck, setConfirmCheck] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  return (
    <Panel
      title="Danh tính cộng tác viên"
      description="Họ tên và số CCCD người này tự nhập (lưu mã hoá). Chỉ Chủ sở hữu xem được; mỗi lần xem ghi nhật ký."
    >
      <dl className="divide-y">
        <InfoRow label="Trạng thái">
          <ToneBadge tone={data.status === "VERIFIED" ? "success" : "warning"}>
            {COLLABORATOR_STATUS_LABELS[data.status]}
          </ToneBadge>
        </InfoRow>
        <InfoRow label="Nhập lúc">{data.submittedAt}</InfoRow>
        {data.checkedAt ? <InfoRow label="Đối chiếu lúc">{data.checkedAt}</InfoRow> : null}
        {data.sameId ? (
          <InfoRow label="Trùng số">
            <ToneBadge tone="warning">Số này còn có ở {data.sameId} tài khoản khác</ToneBadge>
          </InfoRow>
        ) : null}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <RevealIdButton
          title="Xem họ tên và số CCCD?"
          description="Chỉ Chủ sở hữu xem được. Lần xem này được ghi nhật ký (không kèm số). Số tự ẩn sau 60 giây."
          reveal={(code) => revealCollaboratorIdAction({ userId, code })}
        />
        {data.status === "SUBMITTED" ? (
          <Button type="button" variant="outline" size="lg" onClick={() => setConfirmCheck(true)}>
            <Icon icon={CheckmarkCircle02Icon} /> Đánh dấu đã đối chiếu
          </Button>
        ) : null}
        <Button type="button" variant="outline" size="lg" onClick={() => setConfirmDelete(true)}>
          <Icon icon={Delete02Icon} /> Xoá danh tính
        </Button>
      </div>
      <ConfirmDialog
        open={confirmCheck}
        onOpenChange={setConfirmCheck}
        title="Đánh dấu đã đối chiếu?"
        description="Bạn xác nhận đã xem số và họ tên (nút Xem số CCCD) và đối chiếu với giấy tờ của người này. Hệ thống chỉ lưu thời điểm và người đối chiếu."
        confirmLabel="Đánh dấu đã đối chiếu"
        destructive={false}
        onConfirm={async () => {
          const r = await run(() => markCollaboratorIdentityCheckedAction({ userId }), { refresh: false });
          if (!r.ok) return false;
          router.refresh();
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Xoá danh tính của cộng tác viên này?"
        description="Họ tên và số CCCD bị xoá ngay và không khôi phục được. Người này nhập lại được nếu cần."
        confirmLabel="Xoá danh tính"
        reauth
        onConfirm={async (code) => {
          const r = await run(() => deleteCollaboratorIdentityByAdminAction({ userId, code: code ?? "" }), {
            refresh: false,
          });
          if (!r.ok) return false;
          router.refresh();
        }}
      />
    </Panel>
  );
}
