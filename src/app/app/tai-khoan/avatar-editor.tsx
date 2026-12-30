"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera01Icon, GoogleIcon, Upload01Icon, UserRemove01Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { ResponsiveDialog, toastResult } from "@/components/dialogs";
import type { ActionResult } from "@/lib/action";
import {
  ACCOUNT_AVATAR_ACCEPT,
  ACCOUNT_AVATAR_MAX_UPLOAD_BYTES,
  ACCOUNT_AVATAR_TOO_BIG,
  type AvatarKind,
} from "@/lib/avatar";
import { cn } from "@/lib/utils";
import { setAvatarModeAction, uploadAvatarAction } from "@/server/account/avatar-actions";

/**
 * Ảnh đại diện của tài khoản kèm nút đổi ảnh. Mặc định là ảnh của tài khoản Google; người dùng tải ảnh riêng lên, quay
 * về ảnh Google hoặc bỏ ảnh. Ảnh chỉ hiện với chính người dùng; ảnh trên CV chọn ở trang Hồ sơ.
 */

const STATUS: Record<AvatarKind, string> = {
  custom: "Đang dùng ảnh bạn tải lên.",
  google: "Đang dùng ảnh của tài khoản Google. Trình duyệt của bạn tải ảnh thẳng từ máy chủ của Google.",
  none: "Đang không dùng ảnh, chỉ hiện chữ cái đầu tên.",
};
const ACCEPTED = ACCOUNT_AVATAR_ACCEPT.split(",");
/** Nút lựa chọn: cho xuống dòng để nhãn dài không tràn ở màn 320px. */
const CHOICE = "h-auto min-h-10 justify-start py-2 text-left whitespace-normal";
/** Nút đang chạy giữ focus (không `disabled`), chỉ mờ đi và không nhận bấm. */
const RUNNING = "aria-disabled:pointer-events-none aria-disabled:opacity-50";

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (
    (parts.length > 1 ? parts[parts.length - 2][0] + parts[parts.length - 1][0] : name.slice(0, 2)) || "?"
  ).toUpperCase();
}

type Mode = "google" | "none";
type Busy = "upload" | Mode | null;

