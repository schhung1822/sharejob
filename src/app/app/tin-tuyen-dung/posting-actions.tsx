"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { ConfirmDialog, toastResult } from "@/components/dialogs";
import { closeJobPostingAction, deleteJobPostingAction } from "@/server/jobposting/actions";

export function PostingActions({ id, title, open }: { id: string; title: string; open: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = React.useState<"close" | "delete" | null>(null);
  const done = (ok: boolean) => {
    if (!ok) return false;
    router.refresh();
  };
  return (
    <>
      {open ? (
        <Button variant="outline" size="sm" onClick={() => setAsking("close")}>
          Đóng tin
        </Button>
      ) : null}
      <Button variant="ghost" size="icon-sm" aria-label={`Xoá tin ${title}`} onClick={() => setAsking("delete")}>
        <Icon icon={Delete02Icon} />
      </Button>
      <ConfirmDialog
        open={asking === "close"}
        onOpenChange={(o) => !o && setAsking(null)}
        title="Đóng tin này?"
        description={`Tin "${title}" sẽ không còn hiển thị. Bạn sửa và gửi duyệt lại được bất cứ lúc nào.`}
        confirmLabel="Đóng tin"
        destructive={false}
        onConfirm={async () => done(toastResult(await closeJobPostingAction(id)))}
      />
      <ConfirmDialog
        open={asking === "delete"}
        onOpenChange={(o) => !o && setAsking(null)}
        title="Xoá tin này?"
        description={`Tin "${title}" sẽ bị xoá vĩnh viễn.`}
        confirmLabel="Xoá tin"
        onConfirm={async () => done(toastResult(await deleteJobPostingAction(id)))}
      />
    </>
  );
}
