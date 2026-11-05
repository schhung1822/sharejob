"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { ConfirmDialog, toastResult } from "@/components/dialogs";
import { deleteCvAction } from "@/server/cv/actions";

export function DeleteCvButton({ cvId, title, redirectTo }: { cvId: string; title: string; redirectTo?: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="ghost" size="icon-sm" aria-label={`Xoá CV ${title}`} onClick={() => setOpen(true)}>
        <Icon icon={Delete02Icon} />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Xoá CV này?"
        description={`CV "${title}" và JD đi kèm sẽ bị xoá vĩnh viễn. Hồ sơ của bạn không bị ảnh hưởng.`}
        confirmLabel="Xoá CV"
        onConfirm={async () => {
          const r = await deleteCvAction(cvId);
          if (!toastResult(r)) return false;
          if (redirectTo) router.push(redirectTo);
          router.refresh();
        }}
      />
    </>
  );
}
