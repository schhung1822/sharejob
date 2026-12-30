"use client";

import * as React from "react";
import Link from "next/link";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { toastResult } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { stopJobAlertByLinkAction } from "@/server/collaborator/job-alert-actions";

/** Lỗi mạng khi gọi server action (không để promise bị từ chối không xử lý). */
const NET_ERROR = { ok: false as const, error: "Không kết nối được máy chủ. Bạn thử lại nhé.", fieldErrors: undefined };

export function AlertOffForm({ token, manageHref }: { token: string; manageHref: string }) {
  const [pending, setPending] = React.useState(false);
  const [done, setDone] = React.useState(false);
  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 py-4 text-center" role="status">
        <span className="flex size-12 items-center justify-center rounded-full bg-success/15 text-success-foreground">
          <Icon icon={CheckmarkCircle02Icon} size={24} />
        </span>
        <p className="font-semibold">Đã tắt email báo việc</p>
        <p className="text-sm text-muted-foreground">
          Chúng tôi ngừng gửi ngay. Muốn nhận lại, bạn bật ở mục Theo dõi việc trong khu Cộng tác viên.
        </p>
        <Link href={manageHref} className="text-sm font-semibold text-primary">
          Mở Theo dõi việc
        </Link>
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (pending) return;
        setPending(true);
        const r = await stopJobAlertByLinkAction({ token }).catch(() => NET_ERROR);
        setPending(false);
        if (toastResult(r)) setDone(true);
      }}
    >
      <Button type="submit" variant="brand" size="lg" disabled={pending}>
        {pending ? "Đang xử lý..." : "Tắt email báo việc"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">Không cần đăng nhập. Bạn bật lại được bất cứ lúc nào.</p>
    </form>
  );
}
