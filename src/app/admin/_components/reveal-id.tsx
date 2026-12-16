"use client";

import * as React from "react";
import { toast } from "sonner";
import { ViewIcon } from "@hugeicons/core-free-icons";
import { ConfirmDialog, ResponsiveDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action";

/** "012345678901" → "012 345 678 901" cho dễ đối chiếu bằng mắt. */
function groupId(digits: string): string {
  return digits.replace(/(\d{3})(?=\d)/g, "$1 ");
}

/** Số hiện bao lâu thì tự ẩn (giây): người xem rời máy thì số không nằm lại trên màn hình. */
const AUTO_HIDE_SECONDS = 60;

/**
 * Nút "Xem số CCCD" cho chủ sở hữu: bắt nhập mã 2FA, máy chủ ghi nhật ký rồi mới trả số. Số chỉ nằm trong state của hộp
 * này (không vào dữ liệu trang), tự ẩn sau 60 giây và bị xoá khỏi bộ nhớ trang khi đóng hộp.
 */
export function RevealIdButton({
  label = "Xem số CCCD",
  title = "Xem số CCCD?",
  description,
  reveal,
  disabled,
}: {
  label?: string;
  title?: string;
  /** Giải thích ai và vì sao xem: người xem phải biết lần xem này được ghi nhật ký */
  description: React.ReactNode;
  reveal: (code: string) => Promise<ActionResult<{ number: string; fullName?: string }>>;
  disabled?: boolean;
}) {
  const [asking, setAsking] = React.useState(false);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const wasShown = React.useRef(false);
  const [shown, setShown] = React.useState<{ number: string; fullName?: string } | null>(null);

  React.useEffect(() => {
    if (!shown) return;
    const t = window.setTimeout(() => setShown(null), AUTO_HIDE_SECONDS * 1000);
    return () => window.clearTimeout(t);
  }, [shown]);

  // Hộp số không có nút mở riêng: khi đóng (kể cả tự ẩn) trả con trỏ về nút "Xem số CCCD"
  React.useEffect(() => {
    if (shown) wasShown.current = true;
    else if (wasShown.current) {
      wasShown.current = false;
      buttonRef.current?.focus();
    }
  }, [shown]);

  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        variant="outline"
        size="lg"
        onClick={() => setAsking(true)}
        disabled={disabled}
      >
        <Icon icon={ViewIcon} /> {label}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={title}
        description={description}
        confirmLabel="Xem số"
        destructive={false}
        reauth
        onConfirm={async (code) => {
          const r = await reveal(code ?? "");
          if (!r.ok) {
            toast.error(r.error);
            return false;
          }
          setShown(r.data);
        }}
      />
      <ResponsiveDialog
        open={shown !== null}
        onOpenChange={(o) => !o && setShown(null)}
        title="Số CCCD"
        description={`Số tự ẩn sau ${AUTO_HIDE_SECONDS} giây. Bạn đừng chụp màn hình hay chép số sang nơi khác.`}
        footer={
          <Button variant="outline" size="lg" onClick={() => setShown(null)}>
            Đóng và ẩn số
          </Button>
        }
      >
        <dl className="flex flex-col gap-3 rounded-xl bg-muted px-4 py-3">
          {shown?.fullName ? (
            <div>
              <dt className="text-xs text-muted-foreground">Họ tên trên CCCD</dt>
              <dd className="break-words">{shown.fullName}</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-xs text-muted-foreground">Số CCCD</dt>
            <dd className="font-mono text-lg tracking-wider" data-testid="revealed-id">
              {shown ? groupId(shown.number) : ""}
            </dd>
          </div>
        </dl>
      </ResponsiveDialog>
    </>
  );
}
