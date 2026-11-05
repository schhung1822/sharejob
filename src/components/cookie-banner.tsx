"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { CONSENT_EVENT, readCookieChoice, saveCookieChoice } from "@/components/tracking/consent";

export { readCookieChoice, saveCookieChoice } from "@/components/tracking/consent";

const GROUPS = [
  {
    id: "analytics" as const,
    title: "Phân tích",
    text: "Đếm lượt truy cập, trang được xem, nguồn truy cập để cải thiện dịch vụ (first-party và Google Tag Manager).",
  },
  {
    id: "marketing" as const,
    title: "Quảng cáo",
    text: "Cho phép Meta (Facebook) và TikTok đo lường hiệu quả quảng cáo qua pixel và Conversions API.",
  },
];

function Toggles({
  value,
  onChange,
  idPrefix,
}: {
  value: { analytics: boolean; marketing: boolean };
  onChange: (v: { analytics: boolean; marketing: boolean }) => void;
  idPrefix: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor={`${idPrefix}-nec`} className="flex flex-col items-start gap-1">
          Cần thiết
          <span className="text-xs font-normal text-muted-foreground">
            Đăng nhập, bảo mật, ghi nhớ lựa chọn cookie - luôn bật
          </span>
        </Label>
        <Switch id={`${idPrefix}-nec`} checked disabled aria-readonly />
      </div>
      {GROUPS.map((g) => (
        <div key={g.id} className="flex items-center justify-between gap-4">
          <Label htmlFor={`${idPrefix}-${g.id}`} className="flex flex-col items-start gap-1">
            {g.title}
            <span className="text-xs font-normal text-muted-foreground">{g.text}</span>
          </Label>
          <Switch
            id={`${idPrefix}-${g.id}`}
            checked={value[g.id]}
            onCheckedChange={(v) => onChange({ ...value, [g.id]: Boolean(v) })}
          />
        </div>
      ))}
    </div>
  );
}

/** Banner cookie: 3 nhóm. Mặc định chỉ cookie cần thiết; Phân tích và Quảng cáo là tuỳ chọn (opt-in). */
export function CookieBanner({ aboveTabs = false }: { aboveTabs?: boolean }) {
  const [show, setShow] = React.useState(false);
  const [custom, setCustom] = React.useState(false);
  const [value, setValue] = React.useState({ analytics: false, marketing: false });
  React.useEffect(() => {
    setShow(!readCookieChoice());
    const open = () => {
      setShow(true);
      setCustom(true);
      const c = readCookieChoice();
      setValue({ analytics: Boolean(c?.analytics), marketing: Boolean(c?.marketing) });
    };
    window.addEventListener("open-cookie-settings", open);
    return () => window.removeEventListener("open-cookie-settings", open);
  }, []);
  if (!show) return null;
  const save = (v: { analytics: boolean; marketing: boolean }) => {
    saveCookieChoice(v);
    setShow(false);
    setCustom(false);
  };
  return (
    <div
      className={`fixed inset-x-3 z-40 mx-auto max-w-2xl ${aboveTabs ? "bottom-28 md:bottom-3" : "bottom-3"}`}
      role="dialog"
      aria-label="Lựa chọn cookie"
      aria-modal="false"
    >
      <div className="glass flex flex-col gap-4 rounded-3xl p-4 md:p-5">
        <p className="text-sm text-muted-foreground">
          Chúng tôi dùng cookie cần thiết để đăng nhập và bảo mật. Cookie{" "}
          <strong className="text-foreground">phân tích</strong> và{" "}
          <strong className="text-foreground">quảng cáo</strong> chỉ bật khi bạn đồng ý.{" "}
          <Link href="/cookie" className="font-medium text-primary">
            Chính sách cookie
          </Link>
        </p>
        {custom ? <Toggles value={value} onChange={setValue} idPrefix="cb" /> : null}
        <div className="flex flex-wrap justify-end gap-2">
          {custom ? (
            <Button variant="outline" size="lg" onClick={() => save(value)}>
              Lưu lựa chọn
            </Button>
          ) : (
            <Button variant="ghost" size="lg" onClick={() => setCustom(true)}>
              Tuỳ chỉnh
            </Button>
          )}
          <Button variant="outline" size="lg" onClick={() => save({ analytics: false, marketing: false })}>
            Chỉ cần thiết
          </Button>
          <Button variant="brand" size="lg" onClick={() => save({ analytics: true, marketing: true })}>
            Đồng ý tất cả
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Mở lại banner ở chế độ tuỳ chỉnh (dùng cho liên kết "Cài đặt cookie"). */
export function openCookieSettings() {
  window.dispatchEvent(new Event("open-cookie-settings"));
}

/** Khối cài đặt cookie trên trang /cookie. */
export function CookieSettings() {
  const [value, setValue] = React.useState({ analytics: false, marketing: false });
  const [saved, setSaved] = React.useState(false);
  React.useEffect(() => {
    const load = () => {
      const c = readCookieChoice();
      setValue({ analytics: Boolean(c?.analytics), marketing: Boolean(c?.marketing) });
    };
    load();
    window.addEventListener(CONSENT_EVENT, load);
    return () => window.removeEventListener(CONSENT_EVENT, load);
  }, []);
  return (
    <div id="cai-dat" className="flex scroll-mt-28 flex-col gap-4 rounded-2xl border bg-card p-5">
      <p className="font-semibold">Cài đặt cookie</p>
      <Toggles
        value={value}
        onChange={(v) => {
          setValue(v);
          setSaved(false);
        }}
        idPrefix="ck"
      />
      <Button
        variant="brand"
        size="lg"
        className="self-start"
        onClick={() => {
          saveCookieChoice(value);
          setSaved(true);
        }}
      >
        Lưu lựa chọn
      </Button>
      {saved ? (
        <p className="text-sm text-success-foreground" role="status">
          Đã lưu lựa chọn của bạn.
        </p>
      ) : null}
    </div>
  );
}
