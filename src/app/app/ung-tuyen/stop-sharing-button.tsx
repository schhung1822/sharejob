"use client";

import * as React from "react";
import { useAction } from "@/app/admin/_components/client";
import { ConfirmDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { revokeReferralAction } from "@/server/collaborator/actions";

/** Rút đồng ý chia sẻ với người giới thiệu: hồ sơ vẫn nộp, chỉ người giới thiệu không còn thấy. */
export function StopSharingButton({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = React.useState(false);
  const { run } = useAction();
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        Ngừng chia sẻ
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive={false}
        title="Ngừng chia sẻ với người giới thiệu?"
        description={`${name} sẽ không còn thấy họ tên và trạng thái hồ sơ này, và không được tính là người giới thiệu. Hồ sơ của bạn vẫn được giữ nguyên ở nhà tuyển dụng. Bạn không bật lại được.`}
        confirmLabel="Ngừng chia sẻ"
        onConfirm={async () => (await run(() => revokeReferralAction(id))).ok}
      />
    </>
  );
}
