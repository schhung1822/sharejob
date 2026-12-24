"use client";

import * as React from "react";
import { useAction } from "@/app/admin/_components/client";
import { ConfirmDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { declineInviteAction } from "@/server/collaborator/headhunt-actions";

export function DeclineButton({
  code,
  name,
  erase,
}: {
  code: string;
  name: string;
  /** Lời mời không còn dùng được, chỉ còn nhận xét để xoá */ erase?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const { run } = useAction();
  return (
    <>
      <Button variant="ghost" size="lg" onClick={() => setOpen(true)}>
        {erase ? "Xoá nhận xét về tôi" : "Không quan tâm"}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive={false}
        title={erase ? "Xoá nhận xét về bạn?" : "Từ chối lời mời này?"}
        description={`Link ngừng dùng được và nhận xét về bạn bị xoá. ${name} chỉ biết lời mời không được nhận.`}
        confirmLabel={erase ? "Xoá nhận xét" : "Từ chối"}
        onConfirm={async () => (await run(() => declineInviteAction(code))).ok}
      />
    </>
  );
}