export function AvatarEditor({
  name,
  src,
  kind,
  hasGoogle,
  canUpload,
  cvNote = false,
  className,
}: {
  /** Tên hiển thị, dùng cho chữ cái đầu khi không có ảnh */
  name: string;
  src: string | null;
  kind: AvatarKind;
  /** Tài khoản có ảnh Google để quay về */
  hasGoogle: boolean;
  /** Tải ảnh riêng đã mở (theo phiên bản Điều khoản và Chính sách bảo mật đã công bố) */
  canUpload: boolean;
  /** Người có hồ sơ CV: nhắc thêm rằng ảnh in trên CV chọn ở trang Hồ sơ */
  cvNote?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const hintId = React.useId();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState<Busy>(null);
  /** Xoá ảnh đã tải cần bấm hai lần: lần đầu chỉ đổi nhãn nút */
  const [confirming, setConfirming] = React.useState<Mode | null>(null);
  const running = React.useRef(false);
  const fileInput = React.useRef<HTMLInputElement>(null);
  const cameraButton = React.useRef<HTMLButtonElement>(null);

  function show(next: boolean) {
    if (busy) return;
    setConfirming(null);
    setOpen(next);
  }

  async function run(what: Exclude<Busy, null>, work: () => Promise<ActionResult<unknown>>) {
    if (running.current) return;
    running.current = true;
    setBusy(what);
    try {
      const res = await work();
      if (toastResult(res)) {
        setConfirming(null);
        setOpen(false);
        router.refresh();
      }
    } catch {
      toast.error("Chưa đổi được ảnh. Bạn kiểm tra kết nối rồi thử lại nhé.");
    } finally {
      running.current = false;
      setBusy(null);
    }
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) return void toast.error("Ảnh cần là PNG, JPG hoặc WebP.");
    if (file.size > ACCOUNT_AVATAR_MAX_UPLOAD_BYTES) return void toast.error(ACCOUNT_AVATAR_TOO_BIG);
    const form = new FormData();
    form.set("file", file);
    void run("upload", () => uploadAvatarAction(form));
  }

  /** Đang dùng ảnh tự tải thì đổi sang lựa chọn khác là xoá ảnh đó: hỏi lại bằng lần bấm thứ hai. */
  function choose(mode: Mode) {
    if (busy) return;
    if (kind === "custom" && confirming !== mode) return setConfirming(mode);
    void run(mode, () => setAvatarModeAction({ mode }));
  }

  const picture = (size: string, text: string) => (
    <Avatar className={cn(size, "shrink-0 ring-4 ring-background")}>
      {src ? <AvatarImage src={src} alt="" referrerPolicy="no-referrer" className="object-cover" /> : null}
      <AvatarFallback className={cn("bg-primary/10 font-semibold text-primary", text)}>{initials(name)}</AvatarFallback>
    </Avatar>
  );

  const choiceLabel = (mode: Mode, plain: string, removing: string) => {
    if (busy === mode) return "Đang đổi...";
    if (kind !== "custom") return plain;
    return confirming === mode ? "Bấm lần nữa để xoá ảnh đã tải" : removing;
  };

  const uploadHint = canUpload
    ? "PNG, JPG hoặc WebP, tối đa 5 MB. Ảnh được cắt vuông và nén lại, tệp gốc không được giữ. Đừng tải ảnh giấy tờ hay ảnh có người khác."
    : hasGoogle
      ? "Tải ảnh riêng chưa mở. Bạn vẫn dùng được ảnh của tài khoản Google."
      : "Tải ảnh riêng chưa mở.";

  return (
    <>
      <div className={cn("relative w-fit shrink-0 self-start", className)}>
        {picture("size-20", "text-xl")}
        <Button
          ref={cameraButton}
          type="button"
          variant="outline"
          size="icon"
          className="absolute -right-1 -bottom-1 size-8 rounded-full bg-background shadow-sm after:absolute after:-inset-2 hover:bg-muted"
          aria-label="Đổi ảnh đại diện"
          aria-haspopup="dialog"
          onClick={() => show(true)}
        >
          <Icon icon={Camera01Icon} />
        </Button>
      </div>

      <ResponsiveDialog
        open={open}
        onOpenChange={show}
        dismissible={!busy}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          cameraButton.current?.focus();
        }}
        title="Ảnh đại diện"
        description={
          cvNote
            ? "Ảnh này chỉ hiện với bạn, ở menu tài khoản và trang Tài khoản. Ảnh in trên CV chọn ở trang Hồ sơ."
            : "Ảnh này chỉ hiện với bạn, ở menu tài khoản và trang Tài khoản."
        }
        footer={
          <Button variant="outline" size="lg" onClick={() => show(false)} disabled={Boolean(busy)}>
            Đóng
          </Button>
        }
      >
        <div className="flex flex-col gap-5 pb-1">
          <div className="flex items-center gap-4">
            {picture("size-24", "text-2xl")}
            <p className="text-sm text-muted-foreground">{STATUS[kind]}</p>
          </div>
          <span className="sr-only" aria-live="polite">
            {busy === "upload" ? "Đang tải ảnh lên..." : busy ? "Đang đổi ảnh..." : ""}
          </span>

          <div className="flex flex-col gap-2">
            <input
              ref={fileInput}
              type="file"
              accept={ACCOUNT_AVATAR_ACCEPT}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={onFile}
            />
            <Button
              type="button"
              variant="outline"
              size="lg"
              className={cn(CHOICE, RUNNING)}
              disabled={!canUpload || (Boolean(busy) && busy !== "upload")}
              aria-disabled={busy === "upload" || undefined}
              aria-busy={busy === "upload" || undefined}
              aria-describedby={hintId}
              onClick={() => {
                if (!busy) fileInput.current?.click();
              }}
            >
              <Icon icon={Upload01Icon} /> {busy === "upload" ? "Đang tải ảnh lên..." : "Tải ảnh lên"}
            </Button>
            <p id={hintId} className="px-1 text-xs text-muted-foreground">
              {uploadHint}
            </p>

            {kind !== "google" && hasGoogle ? (
              <Button
                type="button"
                variant="outline"
                size="lg"
                className={cn(CHOICE, RUNNING)}
                disabled={Boolean(busy) && busy !== "google"}
                aria-disabled={busy === "google" || undefined}
                aria-busy={busy === "google" || undefined}
                onClick={() => choose("google")}
              >
                <Icon icon={GoogleIcon} /> {choiceLabel("google", "Dùng ảnh Google", "Xoá ảnh đã tải, dùng ảnh Google")}
              </Button>
            ) : null}
            {kind !== "none" ? (
              <Button
                type="button"
                variant="outline"
                size="lg"
                className={cn(CHOICE, RUNNING)}
                disabled={Boolean(busy) && busy !== "none"}
                aria-disabled={busy === "none" || undefined}
                aria-busy={busy === "none" || undefined}
                onClick={() => choose("none")}
              >
                <Icon icon={UserRemove01Icon} />{" "}
                {choiceLabel("none", "Bỏ ảnh đại diện", "Xoá ảnh đã tải, bỏ ảnh đại diện")}
              </Button>
            ) : null}
            {!hasGoogle ? (
              <p className="px-1 text-xs text-muted-foreground">
                Tài khoản chưa có ảnh Google. Lần tới bạn đăng nhập bằng Google, ảnh sẽ tự được cập nhật.
              </p>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            Cách chúng tôi lưu và dùng ảnh này có trong{" "}
            <Link href="/bao-mat" className="font-medium text-foreground underline underline-offset-2">
              Chính sách bảo mật
            </Link>
            .
          </p>
        </div>
      </ResponsiveDialog>
    </>
  );
}
