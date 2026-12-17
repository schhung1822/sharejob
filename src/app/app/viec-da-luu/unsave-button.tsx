"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { toastResult } from "@/components/dialogs";
import { SAVED_TOAST } from "@/lib/saved-jobs";
import { setSavedJobAction } from "@/server/savedjob/actions";

/** Bỏ lưu một việc khỏi danh sách (không cần xác nhận: lưu lại được bất cứ lúc nào nếu tin còn hiển thị). */
export function UnsaveButton({ postingId, title }: { postingId: string; title: string }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={busy}
      aria-label={`Bỏ lưu việc: ${title}`}
      className="max-md:h-10"
      onClick={async () => {
        setBusy(true);
        try {
          const r = await setSavedJobAction({ postingId, saved: false });
          if (toastResult(r, SAVED_TOAST.unsaved)) router.refresh();
        } finally {
          setBusy(false);
        }
      }}
    >
      Bỏ lưu
    </Button>
  );
}
