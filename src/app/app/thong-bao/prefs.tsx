"use client";

import * as React from "react";
import Link from "next/link";
import { Briefcase01Icon, Mail01Icon, Message01Icon } from "@hugeicons/core-free-icons";
import { updateMyInterestMarketing, updateMyMarketingPrefs } from "@/server/messaging/actions";
import { Panel } from "@/components/page";
import { toastResult } from "@/components/dialogs";
import { Switch } from "@/components/ui/switch";
import { Icon } from "@/components/icon";

/** Lỗi mạng khi gọi server action (không để promise bị từ chối không xử lý). */
const NET_ERROR = { ok: false as const, error: "Không kết nối được máy chủ. Bạn thử lại nhé.", fieldErrors: undefined };

export function NotificationPrefs({
  initial,
  initialInterest,
  email,
  hasPhone,
}: {
  initial: { email: boolean; zns: boolean };
  /** "Gợi ý theo nhu cầu tìm việc" - đồng ý riêng, mặc định tắt. */
  initialInterest: boolean;
  email: string;
  hasPhone: boolean;
}) {
  const [state, setState] = React.useState(initial);
  const [interest, setInterest] = React.useState(initialInterest);
  const [pending, setPending] = React.useState<"email" | "zns" | "interest" | null>(null);
  const updateInterest = async (v: boolean) => {
    const prev = interest;
    setInterest(v);
    setPending("interest");
    const r = await updateMyInterestMarketing({ enabled: v }).catch(() => NET_ERROR);
    setPending(null);
    if (!toastResult(r)) setInterest(prev);
    else setInterest(r.data.enabled);
  };
  const update = async (k: "email" | "zns", v: boolean) => {
    const prev = state;
    const next = { ...state, [k]: v };
    setState(next);
    setPending(k);
    const r = await updateMyMarketingPrefs(next).catch(() => NET_ERROR);
    setPending(null);
    if (!toastResult(r)) setState(prev);
    else setState(r.data);
  };
  const Row = ({
    k,
    icon,
    title,
    desc,
    disabled,
  }: {
    k: "email" | "zns";
    icon: typeof Mail01Icon;
    title: string;
    desc: React.ReactNode;
    disabled?: boolean;
  }) => (
    <div className="flex items-start gap-4 rounded-2xl border p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Icon icon={icon} size={20} />
      </span>
      <label htmlFor={`pref-${k}`} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted-foreground">{desc}</span>
      </label>
      <Switch
        id={`pref-${k}`}
        checked={state[k]}
        disabled={pending !== null || disabled}
        onCheckedChange={(v) => update(k, Boolean(v))}
      />
    </div>
  );
  return (
    <Panel
      title="Tin giới thiệu"
      description="Cơ hội việc làm, mẹo viết CV, sự kiện và tính năng mới. Không quá vài tin mỗi tuần."
    >
      <div className="flex flex-col gap-3">
        <Row k="email" icon={Mail01Icon} title="Email" desc={<>Gửi tới email trong hồ sơ hoặc {email}</>} />
        <Row
          k="zns"
          icon={Message01Icon}
          title="Tin nhắn Zalo (ZNS)"
          disabled={!hasPhone && !state.zns}
          desc={
            hasPhone ? (
              "Gửi tới số điện thoại trong hồ sơ qua Zalo Official Account"
            ) : (
              <>
                Cần số điện thoại trong{" "}
                <Link href="/app/ho-so" className="font-semibold text-primary">
                  Hồ sơ
                </Link>{" "}
                để nhận tin Zalo
              </>
            )
          }
        />
        <div className="flex items-start gap-4 rounded-2xl border p-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Icon icon={Briefcase01Icon} size={20} />
          </span>
          <label htmlFor="pref-interest" className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1">
            <span className="font-semibold">Gợi ý theo nhu cầu tìm việc</span>
            <span className="text-sm text-muted-foreground">
              Chọn email/ZNS giới thiệu theo ngành, vị trí, công ty, khu vực bạn tra cứu qua Kết nối AI. Không bật sẵn,
              tắt bất cứ lúc nào.
              {interest && !state.email && !state.zns ? " Bạn cần bật Email hoặc Zalo ở trên để nhận tin." : ""}
            </span>
          </label>
          <Switch
            id="pref-interest"
            checked={interest}
            disabled={pending !== null}
            onCheckedChange={(v) => updateInterest(Boolean(v))}
          />
        </div>
      </div>
    </Panel>
  );
}
