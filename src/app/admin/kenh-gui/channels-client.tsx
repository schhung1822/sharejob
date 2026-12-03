"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  Copy01Icon,
  Delete02Icon,
  Edit02Icon,
  Link01Icon,
  Mail01Icon,
  Message01Icon,
  RefreshIcon,
  SentIcon,
  Alert02Icon,
} from "@hugeicons/core-free-icons";
import {
  deleteEmailChannel,
  deleteZaloOa,
  moveEmailChannel,
  saveEmailChannel,
  saveZaloOa,
  setDefaultEmailChannel,
  syncZaloTemplates,
  testEmailChannel,
  testZaloOa,
  toggleEmailChannel,
} from "@/server/messaging/actions";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { ConfirmDialog, MoreMenu, ReauthField, ResponsiveDialog, toastResult } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Icon } from "@/components/icon";
import { formatDateTime, formatRelative } from "@/lib/format";
import { Field, ToneBadge } from "@/app/admin/chien-dich/_components/bits";

export type EmailRow = {
  id: string;
  name: string;
  driver: "SMTP" | "GMAIL_OAUTH";
  fromName: string;
  fromEmail: string;
  isDefault: boolean;
  enabled: boolean;
  lastTestAt: string | null;
  lastError: string | null;
  summary: string;
  connected: boolean;
  hasSecret: boolean;
  smtp: { host: string; port: number; secure: boolean; user: string } | null;
  gmail: { clientId: string } | null;
};

export type ZaloRow = {
  id: string;
  name: string;
  appId: string;
  oaId: string | null;
  enabled: boolean;
  hasToken: boolean;
  hasWebhookSecret: boolean;
  tokenExpiresAt: string | null;
  lastError: string | null;
  templates: Array<{
    id: string;
    templateId: string;
    name: string;
    status: string;
    tag: string | null;
    params: number;
    syncedAt: string;
  }>;
};

function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-xl bg-muted px-3 py-2 font-mono text-xs">{value}</code>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={`Sao chép ${label}`}
          onClick={() => {
            void navigator.clipboard?.writeText(value);
            toast.success("Đã sao chép.");
          }}
        >
          <Icon icon={Copy01Icon} />
        </Button>
      </div>
    </div>
  );
}

/* ---------------- Email ---------------- */

