"use client";

import * as React from "react";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { ConfirmDialog } from "@/components/dialogs";
import { useAction } from "../../_components/client";
import { clearCandidateInterests } from "../interest-actions";

/** Nút "Xoá nhu cầu" cho khối Nhu cầu tìm việc - quyền candidates.edit, có xác nhận, ghi audit. */
export function InterestClear({ userId }: { userId: string }) {
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Icon icon={Delete02Icon} /> Xoá nhu cầu
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Xoá nhu cầu tìm việc đã ghi nhận?"
        description="Xoá toàn bộ ngành, vị trí, công ty, khu vực, cấp bậc đã ghi nhận và bỏ trạng thái Đang tìm việc. Hồ sơ CV không bị ảnh hưởng. Ứng viên tiếp tục tra cứu qua Kết nối AI thì hệ thống ghi nhận lại."
        confirmLabel="Xoá nhu cầu"
        onConfirm={async () => (await run(() => clearCandidateInterests({ userId }))).ok}
      />
    </>
  );
}
