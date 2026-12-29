"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar03Icon,
  CancelCircleIcon,
  Copy01Icon,
  Delete02Icon,
  MoreHorizontalIcon,
  UserMultipleIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog, toastResult } from "@/components/dialogs";
import { formatDate } from "@/lib/format";
import { closeJobPostingAction, deleteJobPostingAction, extendJobPostingAction } from "@/server/jobposting/actions";

/** Kết quả gia hạn đã tính ở máy chủ (ngày dạng chuỗi ISO để truyền sang client). */
export type ExtendOffer = { newDeadline: string; expired: boolean };

export function PostingActions({
  id,
  slug,
  title,
  open,
  extend = null,
  canDuplicate = false,
  canRecruit = false,
  applications = 0,
}: {
  id: string;
  /** Địa chỉ tin trên trang việc làm khi tin đang hiển thị (có mục "Xem tin"); null = không xem công khai được */
  slug: string | null;
  title: string;
  open: boolean;
  extend?: ExtendOffer | null;
  canDuplicate?: boolean;
  /** Tin đủ điều kiện đăng ký tuyển hộ và chưa đăng ký */
  canRecruit?: boolean;
  /** Số hồ sơ còn hiệu lực của tin: bị xoá theo tin nên hộp xác nhận xoá phải nói rõ */
  applications?: number;
}) {
  const router = useRouter();
  const [asking, setAsking] = React.useState<"close" | "delete" | "extend" | null>(null);
  const done = (ok: boolean) => {
    if (!ok) return false;
    router.refresh();
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="icon-sm"
            className="max-md:size-10"
            aria-label={`Thêm thao tác cho tin ${title}`}
          >
            <Icon icon={MoreHorizontalIcon} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {slug ? (
            <DropdownMenuItem asChild>
              <Link href={`/viec-lam/${slug}`} prefetch={false}>
                <Icon icon={ViewIcon} /> Xem tin
              </Link>
            </DropdownMenuItem>
          ) : null}
          {extend ? (
            <DropdownMenuItem onSelect={() => setAsking("extend")}>
              <Icon icon={Calendar03Icon} /> Gia hạn
            </DropdownMenuItem>
          ) : null}
          {canDuplicate ? (
            <DropdownMenuItem asChild>
              <Link href={`/app/tin-tuyen-dung/moi?tu=${id}`} prefetch={false}>
                <Icon icon={Copy01Icon} /> Nhân bản
              </Link>
            </DropdownMenuItem>
          ) : null}
          {canRecruit ? (
            <DropdownMenuItem asChild>
              <Link href={`/app/tin-tuyen-dung/${id}/tuyen-ho`} prefetch={false}>
                <Icon icon={UserMultipleIcon} /> Đăng ký tuyển hộ
              </Link>
            </DropdownMenuItem>
          ) : null}
          {open ? (
            <DropdownMenuItem onSelect={() => setAsking("close")}>
              <Icon icon={CancelCircleIcon} /> Đóng tin
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setAsking("delete")}>
            <Icon icon={Delete02Icon} /> Xoá tin
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {extend ? (
        <ConfirmDialog
          open={asking === "extend"}
          onOpenChange={(o) => !o && setAsking(null)}
          title="Gia hạn tin này?"
          description={`Tin "${title}" sẽ hiển thị đến hết ngày ${formatDate(new Date(extend.newDeadline))}. ${extend.expired ? "Tin hiển thị lại ngay. " : ""}Nội dung không đổi nên không cần duyệt lại.`}
          confirmLabel="Gia hạn"
          destructive={false}
          onConfirm={async () => done(toastResult(await extendJobPostingAction(id)))}
        />
      ) : null}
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
        description={
          applications > 0
            ? `Tin "${title}" sẽ bị xoá vĩnh viễn, kèm ${applications} hồ sơ ứng tuyển đã nhận. Bạn xử lý hoặc lưu lại những gì cần giữ trước khi xoá.`
            : `Tin "${title}" sẽ bị xoá vĩnh viễn.`
        }
        confirmLabel="Xoá tin"
        onConfirm={async () => done(toastResult(await deleteJobPostingAction(id)))}
      />
    </>
  );
}
