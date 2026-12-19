"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/app/admin/_components/client";
import { ConfirmDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { eraseManagedContactAction } from "@/server/recruiting/managed";

export function EraseContactButton({ employerId, company }: { employerId: string; company: string }) {
  const router = useRouter();
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" className="max-md:h-10" onClick={() => setOpen(true)}>
        Xoá thông tin người liên hệ
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Xoá thông tin người liên hệ?"
        description={`Dùng khi người liên hệ yêu cầu xoá. Mọi tin đang mở của ${company} sẽ đóng và ngừng tuyển hộ vì không còn ai nhận hồ sơ.`}
        confirmLabel="Xoá và đóng tin"
        onConfirm={async () => {
          const r = await run(() => eraseManagedContactAction(employerId));
          if (r.ok) router.push("/admin/tin-tuyen-dung");
          return r.ok;
        }}
      />
    </>
  );
}
