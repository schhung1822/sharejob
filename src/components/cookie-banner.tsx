"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { CONSENT_EVENT, choiceNeedsRefresh, readCookieChoice, saveCookieChoice } from "@/components/tracking/consent";
import { CONSENT_SCOPE } from "@/server/tracking/events";

export { readCookieChoice, saveCookieChoice } from "@/components/tracking/consent";

/**
 * Mô tả hai nhóm tuỳ chọn. `scope` do máy chủ cấp (`loadConsentScope`): từ `CONSENT_SCOPE` thì văn bản đang công bố
 * đã nêu sự kiện nộp hồ sơ và gửi tin, hộp cookie phải nói tới chúng trước khi ghi nhận lựa chọn ở phạm vi đó.
 */
function groups(scope: number) {
  const actions =
    scope >= CONSENT_SCOPE ? "đăng ký, tạo CV, nộp hồ sơ ứng tuyển, gửi tin tuyển dụng" : "đăng ký, tạo CV, tải CV";
  return [
    {
      id: "analytics" as const,
      title: "Phân tích",
      text: `Đếm lượt truy cập, trang được xem, nguồn truy cập và các thao tác chính (${actions}) để cải thiện dịch vụ. Dữ liệu này cũng gửi cho Google Analytics.`,
    },
    {
      id: "marketing" as const,
      title: "Quảng cáo",
      text: `Cho phép Meta (Facebook) và TikTok biết các trang bạn xem và các thao tác chính (${actions}) để đo hiệu quả quảng cáo.`,
    },
  ];
}

function Toggles({
  value,
  onChange,
  idPrefix,
  scope,
}: {
  value: { analytics: boolean; marketing: boolean };
  onChange: (v: { analytics: boolean; marketing: boolean }) => void;
  idPrefix: string;
  scope: number;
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
      {groups(scope).map((g) => (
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
export function CookieBanner({ aboveTabs = false, scope = 1 }: { aboveTabs?: boolean; scope?: number }) {
  const [show, setShow] = React.useState(false);
  const [custom, setCustom] = React.useState(false);
  // Hỏi lại: người xem đã chọn từ trước, khi hộp cookie chưa nêu sự kiện nộp hồ sơ và gửi tin
  const [refresh, setRefresh] = React.useState(false);
  const [value, setValue] = React.useState({ analytics: false, marketing: false });
  React.useEffect(() => {
    const choice = readCookieChoice();
    const stale = choiceNeedsRefresh(choice, scope);
    setRefresh(stale);
    setShow(!choice || stale);
    if (stale && choice) setValue({ analytics: choice.analytics, marketing: choice.marketing });
    const open = () => {
      setShow(true);
      setCustom(true);
      const c = readCookieChoice();
      setValue({ analytics: Boolean(c?.analytics), marketing: Boolean(c?.marketing) });
    };
    window.addEventListener("open-cookie-settings", open);
    return () => window.removeEventListener("open-cookie-settings", open);
  }, [scope]);
  if (!show) return null;
  const save = (v: { analytics: boolean; marketing: boolean }) => {
    saveCookieChoice(v, scope);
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
        {scope >= CONSENT_SCOPE ? (
          <p className="text-sm text-muted-foreground">
            {refresh ? <strong className="text-foreground">Mới: </strong> : null}
            Khi bạn đồng ý, chúng tôi báo cho Google, Meta, TikTok cả việc bạn nộp hồ sơ ứng tuyển hoặc gửi tin tuyển
            dụng. Chúng tôi không gửi hồ sơ, CV hay nội dung tin.
          </p>
        ) : null}
        {custom ? <Toggles value={value} onChange={setValue} idPrefix="cb" scope={scope} /> : null}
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
export function CookieSettings({ scope = 1 }: { scope?: number }) {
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
        scope={scope}
      />
      <Button
        variant="brand"
        size="lg"
        className="self-start"
        onClick={() => {
          saveCookieChoice(value, scope);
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