function EmailDialog({
  open,
  onOpenChange,
  initial,
  gmailRedirect,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial: EmailRow | null;
  gmailRedirect: string;
}) {
  const router = useRouter();
  const [driver, setDriver] = React.useState<"SMTP" | "GMAIL_OAUTH">("SMTP");
  const [f, setF] = React.useState({
    name: "",
    fromName: "",
    fromEmail: "",
    host: "",
    port: "587",
    secure: false,
    user: "",
    pass: "",
    clientId: "",
    clientSecret: "",
    enabled: true,
  });
  const [code, setCode] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, setPending] = React.useState(false);
  React.useEffect(() => {
    if (!open) return;
    setDriver(initial?.driver ?? "SMTP");
    setF({
      name: initial?.name ?? "",
      fromName: initial?.fromName ?? "sharejob.vn",
      fromEmail: initial?.fromEmail ?? "",
      host: initial?.smtp?.host ?? "",
      port: String(initial?.smtp?.port ?? 587),
      secure: initial?.smtp?.secure ?? false,
      user: initial?.smtp?.user ?? "",
      pass: "",
      clientId: initial?.gmail?.clientId ?? "",
      clientSecret: "",
      enabled: initial?.enabled ?? true,
    });
    setCode("");
    setErrors({});
  }, [open, initial]);
  const up = (k: keyof typeof f, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={initial ? `Sửa kênh "${initial.name}"` : "Thêm kênh email"}
      description="Mật khẩu và secret được mã hoá. Để trống nếu muốn giữ nguyên giá trị đã lưu."
      className="sm:max-w-xl"
      footer={
        <>
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button
            variant="brand"
            size="lg"
            disabled={pending || code.length !== 6}
            onClick={async () => {
              setPending(true);
              const r = await safeCall(() =>
                saveEmailChannel({
                  id: initial?.id,
                  name: f.name,
                  driver,
                  fromName: f.fromName,
                  fromEmail: f.fromEmail,
                  enabled: f.enabled,
                  smtp:
                    driver === "SMTP"
                      ? {
                          host: f.host,
                          port: Number(f.port),
                          secure: f.secure,
                          user: f.user,
                          pass: f.pass || undefined,
                        }
                      : undefined,
                  gmail:
                    driver === "GMAIL_OAUTH"
                      ? { clientId: f.clientId, clientSecret: f.clientSecret || undefined }
                      : undefined,
                  code,
                }),
              );
              setPending(false);
              if (!r) return;
              setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
              if (toastResult(r)) {
                onOpenChange(false);
                router.refresh();
                if (r.data.needsConnect) toast.info('Bấm "Kết nối Google" để cấp quyền gửi email cho kênh này.');
              }
            }}
          >
            {pending ? "Đang lưu..." : "Lưu kênh"}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 pb-2 sm:grid-cols-2">
        <Field label="Loại kênh" htmlFor="e-driver" className="sm:col-span-2">
          <Select
            value={driver}
            onValueChange={(v) => setDriver(v as "SMTP" | "GMAIL_OAUTH")}
            disabled={Boolean(initial)}
          >
            <SelectTrigger id="e-driver" className="h-10 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="SMTP">SMTP (máy chủ email bất kỳ)</SelectItem>
              <SelectItem value="GMAIL_OAUTH">Gmail / Google Workspace (OAuth)</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Tên kênh" htmlFor="e-name" error={errors.name} className="sm:col-span-2">
          <Input id="e-name" value={f.name} onChange={(e) => up("name", e.target.value)} placeholder="VD: SMTP chính" />
        </Field>
        <Field label="Tên người gửi" htmlFor="e-fromname" error={errors.fromName}>
          <Input id="e-fromname" value={f.fromName} onChange={(e) => up("fromName", e.target.value)} />
        </Field>
        <Field label="Email gửi" htmlFor="e-fromemail" error={errors.fromEmail}>
          <Input
            id="e-fromemail"
            type="email"
            value={f.fromEmail}
            onChange={(e) => up("fromEmail", e.target.value)}
            placeholder="hello@noti.vn"
          />
        </Field>
        {driver === "SMTP" ? (
          <>
            <Field label="Máy chủ SMTP" htmlFor="e-host" error={errors["smtp.host"]}>
              <Input
                id="e-host"
                value={f.host}
                onChange={(e) => up("host", e.target.value)}
                placeholder="smtp.example.com"
                className="font-mono"
              />
            </Field>
            <div className="grid grid-cols-[1fr_auto] items-end gap-3">
              <Field label="Cổng" htmlFor="e-port" error={errors["smtp.port"]}>
                <Input
                  id="e-port"
                  inputMode="numeric"
                  value={f.port}
                  onChange={(e) => up("port", e.target.value.replace(/\D/g, ""))}
                  className="font-mono"
                />
              </Field>
              <label htmlFor="e-secure" className="flex h-10 items-center gap-2 text-sm">
                <Switch id="e-secure" checked={f.secure} onCheckedChange={(v) => up("secure", Boolean(v))} /> SSL
              </label>
            </div>
            <Field label="Tài khoản" htmlFor="e-user">
              <Input id="e-user" value={f.user} onChange={(e) => up("user", e.target.value)} autoComplete="off" />
            </Field>
            <Field
              label="Mật khẩu"
              htmlFor="e-pass"
              hint={initial?.hasSecret ? "Đã lưu - để trống nếu giữ nguyên" : undefined}
            >
              <Input
                id="e-pass"
                type="password"
                value={f.pass}
                onChange={(e) => up("pass", e.target.value)}
                autoComplete="new-password"
              />
            </Field>
          </>
        ) : (
          <>
            <Field label="OAuth Client ID" htmlFor="e-cid" error={errors["gmail.clientId"]} className="sm:col-span-2">
              <Input
                id="e-cid"
                value={f.clientId}
                onChange={(e) => up("clientId", e.target.value)}
                className="font-mono"
              />
            </Field>
            <Field
              label="OAuth Client Secret"
              htmlFor="e-csec"
              error={errors["gmail.clientSecret"]}
              hint={initial?.hasSecret ? "Đã lưu - để trống nếu giữ nguyên" : undefined}
              className="sm:col-span-2"
            >
              <Input
                id="e-csec"
                type="password"
                value={f.clientSecret}
                onChange={(e) => up("clientSecret", e.target.value)}
                autoComplete="new-password"
              />
            </Field>
            <div className="sm:col-span-2">
              <CopyField label="Authorized redirect URI (khai báo trong Google Cloud Console)" value={gmailRedirect} />
              <p className="mt-2 text-xs text-muted-foreground">
                Chỉ xin quyền gmail.send. Với Google Workspace, đặt ứng dụng OAuth ở chế độ Internal để không cần Google
                xác minh.
              </p>
            </div>
          </>
        )}
        <label
          htmlFor="e-enabled"
          className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm sm:col-span-2"
        >
          Đang bật
          <Switch id="e-enabled" checked={f.enabled} onCheckedChange={(v) => up("enabled", Boolean(v))} />
        </label>
        <div className="sm:col-span-2">
          <ReauthField value={code} onChange={setCode} />
        </div>
      </div>
    </ResponsiveDialog>
  );
}

