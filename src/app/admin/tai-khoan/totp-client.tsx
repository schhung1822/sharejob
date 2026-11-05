"use client";

import * as React from "react";
import { CheckmarkCircle02Icon, FingerPrintIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { ConfirmDialog, ReauthField } from "@/components/dialogs";
import { confirmTotpSetup, disableTotp, startTotpSetup } from "@/server/admin/admins";
import { useAction } from "../_components/client";

export function TotpSetup({ enabled }: { enabled: boolean }) {
  const { pending, run } = useAction();
  const [setup, setSetup] = React.useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = React.useState("");
  const [offOpen, setOffOpen] = React.useState(false);

  if (enabled) {
    return (
      <div className="flex flex-col gap-4">
        <p className="flex items-center gap-2 font-medium text-success-foreground">
          <Icon icon={CheckmarkCircle02Icon} size={20} /> Đã bật xác thực 2 bước
        </p>
        <Button variant="outline" size="lg" className="self-start" onClick={() => setOffOpen(true)}>
          Tắt xác thực 2 bước
        </Button>
        <ConfirmDialog
          open={offOpen}
          onOpenChange={setOffOpen}
          title="Tắt xác thực 2 bước?"
          description="Bạn sẽ không làm được các thao tác nhạy cảm cho đến khi bật lại."
          confirmLabel="Tắt 2FA"
          reauth
          onConfirm={async (c) => (await run(() => disableTotp({ code: c ?? "" }))).ok}
        />
      </div>
    );
  }

  if (!setup) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          Cần ứng dụng như Google Authenticator, Microsoft Authenticator hoặc 1Password.
        </p>
        <Button
          variant="brand"
          size="lg"
          className="self-start"
          disabled={pending}
          onClick={async () => {
            const r = await run(() => startTotpSetup(), {
              success: "Quét mã QR bằng ứng dụng xác thực.",
              refresh: false,
            });
            if (r.ok) setSetup(r.data);
          }}
        >
          <Icon icon={FingerPrintIcon} /> Bắt đầu thiết lập
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm">
        <li>Mở ứng dụng xác thực, chọn thêm tài khoản và quét mã QR.</li>
        <li>Nhập mã 6 số đang hiển thị để xác nhận.</li>
      </ol>
      <div className="flex flex-wrap items-center gap-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={setup.qr}
          alt="Mã QR thiết lập xác thực 2 bước"
          width={180}
          height={180}
          className="rounded-xl border bg-white p-2"
        />
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Không quét được? Nhập khoá thủ công:</span>
          <code className="rounded-lg bg-muted px-2 py-1 font-mono text-xs break-all select-all">{setup.secret}</code>
        </div>
      </div>
      <div className="max-w-xs">
        <ReauthField value={code} onChange={setCode} />
      </div>
      <Button
        variant="brand"
        size="lg"
        className="self-start"
        disabled={pending || code.length !== 6}
        onClick={async () => {
          const r = await run(() => confirmTotpSetup({ code }));
          if (r.ok) setSetup(null);
        }}
      >
        Xác nhận và bật 2FA
      </Button>
    </div>
  );
}
