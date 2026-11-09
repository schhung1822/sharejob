"use client";

import * as React from "react";
import Link from "next/link";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { confirmUnsubscribe } from "@/server/messaging/actions";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { toastResult } from "@/components/dialogs";

/** Lỗi mạng khi gọi server action (không để promise bị từ chối không xử lý). */
const NET_ERROR = { ok: false as const, error: "Không kết nối được máy chủ. Bạn thử lại nhé.", fieldErrors: undefined };

export function UnsubscribeForm({
  token,
  channel,
  current,
}: {
  token: string;
  channel: "EMAIL" | "ZNS" | "ALL";
  current: { email: boolean; zns: boolean };
}) {
  const [email, setEmail] = React.useState(channel !== "ZNS");
  const [zns, setZns] = React.useState(channel !== "EMAIL");
  const [pending, setPending] = React.useState(false);
  const [done, setDone] = React.useState(false);
  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 py-4 text-center" role="status">
        <span className="flex size-12 items-center justify-center rounded-full bg-success/15 text-success-foreground">
          <Icon icon={CheckmarkCircle02Icon} size={24} />
        </span>
        <p className="font-semibold">Bạn đã huỷ đăng ký thành công</p>
        <p className="text-sm text-muted-foreground">
          Chúng tôi ngừng gửi tin giới thiệu chậm nhất trong 24 giờ. Bạn có thể bật lại trong mục Thông báo.
        </p>
        <Link href="/app/thong-bao" className="text-sm font-semibold text-primary">
          Quản lý thông báo
        </Link>
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setPending(true);
        const r = await confirmUnsubscribe({ token, email, zns }).catch(() => NET_ERROR);
        setPending(false);
        if (toastResult(r)) setDone(true);
      }}
    >
      <label htmlFor="u-email" className="flex cursor-pointer items-start gap-3 rounded-2xl border bg-card p-4 text-sm">
        <Checkbox id="u-email" checked={email} onCheckedChange={(v) => setEmail(v === true)} className="mt-0.5" />
        <span>
          <strong>Email giới thiệu</strong>
          <span className="block text-muted-foreground">{current.email ? "Bạn đang nhận" : "Bạn hiện không nhận"}</span>
        </span>
      </label>
      <label htmlFor="u-zns" className="flex cursor-pointer items-start gap-3 rounded-2xl border bg-card p-4 text-sm">
        <Checkbox id="u-zns" checked={zns} onCheckedChange={(v) => setZns(v === true)} className="mt-0.5" />
        <span>
          <strong>Tin nhắn Zalo (ZNS) giới thiệu</strong>
          <span className="block text-muted-foreground">{current.zns ? "Bạn đang nhận" : "Bạn hiện không nhận"}</span>
        </span>
      </label>
      <Button type="submit" variant="brand" size="lg" className="mt-2" disabled={pending || (!email && !zns)}>
        {pending ? "Đang xử lý..." : "Xác nhận huỷ đăng ký"}
      </Button>
    </form>
  );
}
