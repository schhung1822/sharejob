"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

const KEY = "cookie-consent-v1";

export type CookieChoice = { necessary: true; analytics: boolean; at: string };

export function readCookieChoice(): CookieChoice | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as CookieChoice) : null;
  } catch {
    return null;
  }
}

export function saveCookieChoice(analytics: boolean) {
  const v: CookieChoice = { necessary: true, analytics, at: new Date().toISOString() };
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* bỏ qua */
  }
  document.cookie = `cookie_consent=${analytics ? "analytics" : "necessary"}; path=/; max-age=${60 * 60 * 24 * 180}; samesite=lax`;
  window.dispatchEvent(new Event("cookie-consent-changed"));
}

/** Banner cookie: mặc định chỉ cookie cần thiết, phân tích là tuỳ chọn (opt-in). */
export function CookieBanner() {
  const [show, setShow] = React.useState(false);
  React.useEffect(() => {
    setShow(!readCookieChoice());
  }, []);
  if (!show) return null;
  return (
    <div className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-2xl" role="dialog" aria-label="Lựa chọn cookie">
      <div className="glass flex flex-col gap-3 rounded-3xl p-4 sm:flex-row sm:items-center">
        <p className="flex-1 text-sm text-muted-foreground">
          Chúng tôi chỉ dùng cookie cần thiết để đăng nhập và bảo mật. Cookie phân tích chỉ bật khi bạn đồng ý.{" "}
          <Link href="/cookie" className="font-medium text-primary">
            Tìm hiểu thêm
          </Link>
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="lg"
            onClick={() => {
              saveCookieChoice(false);
              setShow(false);
            }}
          >
            Chỉ cần thiết
          </Button>
          <Button
            variant="brand"
            size="lg"
            onClick={() => {
              saveCookieChoice(true);
              setShow(false);
            }}
          >
            Đồng ý tất cả
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Khối cài đặt cookie trên trang /cookie. */
export function CookieSettings() {
  const [analytics, setAnalytics] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  React.useEffect(() => setAnalytics(Boolean(readCookieChoice()?.analytics)), []);
  return (
    <div id="cai-dat" className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <p className="font-semibold">Cài đặt cookie</p>
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="ck-nec" className="flex flex-col items-start gap-1">
          Cần thiết <span className="text-xs font-normal text-muted-foreground">Đăng nhập, bảo mật - luôn bật</span>
        </Label>
        <Switch id="ck-nec" checked disabled />
      </div>
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="ck-an" className="flex flex-col items-start gap-1">
          Phân tích <span className="text-xs font-normal text-muted-foreground">Thống kê tổng hợp, ẩn danh</span>
        </Label>
        <Switch id="ck-an" checked={analytics} onCheckedChange={(v) => setAnalytics(Boolean(v))} />
      </div>
      <Button
        variant="brand"
        size="lg"
        className="self-start"
        onClick={() => {
          saveCookieChoice(analytics);
          setSaved(true);
        }}
      >
        Lưu lựa chọn
      </Button>
      {saved ? <p className="text-sm text-success-foreground">Đã lưu lựa chọn của bạn.</p> : null}
    </div>
  );
}
