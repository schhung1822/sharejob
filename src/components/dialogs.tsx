"use client";

import * as React from "react";
import { toast } from "sonner";
import { Delete02Icon, FingerPrintIcon, MoreHorizontalIcon, ArrowDown01Icon } from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Icon } from "@/components/icon";
import type { ActionResult } from "@/lib/action";
import { cn, isNextNavigationError } from "@/lib/utils";

function useIsSmall() {
  const [small, setSmall] = React.useState(false);
  React.useEffect(() => {
    const mql = window.matchMedia("(max-width: 639px)");
    const apply = () => setSmall(mql.matches);
    apply();
    mql.addEventListener("change", apply);
    return () => mql.removeEventListener("change", apply);
  }, []);
  return small;
}

/** Dialog trên desktop, bottom sheet (Drawer) dưới 640px. */
export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
  scrollBody = false,
  bodyKey,
  dismissible = true,
  onOpenAutoFocus,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  /** Nội dung dài: tiêu đề và nút ở chân luôn hiện, chỉ phần thân cuộn (mặc định cả hộp cuộn). */
  scrollBody?: boolean;
  /** Đổi giá trị thì phần thân (của `scrollBody` và bottom sheet) cuộn lại từ đầu, vd khi chuyển sang mục kế. */
  bodyKey?: string;
  /** false = bottom sheet không vuốt xuống để đóng được (vd đang chờ máy chủ); hộp trên máy tính tự chặn ở `onOpenChange`. */
  dismissible?: boolean;
  /** Chỉ hộp thoại trên máy tính (bản bottom sheet không có): chặn mặc định để tự chọn ô nhận con trỏ. */
  onOpenAutoFocus?: (e: Event) => void;
  /** Chặn mặc định để tự chọn chỗ nhận con trỏ khi hộp đã đóng hẳn (mặc định: nút đã mở hộp). */
  onCloseAutoFocus?: (e: Event) => void;
}) {
  const small = useIsSmall();
  if (small) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} dismissible={dismissible}>
        <DrawerContent className="max-h-[92svh]" onCloseAutoFocus={onCloseAutoFocus}>
          <DrawerHeader className="text-left">
            <DrawerTitle>{title}</DrawerTitle>
            {description ? <DrawerDescription>{description}</DrawerDescription> : null}
          </DrawerHeader>
          <div key={bodyKey} className="scroll-slim overflow-y-auto px-4">
            {children}
          </div>
          {footer ? <DrawerFooter className="flex-col-reverse gap-2">{footer}</DrawerFooter> : null}
        </DrawerContent>
      </Drawer>
    );
  }
  if (scrollBody) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn("flex max-h-[90svh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg", className)}
        >
          <DialogHeader className="px-6 pt-6 pr-14 pb-4">
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <div key={bodyKey} className="scroll-slim min-h-0 flex-1 overflow-y-auto px-6 pb-5">
            {children}
          </div>
          {footer ? <DialogFooter className="border-t px-6 py-4">{footer}</DialogFooter> : null}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={onCloseAutoFocus}
        className={cn("max-h-[90svh] overflow-y-auto sm:max-w-lg", className)}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {children}
        {footer ? <DialogFooter>{footer}</DialogFooter> : null}
      </DialogContent>
    </Dialog>
  );
}

/** Hiển thị toast theo kết quả ActionResult. Trả về true nếu thành công. */
export function toastResult<T>(r: ActionResult<T>, success?: string): r is { ok: true; data: T; message?: string } {
  if (r.ok) {
    toast.success(r.message ?? success ?? "Đã lưu.");
    return true;
  }
  toast.error(r.error);
  return false;
}

