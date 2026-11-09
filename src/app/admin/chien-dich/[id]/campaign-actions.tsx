"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Cancel01Icon, Delete02Icon, RefreshIcon, SentIcon } from "@hugeicons/core-free-icons";
import { cancelCampaign, deleteCampaign, launchCampaign } from "@/server/messaging/actions";
import { ConfirmDialog, MoreMenu, toastResult } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";

export function CampaignActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [dialog, setDialog] = React.useState<"launch" | "cancel" | "delete" | null>(null);
  const canCancel = ["DRAFT", "SCHEDULED", "SENDING"].includes(status);
  const canDelete = ["DRAFT", "CANCELLED"].includes(status);
  return (
    <>
      <MoreMenu
        items={[
          { label: "Làm mới số liệu", icon: RefreshIcon, onSelect: () => router.refresh() },
          ...(canCancel && status !== "DRAFT"
            ? [{ label: "Huỷ chiến dịch", icon: Cancel01Icon, destructive: true, onSelect: () => setDialog("cancel") }]
            : []),
          ...(canDelete
            ? [{ label: "Xoá chiến dịch", icon: Delete02Icon, destructive: true, onSelect: () => setDialog("delete") }]
            : []),
        ]}
      />
      {status === "DRAFT" ? (
        <Button variant="brand" size="lg" onClick={() => setDialog("launch")}>
          <Icon icon={SentIcon} /> Gửi chiến dịch
        </Button>
      ) : null}
      <ConfirmDialog
        open={dialog === "launch"}
        onOpenChange={(o) => !o && setDialog(null)}
        destructive={false}
        reauth
        title="Gửi chiến dịch này?"
        description="Danh sách người nhận được chốt tại thời điểm gửi, theo phân khúc đã lưu."
        confirmLabel="Xác nhận gửi"
        onConfirm={async (code) => {
          const r = await launchCampaign({ id, code: code ?? "" });
          if (toastResult(r)) router.refresh();
          else return false;
        }}
      />
      <ConfirmDialog
        open={dialog === "cancel"}
        onOpenChange={(o) => !o && setDialog(null)}
        reauth
        title="Huỷ chiến dịch?"
        description="Các tin chưa gửi sẽ bị bỏ qua. Tin đã gửi không thu hồi được."
        confirmLabel="Huỷ chiến dịch"
        onConfirm={async (code) => {
          const r = await cancelCampaign({ id, code: code ?? "" });
          if (toastResult(r)) router.refresh();
          else return false;
        }}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(o) => !o && setDialog(null)}
        reauth
        title="Xoá chiến dịch?"
        description="Chiến dịch và cấu hình sẽ bị xoá. Nhật ký gửi (nếu có) vẫn được giữ."
        confirmLabel="Xoá chiến dịch"
        onConfirm={async (code) => {
          const r = await deleteCampaign({ id, code: code ?? "" });
          if (toastResult(r)) router.push("/admin/chien-dich");
          else return false;
        }}
      />
    </>
  );
}
