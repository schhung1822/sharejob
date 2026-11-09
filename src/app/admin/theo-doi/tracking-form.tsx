"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Alert02Icon,
  ChartHistogramIcon,
  CheckmarkCircle02Icon,
  Key01Icon,
  SentIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/icon";
import { PageHeader, Panel, StatusDot } from "@/components/page";
import { ConfirmDialog, MoreMenu, toastResult } from "@/components/dialogs";
import { saveTrackingGeneral, saveTrackingToken, sendTrackingTestEvent } from "@/server/tracking/actions";
import type { TrackingStatus } from "@/server/tracking/config";
import { formatDateTime } from "@/lib/format";

/** Lỗi mạng khi gọi server action (không để promise bị từ chối không xử lý). */
const NET_ERROR = { ok: false as const, error: "Không kết nối được máy chủ. Bạn thử lại nhé.", fieldErrors: undefined };

type General = {
  firstPartyEnabled: boolean;
  gtmEnabled: boolean;
  gtmId: string;
  metaEnabled: boolean;
  metaPixelId: string;
  metaCapiEnabled: boolean;
  metaTestEventCode: string;
  metaApiVersion: string;
  tiktokEnabled: boolean;
  tiktokPixelId: string;
  tiktokApiEnabled: boolean;
  tiktokTestEventCode: string;
  sendHashedIdentifiers: boolean;
};

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function ToggleRow({
  id,
  title,
  description,
  checked,
  onChange,
  disabled,
}: {
  id: string;
  title: string;
  description?: React.ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <Label htmlFor={id} className="flex flex-col items-start gap-1">
        <span className="font-semibold">{title}</span>
        {description ? (
          <span className="text-xs font-normal leading-relaxed text-muted-foreground">{description}</span>
        ) : null}
      </Label>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={(v) => onChange(Boolean(v))}
        disabled={disabled}
        className="mt-0.5"
      />
    </div>
  );
}

function SendStatusLine({ s }: { s?: TrackingStatus["meta"] }) {
  if (!s) return <p className="text-xs text-muted-foreground">Chưa gửi sự kiện nào phía server.</p>;
  return (
    <p className="flex items-start gap-2 text-xs">
      <StatusDot tone={s.ok ? "success" : "danger"} />
      <span className={s.ok ? "text-muted-foreground" : "text-destructive"}>
        {s.ok ? "Gửi thành công" : "Gửi lỗi"} · {s.event}
        {s.test ? " (thử)" : ""} · {formatDateTime(s.at)}
        {s.error ? ` · ${s.error}` : ""}
      </span>
    </p>
  );
}

