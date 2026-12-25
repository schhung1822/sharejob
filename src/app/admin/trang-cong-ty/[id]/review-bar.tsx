"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CancelCircleIcon, CheckmarkCircle02Icon, Edit02Icon } from "@hugeicons/core-free-icons";
import { TextAreaField, useAction } from "@/app/admin/_components/client";
import { ResponsiveDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { reviewCompanyPageAction } from "@/server/company/admin";

/** Ba việc của người duyệt: duyệt, trả về để sửa, gỡ bản đang hiển thị. Hai việc sau bắt buộc có lời nhắn. */
export function ReviewBar({
  employerId,
  version,
  pending: waiting,
  live,
  verified,
}: {
  employerId: string;
  /** Lần lưu mà người duyệt đang xem; người đăng vừa sửa thì máy chủ từ chối */
  version: string;
  /** Đang chờ duyệt */
  pending: boolean;
  /** Đang có bản hiển thị công khai */
  live: boolean;
  verified: boolean;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [asking, setAsking] = React.useState<"reject" | "remove" | null>(null);
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string>();
  const last = React.useRef<"reject" | "remove">("reject");
  if (asking) last.current = asking;
  const removing = last.current === "remove";

  async function send() {
    if (!asking) return;
    const r = await run(() => reviewCompanyPageAction({ employerId, version, decision: asking, note }));
    if (!r.ok) return setError(r.fieldErrors?.note);
    setAsking(null);
    setNote("");
    router.push("/admin/trang-cong-ty");
  }

  const open = (what: "reject" | "remove") => {
    setError(undefined);
    setNote("");
    setAsking(what);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {waiting ? (
        <>
          <Button
            variant="brand"
            size="lg"
            disabled={pending || !verified}
            onClick={async () => {
              const r = await run(() => reviewCompanyPageAction({ employerId, version, decision: "approve" }));
              if (r.ok) router.push("/admin/trang-cong-ty");
            }}
          >
            <Icon icon={CheckmarkCircle02Icon} /> {pending ? "Đang lưu..." : "Duyệt trang"}
          </Button>
          <Button variant="outline" size="lg" disabled={pending} onClick={() => open("reject")}>
            <Icon icon={Edit02Icon} /> Trả về để sửa
          </Button>
        </>
      ) : null}
      {live ? (
        <Button
          variant="outline"
          size="lg"
          className="text-destructive hover:text-destructive"
          disabled={pending}
          onClick={() => open("remove")}
        >
          <Icon icon={CancelCircleIcon} /> Gỡ trang đang hiển thị
        </Button>
      ) : null}
      <ResponsiveDialog
        open={asking !== null}
        onOpenChange={(o) => !o && setAsking(null)}
        title={removing ? "Gỡ trang đang hiển thị?" : "Trả trang về để sửa?"}
        description={
          removing
            ? "Khách chỉ còn thấy danh sách việc đang tuyển. Bản đang chờ duyệt (nếu có) cũng bị trả về."
            : live
              ? "Bản đã duyệt trước đó vẫn hiển thị cho tới khi có bản mới."
              : "Người đăng sửa theo lời nhắn rồi gửi lại."
        }
        footer={
          <Button variant={removing ? "destructive" : "brand"} size="lg" disabled={pending} onClick={send}>
            {pending ? "Đang gửi..." : removing ? "Gỡ trang" : "Trả về"}
          </Button>
        }
      >
        <TextAreaField
          id="note"
          label="Lời nhắn gửi người đăng"
          hint="Ghi rõ phần nào cần sửa. Người đăng nhận qua email và thấy trong tài khoản."
          rows={4}
          maxLength={300}
          value={note}
          error={error}
          onChange={(e) => {
            setNote(e.target.value);
            setError(undefined);
          }}
        />
      </ResponsiveDialog>
    </div>
  );
}
