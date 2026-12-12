"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, toastResult } from "@/components/dialogs";
import { APPLICATION_WITHDRAW_NOTE } from "@/lib/job-application";
import { withdrawApplicationAction } from "@/server/jobapply/actions";

/** Rút hồ sơ đã nộp: hộp xác nhận nói rõ bản CV đã gửi sẽ bị xoá. */
export function WithdrawButton({ id, title, company }: { id: string; title: string; company: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Rút hồ sơ
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Rút hồ sơ này?"
        description={`Hồ sơ ứng tuyển "${title}" tại ${company} sẽ chuyển sang "Đã rút", lời nhắn của bạn cũng bị xoá. ${APPLICATION_WITHDRAW_NOTE} Bạn vẫn nộp lại được khi tin còn nhận hồ sơ.`}
        confirmLabel="Rút hồ sơ"
        onConfirm={async () => {
          const r = await withdrawApplicationAction(id);
          if (!toastResult(r)) return false;
          router.refresh();
        }}
      />
    </>
  );
}