/* ---------------- Zalo ---------------- */

function ZaloDialog({
  open,
  onOpenChange,
  initial,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial: ZaloRow | null;
}) {
  const router = useRouter();
  const [f, setF] = React.useState({
    name: "",
    appId: "",
    oaId: "",
    secretKey: "",
    webhookSecret: "",
    refreshToken: "",
    enabled: true,
  });
  const [code, setCode] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, setPending] = React.useState(false);
  React.useEffect(() => {
    if (!open) return;
    setF({
      name: initial?.name ?? "",
      appId: initial?.appId ?? "",
      oaId: initial?.oaId ?? "",
      secretKey: "",
      webhookSecret: "",
      refreshToken: "",
      enabled: initial?.enabled ?? true,
    });
    setCode("");
    setErrors({});
  }, [open, initial]);
  const up = (k: keyof typeof f, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={initial ? `Sửa Zalo OA "${initial.name}"` : "Thêm Zalo OA"}
      description="Lấy App ID và Secret key trong trang quản lý ứng dụng Zalo for Developers."
      footer={
        <>
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button
            variant="brand"
            size="lg"
            disabled={pending || code.length !== 6}
            onClick={async () => {
              setPending(true);
              const r = await safeCall(() =>
                saveZaloOa({
                  id: initial?.id,
                  name: f.name,
                  appId: f.appId,
                  oaId: f.oaId,
                  secretKey: f.secretKey || undefined,
                  webhookSecret: f.webhookSecret || undefined,
                  refreshToken: f.refreshToken || undefined,
                  enabled: f.enabled,
                  code,
                }),
              );
              setPending(false);
              if (!r) return;
              setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
              if (toastResult(r)) {
                onOpenChange(false);
                router.refresh();
              }
            }}
          >
            {pending ? "Đang lưu..." : "Lưu OA"}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 pb-2 sm:grid-cols-2">
        <Field label="Tên hiển thị" htmlFor="z-name" error={errors.name} className="sm:col-span-2">
          <Input
            id="z-name"
            value={f.name}
            onChange={(e) => up("name", e.target.value)}
            placeholder="sharejob.vn"
          />
        </Field>
        <Field label="App ID" htmlFor="z-app" error={errors.appId}>
          <Input id="z-app" value={f.appId} onChange={(e) => up("appId", e.target.value)} className="font-mono" />
        </Field>
        <Field label="OA ID (tuỳ chọn)" htmlFor="z-oa">
          <Input id="z-oa" value={f.oaId} onChange={(e) => up("oaId", e.target.value)} className="font-mono" />
        </Field>
        <Field
          label="Secret key"
          htmlFor="z-sec"
          error={errors.secretKey}
          hint={initial ? "Đã lưu - để trống nếu giữ nguyên" : undefined}
          className="sm:col-span-2"
        >
          <Input
            id="z-sec"
            type="password"
            value={f.secretKey}
            onChange={(e) => up("secretKey", e.target.value)}
            autoComplete="new-password"
          />
        </Field>
        <Field
          label="OA Secret Key của Webhook"
          htmlFor="z-wh"
          error={errors.webhookSecret}
          hint={
            initial?.hasWebhookSecret
              ? "Đã lưu - để trống nếu giữ nguyên"
              : "Trong Zalo for Developers › Webhook. Cần để xác thực thông báo trạng thái tin ZNS."
          }
          className="sm:col-span-2"
        >
          <Input
            id="z-wh"
            type="password"
            value={f.webhookSecret}
            onChange={(e) => up("webhookSecret", e.target.value)}
            autoComplete="new-password"
          />
        </Field>
        <Field
          label="Refresh token (tuỳ chọn)"
          htmlFor="z-rt"
          hint="Có thể bỏ trống rồi bấm Kết nối OA để uỷ quyền trực tiếp."
          className="sm:col-span-2"
        >
          <Input
            id="z-rt"
            type="password"
            value={f.refreshToken}
            onChange={(e) => up("refreshToken", e.target.value)}
            autoComplete="off"
          />
        </Field>
        <label
          htmlFor="z-enabled"
          className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm sm:col-span-2"
        >
          Đang bật
          <Switch id="z-enabled" checked={f.enabled} onCheckedChange={(v) => up("enabled", Boolean(v))} />
        </label>
        <div className="sm:col-span-2">
          <ReauthField value={code} onChange={setCode} />
        </div>
      </div>
    </ResponsiveDialog>
  );
}

