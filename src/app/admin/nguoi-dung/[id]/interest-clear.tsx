"use client";

import * as React from "react";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/icon";
import { ConfirmDialog } from "@/components/dialogs";
import { useAction } from "../../_components/client";
import { clearCandidateInterests } from "../interest-actions";

/** Nút "Xoá nhu cầu" cho khối Nhu cầu tìm việc - quyền candidates.edit + mcp.view, có xác nhận, ghi audit. */
export function InterestClear({ userId }: { userId: string }) {
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  const [optOut, setOptOut] = React.useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Icon icon={Delete02Icon} /> Xoá nhu cầu
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setOptOut(false);
        }}
        title="Xoá nhu cầu tìm việc đã ghi nhận?"
        description="Xoá toàn bộ ngành, vị trí, công ty, khu vực, cấp bậc đã ghi nhận và bỏ trạng thái Đang tìm việc. Hồ sơ CV không bị ảnh hưởng."
        confirmLabel="Xoá nhu cầu"
        onConfirm={async () => (await run(() => clearCandidateInterests({ userId, optOut }))).ok}
      >
        <label
          htmlFor="interest-optout"
          className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm"
        >
          <Checkbox
            id="interest-optout"
            checked={optOut}
            onCheckedChange={(v) => setOptOut(v === true)}
            className="mt-0.5"
          />
          <span>
            Ngừng ghi nhận từ nay (khi ứng viên yêu cầu phản đối xử lý). Không chọn thì hệ thống ghi nhận lại khi ứng
            viên tiếp tục tra cứu qua Kết nối AI.
          </span>
        </label>
      </ConfirmDialog>
    </>
  );
}