export function TrackingForm({
  initial,
  tokens,
  status,
  events,
  totpEnabled,
  appUrl,
}: {
  initial: General;
  tokens: { meta: string | null; tiktok: string | null };
  status: TrackingStatus;
  events: Array<{ name: string; label: string; meta: string | null; tiktok: string | null; conversion: boolean }>;
  totpEnabled: boolean;
  appUrl: string;
}) {
  const router = useRouter();
  const [v, setV] = React.useState<General>(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);
  const [tokenDialog, setTokenDialog] = React.useState<null | "meta" | "tiktok">(null);
  const [tokenValue, setTokenValue] = React.useState("");
  const [testing, setTesting] = React.useState<null | "meta" | "tiktok">(null);
  const set = <K extends keyof General>(k: K, val: General[K]) => setV((s) => ({ ...s, [k]: val }));
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const r = await saveTrackingGeneral(v).catch(() => NET_ERROR);
    setSaving(false);
    setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
    if (toastResult(r)) router.refresh();
  };

  const test = async (kind: "meta" | "tiktok") => {
    if (dirty) {
      toast.error("Bạn lưu cấu hình trước khi gửi thử nhé.");
      return;
    }
    setTesting(kind);
    const r = await sendTrackingTestEvent({ kind }).catch(() => NET_ERROR);
    setTesting(null);
    toastResult(r);
    router.refresh();
  };

  return (
    <>
      <PageHeader
        title="Theo dõi & chuyển đổi"
        description="Google Tag Manager, Meta Pixel + Conversions API, TikTok Pixel + Events API - chỉ chạy khi người dùng đồng ý cookie."
        action={
          <Button type="submit" form="tracking-form" variant="brand" size="lg" disabled={saving || !dirty}>
            {saving ? "Đang lưu..." : "Lưu cấu hình"}
          </Button>
        }
        more={
          <MoreMenu items={[{ label: "Xem phân tích truy cập", icon: ChartHistogramIcon, href: "/admin/phan-tich" }]} />
        }
      />

      {!totpEnabled ? (
        <p className="flex items-start gap-2 rounded-2xl bg-warning/15 px-4 py-3 text-sm text-warning-foreground">
          <Icon icon={Alert02Icon} className="mt-0.5" />
          <span>
            Đổi token cần mã xác thực 2 bước.{" "}
            <Link href="/admin/tai-khoan" className="font-semibold underline">
              Bật 2FA
            </Link>{" "}
            trước khi nhập token.
          </span>
        </p>
      ) : null}

      <form id="tracking-form" onSubmit={submit} className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel title="Thống kê first-party" description="Dữ liệu cho trang Phân tích truy cập và Nguồn ứng viên.">
          <div className="flex flex-col gap-4">
            <ToggleRow
              id="fp"
              title="Ghi nhận lượt truy cập"
              description="Chưa đồng ý cookie phân tích: đếm ẩn danh (mã xoay theo ngày, không cookie, không lưu IP). Đã đồng ý: có cookie aicv_vid/aicv_sid để đếm chính xác người dùng quay lại."
              checked={v.firstPartyEnabled}
              onChange={(x) => set("firstPartyEnabled", x)}
            />
          </div>
        </Panel>

        <Panel
          title="Google Tag Manager"
          description="Tải khi người dùng đồng ý Phân tích hoặc Quảng cáo, kèm Google Consent Mode v2."
        >
          <div className="flex flex-col gap-4">
            <ToggleRow id="gtm-on" title="Bật GTM" checked={v.gtmEnabled} onChange={(x) => set("gtmEnabled", x)} />
            <Field id="gtm-id" label="Container ID" hint="Dạng GTM-XXXXXXX" error={errors.gtmId}>
              <Input
                id="gtm-id"
                value={v.gtmId}
                onChange={(e) => set("gtmId", e.target.value.toUpperCase())}
                placeholder="GTM-XXXXXXX"
                className="font-mono"
              />
            </Field>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Sự kiện được đẩy vào <code>dataLayer</code>: <code>virtual_page_view</code>, <code>sign_up</code>,{" "}
              <code>profile_completed</code>, <code>cv_created</code>, <code>cv_downloaded</code> (kèm{" "}
              <code>event_id</code>). Mặc định consent là <code>denied</code> và được cập nhật theo lựa chọn cookie.
            </p>
          </div>
        </Panel>

        <Panel
          title="Meta (Facebook)"
          description="Pixel trên trình duyệt + Conversions API phía server, khử trùng lặp bằng event_id."
        >
          <div className="flex flex-col gap-4">
            <ToggleRow
              id="meta-on"
              title="Bật Meta Pixel"
              checked={v.metaEnabled}
              onChange={(x) => set("metaEnabled", x)}
            />
            <Field id="meta-pixel" label="Pixel ID" error={errors.metaPixelId}>
              <Input
                id="meta-pixel"
                inputMode="numeric"
                value={v.metaPixelId}
                onChange={(e) => set("metaPixelId", e.target.value.replace(/\D/g, ""))}
                placeholder="123456789012345"
                className="font-mono"
              />
            </Field>
            <div className="h-px bg-border" />
            <ToggleRow
              id="capi-on"
              title="Bật Conversions API"
              description={tokens.meta ? undefined : "Cần nhập access token trước."}
              checked={v.metaCapiEnabled}
              onChange={(x) => set("metaCapiEnabled", x)}
              disabled={!tokens.meta}
            />
            <div className="flex flex-wrap items-end gap-3">
              <Field id="meta-token" label="Access token">
                <div className="flex items-center gap-2">
                  <Input id="meta-token" value={tokens.meta ?? "Chưa có"} readOnly className="w-44 font-mono" />
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => {
                      setTokenValue("");
                      setTokenDialog("meta");
                    }}
                  >
                    <Icon icon={Key01Icon} /> {tokens.meta ? "Đổi token" : "Nhập token"}
                  </Button>
                </div>
              </Field>
              <Field id="meta-ver" label="Graph API" error={errors.metaApiVersion}>
                <Input
                  id="meta-ver"
                  value={v.metaApiVersion}
                  onChange={(e) => set("metaApiVersion", e.target.value)}
                  className="w-24 font-mono"
                />
              </Field>
            </div>
            <Field
              id="meta-test"
              label="Test event code"
              hint="Chỉ dùng khi kiểm thử trong Events Manager › Test events. Để trống khi chạy thật."
            >
              <Input
                id="meta-test"
                value={v.metaTestEventCode}
                onChange={(e) => set("metaTestEventCode", e.target.value)}
                placeholder="TEST12345"
                className="font-mono"
              />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SendStatusLine s={status.meta} />
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => test("meta")}
                disabled={testing !== null}
              >
                <Icon icon={SentIcon} /> {testing === "meta" ? "Đang gửi..." : "Gửi sự kiện thử"}
              </Button>
            </div>
          </div>
        </Panel>

        <Panel
          title="TikTok"
          description="Pixel trên trình duyệt + Events API v1.3 phía server, khử trùng lặp bằng event_id."
        >
          <div className="flex flex-col gap-4">
            <ToggleRow
              id="tt-on"
              title="Bật TikTok Pixel"
              checked={v.tiktokEnabled}
              onChange={(x) => set("tiktokEnabled", x)}
            />
            <Field id="tt-pixel" label="Pixel ID (pixel code)" error={errors.tiktokPixelId}>
              <Input
                id="tt-pixel"
                value={v.tiktokPixelId}
                onChange={(e) => set("tiktokPixelId", e.target.value.toUpperCase().replace(/\s/g, ""))}
                placeholder="C1A2B3C4D5E6F7G8H9I0"
                className="font-mono"
              />
            </Field>
            <div className="h-px bg-border" />
            <ToggleRow
              id="ttapi-on"
              title="Bật Events API"
              description={tokens.tiktok ? undefined : "Cần nhập access token trước."}
              checked={v.tiktokApiEnabled}
              onChange={(x) => set("tiktokApiEnabled", x)}
              disabled={!tokens.tiktok}
            />
            <Field id="tt-token" label="Access token">
              <div className="flex items-center gap-2">
                <Input id="tt-token" value={tokens.tiktok ?? "Chưa có"} readOnly className="w-44 font-mono" />
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => {
                    setTokenValue("");
                    setTokenDialog("tiktok");
                  }}
                >
                  <Icon icon={Key01Icon} /> {tokens.tiktok ? "Đổi token" : "Nhập token"}
                </Button>
              </div>
            </Field>
            <Field
              id="tt-test"
              label="Test event code"
              hint="Lấy trong TikTok Events Manager › Test events. Để trống khi chạy thật."
            >
              <Input
                id="tt-test"
                value={v.tiktokTestEventCode}
                onChange={(e) => set("tiktokTestEventCode", e.target.value)}
                placeholder="TEST12345"
                className="font-mono"
              />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SendStatusLine s={status.tiktok} />
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => test("tiktok")}
                disabled={testing !== null}
              >
                <Icon icon={SentIcon} /> {testing === "tiktok" ? "Đang gửi..." : "Gửi sự kiện thử"}
              </Button>
            </div>
          </div>
        </Panel>

        <Panel title="Định danh đã băm (Advanced Matching)" className="xl:col-span-2">
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3 rounded-2xl bg-warning/15 p-4 text-sm leading-relaxed text-warning-foreground">
              <Icon icon={Alert02Icon} size={18} className="mt-0.5" />
              <div className="flex flex-col gap-1">
                <p className="font-semibold">Cân nhắc pháp lý trước khi bật</p>
                <p>
                  Email và số điện thoại đã băm SHA-256 vẫn là <strong>dữ liệu cá nhân</strong> theo Luật Bảo vệ dữ liệu
                  cá nhân 2025, và việc gửi cho Meta/TikTok là <strong>chuyển dữ liệu ra nước ngoài</strong>. Chỉ bật
                  khi Chính sách bảo mật đã nêu rõ việc này, đã có hồ sơ đánh giá tác động (nếu thuộc diện phải lập) và
                  luật sư đã rà soát. Dữ liệu chỉ được gửi cho người đã đồng ý cookie Quảng cáo.
                </p>
              </div>
            </div>
            <ToggleRow
              id="hashed"
              title="Gửi email / SĐT đã băm qua Conversions API và Events API"
              description="Mặc định TẮT. Khi tắt, server chỉ gửi IP, trình duyệt, cookie _fbp/_fbc/_ttp và event_id."
              checked={v.sendHashedIdentifiers}
              onChange={(x) => set("sendHashedIdentifiers", x)}
            />
          </div>
        </Panel>
      </form>

      <Panel
        title="Sự kiện chuẩn"
        description="Tên sự kiện gửi tới từng nền tảng. Sự kiện chuyển đổi được gửi cả phía server."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="py-2 pr-3 text-left font-medium">Sự kiện</th>
                <th className="px-3 py-2 text-left font-medium">Mã</th>
                <th className="px-3 py-2 text-left font-medium">Meta</th>
                <th className="px-3 py-2 text-left font-medium">TikTok</th>
                <th className="py-2 pl-3 text-left font-medium">Chuyển đổi</th>
              </tr>
            </thead>
            <tbody>
              {events
                .filter((e) => e.name !== "user_engagement")
                .map((e) => (
                  <tr key={e.name} className="border-b last:border-0">
                    <td className="py-2 pr-3">{e.label}</td>
                    <td className="px-3 py-2 font-mono text-[13px]">{e.name}</td>
                    <td className="px-3 py-2 font-mono text-[13px]">{e.meta ?? "-"}</td>
                    <td className="px-3 py-2 font-mono text-[13px]">{e.tiktok ?? "-"}</td>
                    <td className="py-2 pl-3">
                      {e.conversion ? (
                        <Badge variant="secondary" className="gap-1">
                          <Icon icon={CheckmarkCircle02Icon} size={12} /> Có
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">Không</span>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Bộ thu first-party: <code className="font-mono">{appUrl || ""}/api/t</code> · Script chỉ tải khi người dùng
          đồng ý cookie tương ứng.
        </p>
      </Panel>

      <ConfirmDialog
        open={tokenDialog !== null}
        onOpenChange={(o) => !o && setTokenDialog(null)}
        title={tokenDialog === "meta" ? "Access token Conversions API" : "Access token TikTok Events API"}
        description="Token được mã hoá khi lưu và không bao giờ hiển thị lại. Để trống để xoá token hiện tại."
        confirmLabel="Lưu token"
        destructive={false}
        reauth
        onConfirm={async (code) => {
          if (!tokenDialog) return false;
          const r = await saveTrackingToken({ kind: tokenDialog, token: tokenValue, code });
          if (toastResult(r)) {
            router.refresh();
            return true;
          }
          return false;
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="token-input">Token</Label>
          <Input
            id="token-input"
            type="password"
            autoComplete="off"
            value={tokenValue}
            onChange={(e) => setTokenValue(e.target.value)}
            placeholder={tokenDialog === "meta" ? "EAAB..." : "Access token từ TikTok Events Manager"}
            className="font-mono"
          />
        </div>
      </ConfirmDialog>
    </>
  );
}