/**
 * Hộp xác nhận cho thao tác nguy hiểm.
 * - `confirmText`: bắt gõ đúng cụm từ (VD "XOA") mới bật nút.
 * - `reauth`: bắt nhập mã 2FA 6 số; mã được truyền vào onConfirm.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Xác nhận",
  destructive = true,
  confirmText,
  reauth = false,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  confirmText?: string;
  reauth?: boolean;
  onConfirm: (code?: string) => Promise<boolean | void> | boolean | void;
  children?: React.ReactNode;
}) {
  const [typed, setTyped] = React.useState("");
  const [code, setCode] = React.useState("");
  const [pending, setPending] = React.useState(false);
  // Chặn bấm 2 lần trước khi state `pending` kịp render (double-submit thao tác nguy hiểm)
  const running = React.useRef(false);
  React.useEffect(() => {
    if (!open) {
      setTyped("");
      setCode("");
    }
  }, [open]);
  const ready = (!confirmText || typed.trim() === confirmText) && (!reauth || /^\d{6}$/.test(code));
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => !pending && onOpenChange(o)}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)} disabled={pending}>
            Huỷ
          </Button>
          <Button
            variant={destructive ? "destructive" : "brand"}
            size="lg"
            disabled={!ready || pending}
            className={
              destructive ? "bg-destructive text-white hover:bg-destructive/90 dark:text-neutral-950" : undefined
            }
            onClick={async () => {
              if (running.current) return;
              running.current = true;
              setPending(true);
              try {
                const r = await onConfirm(reauth ? code : undefined);
                if (r !== false) onOpenChange(false);
              } catch (e) {
                if (isNextNavigationError(e)) throw e;
                // Server action lỗi mạng / ném lỗi: báo người dùng, giữ hộp thoại để thử lại
                toast.error("Không kết nối được máy chủ. Bạn thử lại nhé.");
              } finally {
                running.current = false;
                setPending(false);
              }
            }}
          >
            {destructive ? <Icon icon={Delete02Icon} /> : null}
            {pending ? "Đang xử lý..." : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        {children}
        {confirmText ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="confirm-text">
              Nhập <span className="font-mono font-semibold">{confirmText}</span> để xác nhận
            </Label>
            <Input id="confirm-text" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </div>
        ) : null}
        {reauth ? <ReauthField value={code} onChange={setCode} /> : null}
      </div>
    </ResponsiveDialog>
  );
}

export function ReauthField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="reauth-code" className="flex items-center gap-2">
        <Icon icon={FingerPrintIcon} /> Mã xác thực 2 bước
      </Label>
      <Input
        id="reauth-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="000000"
        maxLength={6}
        className="font-mono tracking-[0.3em]"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
      />
      <p className="text-xs text-muted-foreground">Mở ứng dụng xác thực (Google Authenticator...) để lấy mã 6 số.</p>
    </div>
  );
}

/** Menu "Thêm ▾" cho hành động phụ của PageHeader. */
export function MoreMenu({
  items,
  label = "Thêm",
  ariaLabel,
}: {
  items: Array<
    | {
        label: string;
        icon?: IconSvgElement;
        onSelect?: () => void;
        href?: string;
        destructive?: boolean;
        disabled?: boolean;
      }
    | "separator"
  >;
  label?: string;
  /** Tên đọc cho trình đọc màn hình khi nút chỉ có icon (label=""). */
  ariaLabel?: string;
}) {
  if (!items.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="lg" aria-label={label === "" ? (ariaLabel ?? "Thao tác") : undefined}>
          {label === "" ? <Icon icon={MoreHorizontalIcon} /> : label}
          {label !== "" ? <Icon icon={ArrowDown01Icon} /> : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {items.map((it, i) =>
          it === "separator" ? (
            <DropdownMenuSeparator key={i} />
          ) : it.href ? (
            <DropdownMenuItem
              key={i}
              asChild
              disabled={it.disabled}
              variant={it.destructive ? "destructive" : "default"}
            >
              <a href={it.href}>
                {it.icon ? <Icon icon={it.icon} /> : null}
                {it.label}
              </a>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              key={i}
              onSelect={it.onSelect}
              disabled={it.disabled}
              variant={it.destructive ? "destructive" : "default"}
            >
              {it.icon ? <Icon icon={it.icon} /> : null}
              {it.label}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