/* ---------------- Trang ---------------- */

/** Gọi server action, bắt lỗi mạng (không để promise bị từ chối không xử lý). */
async function safeCall<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch {
    toast.error("Không kết nối được máy chủ. Bạn thử lại nhé.");
    return null;
  }
}

export function ChannelsClient({
  emails,
  zalos,
  notice,
  urls,
}: {
  emails: EmailRow[];
  zalos: ZaloRow[];
  notice: { ok: boolean; text: string } | null;
  urls: { gmailRedirect: string; zaloRedirect: string; zaloWebhook: string };
}) {
  const router = useRouter();
  const [emailDlg, setEmailDlg] = React.useState<{ open: boolean; row: EmailRow | null }>({ open: false, row: null });
  const [zaloDlg, setZaloDlg] = React.useState<{ open: boolean; row: ZaloRow | null }>({ open: false, row: null });
  const [delEmail, setDelEmail] = React.useState<EmailRow | null>(null);
  const [delZalo, setDelZalo] = React.useState<ZaloRow | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  // Thao tác đổi cấu hình gửi cần mã 2FA: hỏi mã rồi mới chạy
  const [gate, setGate] = React.useState<{
    key: string;
    title: string;
    label: string;
    fn: (code: string) => Promise<Parameters<typeof toastResult>[0]>;
  } | null>(null);

  React.useEffect(() => {
    if (!notice) return;
    if (notice.ok) toast.success(notice.text);
    else toast.error(notice.text);
    router.replace("/admin/kenh-gui");
  }, [notice, router]);

  const run = async (key: string, fn: () => Promise<Parameters<typeof toastResult>[0]>) => {
    setBusy(key);
    try {
      const r = await fn();
      if (toastResult(r)) router.refresh();
      return r.ok;
    } catch {
      toast.error("Không kết nối được máy chủ. Bạn thử lại nhé.");
      return false;
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Kênh gửi"
        description="Cấu hình email (SMTP hoặc Gmail OAuth) và Zalo OA để gửi ZNS."
        more={
          <MoreMenu
            items={[
              { label: "Thêm Zalo OA", icon: Message01Icon, onSelect: () => setZaloDlg({ open: true, row: null }) },
            ]}
          />
        }
        action={
          <Button variant="brand" size="lg" onClick={() => setEmailDlg({ open: true, row: null })}>
            <Icon icon={Add01Icon} /> Thêm kênh email
          </Button>
        }
      />

      <Panel
        title="Email"
        description="Kênh mặc định chạy trước. Nếu lỗi, hệ thống tự chuyển xuống kênh tiếp theo theo thứ tự."
        bodyClassName="flex flex-col gap-3"
      >
        {emails.length === 0 ? (
          <EmptyState
            icon={Mail01Icon}
            title="Chưa có kênh email"
            description="Thêm SMTP hoặc kết nối Gmail để gửi email giao dịch và chiến dịch."
            action={
              <Button variant="brand" size="lg" onClick={() => setEmailDlg({ open: true, row: null })}>
                <Icon icon={Add01Icon} /> Thêm kênh email
              </Button>
            }
          />
        ) : (
          emails.map((c, i) => (
            <div key={c.id} className="flex flex-wrap items-center gap-4 rounded-2xl border bg-background/40 p-4">
              <div className="flex flex-col gap-1">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Lên"
                  disabled={i === 0}
                  onClick={() =>
                    setGate({
                      key: `mv${c.id}`,
                      title: `Đưa kênh "${c.name}" lên trước?`,
                      label: "Đổi thứ tự",
                      fn: (code) => moveEmailChannel({ id: c.id, direction: "up", code }),
                    })
                  }
                >
                  <Icon icon={ArrowUp01Icon} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Xuống"
                  disabled={i === emails.length - 1}
                  onClick={() =>
                    setGate({
                      key: `mv${c.id}`,
                      title: `Đưa kênh "${c.name}" xuống sau?`,
                      label: "Đổi thứ tự",
                      fn: (code) => moveEmailChannel({ id: c.id, direction: "down", code }),
                    })
                  }
                >
                  <Icon icon={ArrowDown01Icon} />
                </Button>
              </div>
              <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong>{c.name}</strong>
                  {c.isDefault ? <ToneBadge tone="brand">Mặc định</ToneBadge> : <ToneBadge>Backup {i}</ToneBadge>}
                  <ToneBadge tone="info">{c.driver === "SMTP" ? "SMTP" : "Gmail OAuth"}</ToneBadge>
                  {c.driver === "GMAIL_OAUTH" && !c.connected ? (
                    <ToneBadge tone="warning">Chưa kết nối</ToneBadge>
                  ) : null}
                  {c.lastError ? <ToneBadge tone="danger">Lỗi gần nhất</ToneBadge> : null}
                </div>
                <span className="truncate font-mono text-xs text-muted-foreground">
                  {c.summary} · gửi từ &quot;{c.fromName}&quot; &lt;{c.fromEmail}&gt;
                </span>
                {c.lastError ? (
                  <span className="flex items-start gap-1.5 text-xs text-destructive">
                    <Icon icon={Alert02Icon} size={14} className="mt-px" /> {c.lastError}
                  </span>
                ) : c.lastTestAt ? (
                  <span className="text-xs text-muted-foreground">
                    Kiểm tra lần cuối {formatRelative(c.lastTestAt)}
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 text-sm" htmlFor={`en-${c.id}`}>
                  <Switch
                    id={`en-${c.id}`}
                    checked={c.enabled}
                    onCheckedChange={(v) =>
                      setGate({
                        key: `en${c.id}`,
                        title: v ? `Bật kênh "${c.name}"?` : `Tắt kênh "${c.name}"?`,
                        label: v ? "Bật kênh" : "Tắt kênh",
                        fn: (code) => toggleEmailChannel({ id: c.id, enabled: Boolean(v), code }),
                      })
                    }
                  />
                  <span className="sr-only">Bật kênh {c.name}</span>
                </label>
                {c.driver === "GMAIL_OAUTH" ? (
                  <Button asChild variant="outline" size="sm">
                    <a href={`/api/messaging/gmail/connect?channel=${c.id}`}>
                      <Icon icon={Link01Icon} /> {c.connected ? "Kết nối lại" : "Kết nối Google"}
                    </a>
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy === `t${c.id}`}
                  onClick={() => run(`t${c.id}`, () => testEmailChannel({ id: c.id }))}
                >
                  <Icon icon={SentIcon} /> {busy === `t${c.id}` ? "Đang gửi..." : "Kiểm tra"}
                </Button>
                <MoreMenu
                  label=""
                  items={[
                    ...(!c.isDefault
                      ? [
                          {
                            label: "Đặt làm mặc định",
                            onSelect: () =>
                              setGate({
                                key: `d${c.id}`,
                                title: `Đặt "${c.name}" làm kênh mặc định?`,
                                label: "Đặt mặc định",
                                fn: (code) => setDefaultEmailChannel({ id: c.id, code }),
                              }),
                          },
                        ]
                      : []),
                    { label: "Sửa", icon: Edit02Icon, onSelect: () => setEmailDlg({ open: true, row: c }) },
                    { label: "Xoá", icon: Delete02Icon, destructive: true, onSelect: () => setDelEmail(c) },
                  ]}
                />
              </div>
            </div>
          ))
        )}
      </Panel>

      <Panel
        title="Zalo OA - ZNS"
        description="Chỉ gửi được template ZNS đã được Zalo duyệt. Đồng bộ template sau khi duyệt xong trên Zalo."
        actions={
          <Button variant="outline" size="sm" onClick={() => setZaloDlg({ open: true, row: null })}>
            <Icon icon={Add01Icon} /> Thêm Zalo OA
          </Button>
        }
        bodyClassName="flex flex-col gap-4"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <CopyField label="Callback URL (khai báo trong ứng dụng Zalo)" value={urls.zaloRedirect} />
          <CopyField label="Webhook URL" value={urls.zaloWebhook} />
        </div>
        {zalos.length === 0 ? (
          <EmptyState
            icon={Message01Icon}
            title="Chưa kết nối Zalo OA"
            description="Thêm OA để gửi tin ZNS tới số điện thoại ứng viên."
          />
        ) : (
          zalos.map((o) => {
            const expired = !o.tokenExpiresAt || new Date(o.tokenExpiresAt).getTime() < Date.now();
            return (
              <div key={o.id} className="flex flex-col gap-3 rounded-2xl border bg-background/40 p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong>{o.name}</strong>
                      {!o.enabled ? <ToneBadge>Đang tắt</ToneBadge> : null}
                      {!o.hasToken ? (
                        <ToneBadge tone="warning">Chưa uỷ quyền</ToneBadge>
                      ) : expired ? (
                        <ToneBadge tone="info">Token tự làm mới khi gửi</ToneBadge>
                      ) : (
                        <ToneBadge tone="success">Token hợp lệ</ToneBadge>
                      )}
                    </div>
                    <span className="font-mono text-xs text-muted-foreground">
                      App {o.appId}
                      {o.oaId ? ` · OA ${o.oaId}` : ""}
                      {o.tokenExpiresAt ? ` · hết hạn ${formatDateTime(o.tokenExpiresAt)}` : ""}
                    </span>
                    {o.lastError ? <span className="text-xs text-destructive">{o.lastError}</span> : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/zalo/connect?oa=${o.id}`}>
                        <Icon icon={Link01Icon} /> Kết nối OA
                      </a>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!o.hasToken || busy === `zt${o.id}`}
                      onClick={() => run(`zt${o.id}`, () => testZaloOa({ id: o.id }))}
                    >
                      Kiểm tra token
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!o.hasToken || busy === `zs${o.id}`}
                      onClick={() =>
                        setGate({
                          key: `zs${o.id}`,
                          title: `Đồng bộ template ZNS của "${o.name}"?`,
                          label: "Đồng bộ",
                          fn: (code) => syncZaloTemplates({ id: o.id, code }),
                        })
                      }
                    >
                      <Icon icon={RefreshIcon} /> {busy === `zs${o.id}` ? "Đang đồng bộ..." : "Đồng bộ template"}
                    </Button>
                    <MoreMenu
                      label=""
                      items={[
                        { label: "Sửa", icon: Edit02Icon, onSelect: () => setZaloDlg({ open: true, row: o }) },
                        { label: "Xoá", icon: Delete02Icon, destructive: true, onSelect: () => setDelZalo(o) },
                      ]}
                    />
                  </div>
                </div>
                {o.templates.length ? (
                  <div className="overflow-x-auto rounded-xl border bg-card">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="pl-4">Template</TableHead>
                          <TableHead>Mã</TableHead>
                          <TableHead>Trạng thái</TableHead>
                          <TableHead>Tham số</TableHead>
                          <TableHead className="pr-4">Đồng bộ</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {o.templates.map((t) => (
                          <TableRow key={t.id}>
                            <TableCell className="pl-4 font-medium">{t.name}</TableCell>
                            <TableCell className="font-mono text-xs">{t.templateId}</TableCell>
                            <TableCell>
                              <ToneBadge tone={/enable|approved|active/i.test(t.status) ? "success" : "warning"}>
                                {t.status}
                              </ToneBadge>
                            </TableCell>
                            <TableCell className="font-mono text-xs">{t.params}</TableCell>
                            <TableCell className="pr-4 text-xs text-muted-foreground">
                              {formatRelative(t.syncedAt)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Chưa có template. Bấm &quot;Đồng bộ template&quot; sau khi uỷ quyền.
                  </p>
                )}
              </div>
            );
          })
        )}
      </Panel>

      <EmailDialog
        open={emailDlg.open}
        onOpenChange={(o) => setEmailDlg((s) => ({ ...s, open: o }))}
        initial={emailDlg.row}
        gmailRedirect={urls.gmailRedirect}
      />
      <ZaloDialog
        open={zaloDlg.open}
        onOpenChange={(o) => setZaloDlg((s) => ({ ...s, open: o }))}
        initial={zaloDlg.row}
      />
      <ConfirmDialog
        open={Boolean(gate)}
        onOpenChange={(o) => !o && setGate(null)}
        destructive={false}
        reauth
        title={gate?.title ?? ""}
        description="Thao tác thay đổi cấu hình gửi tin - nhập mã xác thực 2 bước để tiếp tục."
        confirmLabel={gate?.label ?? "Xác nhận"}
        onConfirm={async (code) => {
          if (!gate) return;
          const g = gate;
          return run(g.key, () => g.fn(code ?? ""));
        }}
      />
      <ConfirmDialog
        open={Boolean(delEmail)}
        onOpenChange={(o) => !o && setDelEmail(null)}
        reauth
        title={`Xoá kênh "${delEmail?.name ?? ""}"?`}
        description="Kênh và thông tin đăng nhập sẽ bị xoá. Tin đang chờ sẽ dùng kênh còn lại."
        confirmLabel="Xoá kênh"
        onConfirm={async (code) => {
          if (!delEmail) return;
          const r = await deleteEmailChannel({ id: delEmail.id, code: code ?? "" });
          if (toastResult(r)) router.refresh();
          else return false;
        }}
      />
      <ConfirmDialog
        open={Boolean(delZalo)}
        onOpenChange={(o) => !o && setDelZalo(null)}
        reauth
        title={`Xoá Zalo OA "${delZalo?.name ?? ""}"?`}
        description="Token và template đã đồng bộ sẽ bị xoá. Mẫu tin ZNS dùng OA này sẽ không gửi được."
        confirmLabel="Xoá OA"
        onConfirm={async (code) => {
          if (!delZalo) return;
          const r = await deleteZaloOa({ id: delZalo.id, code: code ?? "" });
          if (toastResult(r)) router.refresh();
          else return false;
        }}
      />
    </>
  );
}
