"use client";

import * as React from "react";
import { useAction } from "@/app/admin/_components/client";
import { ConfirmDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { applyDirectlyAction } from "@/server/collaborator/headhunt-actions";

/** Bỏ bước duyệt: ngừng chia sẻ với người giới thiệu và chuyển hồ sơ thẳng cho nhà tuyển dụng. */
export function ApplyDirectlyButton({ id, company }: { id: string; company: string }) {
  const [open, setOpen] = React.useState(false);
  const { run } = useAction();
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        Nộp trực tiếp
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive={false}
        title={`Nộp trực tiếp cho ${company}?`}
        description="Hồ sơ và CV của bạn được chuyển ngay. Người giới thiệu không còn thấy hồ sơ này và nhận xét của họ bị xoá. Bạn không đổi lại được."
        confirmLabel="Nộp trực tiếp"
        onConfirm={async () => (await run(() => applyDirectlyAction(id))).ok}
      />
    </>
  );
}
