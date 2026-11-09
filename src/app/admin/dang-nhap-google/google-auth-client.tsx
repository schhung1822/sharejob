"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckmarkCircle02Icon, Alert02Icon, Copy01Icon, ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PageHeader, Panel } from "@/components/page";
import { ConfirmDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { formatDateTime } from "@/lib/format";
import { saveGoogleAuthAction } from "@/server/admin/google-auth";

type Summary = {
  clientId: string;
  hasSecret: boolean;
  enabled: boolean;
  updatedAt: string | null;
  activeSource: "admin" | "env" | null;
  envConfigured: boolean;
};

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-xl border bg-muted/40 px-3 py-2.5 font-mono text-xs">
          {value}
        </code>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-10 shrink-0"
          aria-label={`Sao chép ${label}`}
          onClick={() => {
            void navigator.clipboard.writeText(value).then(() => toast.success("Đã sao chép."));
          }}
        >
          <Icon icon={Copy01Icon} />
        </Button>
      </div>
    </div>
  );
}

export function GoogleAuthClient({
  summary,
  appUrl,
  redirectUri,
  has2fa,
}: {
  summary: Summary;
  appUrl: string;
  redirectUri: string;
  has2fa: boolean;
}) {
  const router = useRouter();
  const [clientId, setClientId] = React.useState(summary.clientId);
  const [secret, setSecret] = React.useState("");
  const [enabled, setEnabled] = React.useState(summary.enabled);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, setPending] = React.useState(false);
  const [reauth, setReauth] = React.useState(false);

  const configured = summary.hasSecret || summary.envConfigured;
  const needsReauth =
    configured && (Boolean(secret) || clientId !== summary.clientId || enabled !== summary.enabled);

  async function save(code?: string) {
    setPending(true);
    setErrors({});
    const r = await saveGoogleAuthAction({ clientId, clientSecret: secret, enabled, code });
    setPending(false);
    if (!r.ok) {
      setErrors(r.fieldErrors ?? {});
      toast.error(r.error);
      return false;
    }
    toast.success(r.message ?? "Đã lưu.");
    setSecret("");
    router.refresh();
    return true;
  }

  const status =
    summary.activeSource === "admin"
      ? { tone: "ok", text: "Đang hoạt động - dùng cấu hình trong Admin." }
      : summary.activeSource === "env"
        ? {
            tone: "ok",
            text: "Đang hoạt động - dùng AUTH_GOOGLE_ID trong .env. Lưu cấu hình ở đây để quản lý trong Admin (sẽ được ưu tiên).",
          }
        : {
            tone: "warn",
            text: "Chưa cấu hình - ứng viên chưa đăng nhập được. Quản trị viên dùng link đăng nhập một lần.",
          };

  return (
    <>
      <PageHeader
        title="Đăng nhập Google"
        description="Cấu hình Google OAuth để ứng viên và quản trị viên đăng nhập bằng tài khoản Google."
        action={
          <Button
            variant="brand"
            size="lg"
            disabled={pending}
            onClick={() => (needsReauth ? setReauth(true) : void save())}
          >
            {pending ? "Đang lưu..." : "Lưu cấu hình"}
          </Button>
        }
      />

      <div
        className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${status.tone === "ok" ? "border-success/30 bg-success/10" : "border-warning/40 bg-warning/10 text-warning-foreground"}`}
        role="status"
      >
        <Icon icon={status.tone === "ok" ? CheckmarkCircle02Icon : Alert02Icon} size={18} className="mt-0.5" />
        <p>
          {status.text}
          {summary.updatedAt ? (
            <span className="text-muted-foreground"> · Cập nhật {formatDateTime(summary.updatedAt)}</span>
          ) : null}
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel
          title="Thông tin OAuth client"
          description="Lấy từ Google Cloud Console. Client Secret được mã hoá và không hiển thị lại."
        >
          <form
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (needsReauth) setReauth(true);
              else void save();
            }}
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="g-id">Client ID</Label>
              <Input
                id="g-id"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="123456-abc.apps.googleusercontent.com"
                className="font-mono text-sm"
                aria-invalid={Boolean(errors.clientId)}
                autoComplete="off"
              />
              {errors.clientId ? <p className="text-xs text-destructive">{errors.clientId}</p> : null}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="g-secret">Client Secret</Label>
              <Input
                id="g-secret"
                type="password"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder={summary.hasSecret ? "Đã lưu - để trống nếu không đổi" : "GOCSPX-..."}
                className="font-mono text-sm"
                aria-invalid={Boolean(errors.clientSecret)}
                autoComplete="new-password"
              />
              {errors.clientSecret ? <p className="text-xs text-destructive">{errors.clientSecret}</p> : null}
            </div>
            <label htmlFor="g-enabled" className="flex items-center justify-between gap-4 rounded-2xl border p-4">
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">Bật đăng nhập bằng Google</span>
                <span className="text-xs text-muted-foreground">Tắt tạm thời mà không xoá cấu hình.</span>
              </span>
              <Switch id="g-enabled" checked={enabled} onCheckedChange={(v) => setEnabled(Boolean(v))} />
            </label>
            {configured && !has2fa ? (
              <p className="text-xs text-warning-foreground">
                Đổi cấu hình đã lưu cần mã 2FA.{" "}
                <Link href="/admin/tai-khoan" className="font-semibold underline">
                  Bật xác thực 2 bước
                </Link>
              </p>
            ) : null}
            <button type="submit" className="sr-only">
              Lưu
            </button>
          </form>
        </Panel>

        <Panel title="Thiết lập trên Google Cloud" description="Làm một lần, khoảng 5 phút.">
          <div className="flex flex-col gap-5 text-sm">
            <ol className="flex list-decimal flex-col gap-2 pl-5 text-muted-foreground">
              <li>
                Mở{" "}
                <a
                  href="https://console.cloud.google.com/apis/credentials"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-primary"
                >
                  Google Cloud Console › Credentials <Icon icon={ArrowUpRight01Icon} />
                </a>
                .
              </li>
              <li>
                <strong className="text-foreground">OAuth consent screen</strong>: loại External, điền tên ứng dụng,
                email hỗ trợ, link Chính sách bảo mật ({appUrl}/bao-mat) và Điều khoản ({appUrl}/dieu-khoan). Scope chỉ
                cần <code>openid email profile</code>.
              </li>
              <li>
                <strong className="text-foreground">Create credentials › OAuth client ID</strong>, loại{" "}
                <em>Web application</em>, dán 2 giá trị bên dưới.
              </li>
              <li>Sao chép Client ID và Client Secret vào form bên trái, bấm Lưu cấu hình.</li>
              <li>
                Chuyển consent screen sang <strong className="text-foreground">In production</strong> để mọi tài khoản
                Google đăng nhập được.
              </li>
            </ol>
            <CopyRow label="Authorized JavaScript origins" value={appUrl || "(chưa đặt APP_URL)"} />
            <CopyRow label="Authorized redirect URIs" value={redirectUri} />
          </div>
        </Panel>
      </div>

      <ConfirmDialog
        open={reauth}
        onOpenChange={setReauth}
        title="Xác nhận đổi cấu hình đăng nhập Google"
        description="Cấu hình sai sẽ làm ứng viên không đăng nhập được. Nhập mã 2FA để tiếp tục."
        confirmLabel="Lưu cấu hình"
        destructive={false}
        reauth
        onConfirm={async (code) => save(code)}
      />
    </>
  );
}
