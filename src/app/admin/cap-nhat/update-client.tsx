"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  CheckmarkCircle02Icon,
  Alert02Icon,
  RefreshIcon,
  Download01Icon,
  ArrowUpRight01Icon,
  Clock01Icon,
  CloudServerIcon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, KpiCard, PageHeader, Panel } from "@/components/page";
import { ConfirmDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { checkUpdateAction, startUpdateAction, updateStatusAction } from "@/server/system/actions";

type Current = { version: string; sha: string | null; shortSha: string; buildTime: string | null };
type Check = Extract<Awaited<ReturnType<typeof checkUpdateAction>>, { ok: true }>["data"];
type Status = Extract<Awaited<ReturnType<typeof updateStatusAction>>, { ok: true }>["data"];

const MODE_LABEL: Record<string, string> = {
  "cloudflare-tunnel": "Cloudflare Tunnel",
  "cloudflare-origin": "Cloudflare proxy + Origin Certificate",
  direct: "Trỏ thẳng IP · Let's Encrypt",
};

export function UpdateClient({
  current,
  github,
  updaterReady,
  has2fa,
  deployMode,
  domain,
}: {
  current: Current;
  github: { repo: string; branch: string; username: string; tokenHint: string } | null;
  updaterReady: boolean;
  has2fa: boolean;
  deployMode: string | null;
  domain: string | null;
}) {
  const [check, setCheck] = React.useState<Check | null>(null);
  const [checking, setChecking] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const [status, setStatus] = React.useState<Status | null>(null);
  const [lostConnection, setLostConnection] = React.useState(false);
  const logRef = React.useRef<HTMLPreElement>(null);

  const running = Boolean(status && "running" in status && (status.running || status.status === "running"));

  const loadStatus = React.useCallback(async () => {
    try {
      const r = await updateStatusAction();
      setLostConnection(false);
      if (r.ok) setStatus(r.data);
      return r.ok ? r.data : null;
    } catch {
      // Web đang khởi động lại trong lúc cập nhật
      setLostConnection(true);
      return null;
    }
  }, []);

  React.useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  // Theo dõi khi đang cập nhật (kể cả lúc web khởi động lại)
  React.useEffect(() => {
    if (!running && !lostConnection) return;
    const t = setInterval(async () => {
      const s = await loadStatus();
      if (s && "status" in s && !s.running && s.status !== "running") {
        clearInterval(t);
        if (s.status === "success") {
          toast.success("Cập nhật thành công. Đang tải lại trang...");
          setTimeout(() => window.location.reload(), 1500);
        } else if (s.status === "failed") {
          toast.error("Cập nhật không thành công. Hệ thống đã giữ phiên bản cũ - xem nhật ký bên dưới.");
        }
      }
    }, 2500);
    return () => clearInterval(t);
  }, [running, lostConnection, loadStatus]);

  React.useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [status]);

  async function runCheck() {
    setChecking(true);
    const r = await checkUpdateAction();
    setChecking(false);
    if (r.ok) {
      setCheck(r.data);
      if (!r.data.hasUpdate)
        toast.success(r.data.current.sha ? "Bạn đang dùng phiên bản mới nhất." : "Đã lấy thông tin bản mới nhất.");
    } else toast.error(r.error);
  }

  const step = status && "step" in status ? status.step : null;
  const canUpdate = Boolean(check?.hasUpdate) && updaterReady && !running;

  return (
    <>
      <PageHeader
        title="Cập nhật hệ thống"
        description="Kiểm tra phiên bản mới trên GitHub và cập nhật tự động. Dữ liệu được sao lưu trước mỗi lần cập nhật."
        action={
          <Button variant="brand" size="lg" onClick={runCheck} disabled={checking || !github || running}>
            <Icon icon={checking ? Loading03Icon : RefreshIcon} className={checking ? "animate-spin" : undefined} />
            {checking ? "Đang kiểm tra..." : "Kiểm tra cập nhật"}
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <KpiCard label="Phiên bản đang chạy" value={`v${current.version}`} hint={`Commit ${current.shortSha}`} />
        <KpiCard
          label="Bản build"
          value={current.buildTime ? formatRelative(current.buildTime) : "-"}
          hint={current.buildTime ? formatDateTime(current.buildTime) : "Môi trường phát triển"}
        />
        <KpiCard
          label="Nguồn cập nhật"
          value={github ? github.branch : "Chưa cấu hình"}
          hint={github ? github.repo : "Thiếu GITHUB_* trong .env"}
          tone={github ? "default" : "warning"}
        />
        <KpiCard
          label="Bộ cập nhật"
          value={
            updaterReady
              ? status && "available" in status && status.available
                ? "Sẵn sàng"
                : "Đang kiểm tra"
              : "Chưa cài"
          }
          hint={
            deployMode
              ? `${MODE_LABEL[deployMode] ?? deployMode}${domain ? ` · ${domain}` : ""}`
              : "Cài bằng deploy/install.sh"
          }
          tone={updaterReady ? "success" : "warning"}
        />
      </div>

      {!has2fa ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-warning-foreground sm:flex-row sm:items-center">
          <p className="flex-1">Cập nhật hệ thống cần mã xác thực 2 bước. Bạn bật 2FA trước nhé.</p>
          <Button asChild variant="outline" size="lg">
            <Link href="/admin/tai-khoan">Bật xác thực 2 bước</Link>
          </Button>
        </div>
      ) : null}

      {running || lostConnection ? (
        <Panel
          title="Đang cập nhật"
          description={
            lostConnection
              ? "Web đang khởi động lại với phiên bản mới - trang sẽ tự kết nối lại."
              : "Bạn có thể ở lại trang này để theo dõi."
          }
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 font-medium">
                <Icon icon={Loading03Icon} className="animate-spin text-primary" />
                {step ? `Bước ${step.n}/${step.total}: ${step.label}` : "Đang bắt đầu..."}
              </span>
              <span className="font-mono text-xs text-muted-foreground tabular">
                {step ? `${Math.round((step.n / step.total) * 100)}%` : ""}
              </span>
            </div>
            <Progress value={step ? (step.n / step.total) * 100 : 5} className="h-2" aria-label="Tiến độ cập nhật" />
          </div>
        </Panel>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel
          title="Phiên bản mới"
          description={
            github
              ? `Từ ${github.repo} · nhánh ${github.branch} · tài khoản ${github.username} (${github.tokenHint})`
              : undefined
          }
          actions={
            check?.hasUpdate ? (
              <Button variant="brand" onClick={() => setConfirm(true)} disabled={!canUpdate || !has2fa}>
                <Icon icon={Download01Icon} /> Cập nhật ngay
              </Button>
            ) : null
          }
        >
          {!github ? (
            <EmptyState
              icon={Alert02Icon}
              title="Chưa cấu hình GitHub"
              description="Thêm GITHUB_USERNAME, GITHUB_TOKEN (token classic, quyền repo), GITHUB_REPO, GITHUB_BRANCH vào .env trên máy chủ rồi khởi động lại."
            />
          ) : checking ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
            </div>
          ) : !check ? (
            <EmptyState
              icon={RefreshIcon}
              title="Chưa kiểm tra"
              description="Bấm Kiểm tra cập nhật để so sánh với phiên bản mới nhất trên GitHub."
            />
          ) : !check.hasUpdate ? (
            <div className="flex items-start gap-3 rounded-2xl bg-success/10 p-4 text-sm">
              <Icon icon={CheckmarkCircle02Icon} size={20} className="mt-0.5 text-success-foreground" />
              <div className="flex flex-col gap-1">
                <p className="font-semibold">
                  {check.current.sha ? "Bạn đang dùng phiên bản mới nhất" : "Bản mới nhất trên GitHub"}
                </p>
                <p className="text-muted-foreground">
                  {check.latest.version ? `v${check.latest.version} · ` : ""}
                  <span className="font-mono">{check.latest.sha.slice(0, 7)}</span> · {check.latest.message}
                  {check.latest.date ? ` · ${formatRelative(check.latest.date)}` : ""}
                </p>
                {!check.current.sha ? (
                  <p className="text-xs text-muted-foreground">
                    Bản đang chạy không có thông tin commit (môi trường phát triển) nên không so sánh được.
                  </p>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="h-6 bg-brand-gradient px-2.5 text-white">
                  {formatNumber(check.behindBy)} thay đổi mới
                </Badge>
                {check.latest.version && check.latest.version !== check.current.version ? (
                  <Badge variant="secondary" className="h-6 px-2.5">
                    v{check.current.version} → v{check.latest.version}
                  </Badge>
                ) : null}
                <Badge variant="secondary" className="h-6 px-2.5 font-mono">
                  {check.current.shortSha} → {check.latest.sha.slice(0, 7)}
                </Badge>
                <span className="text-xs text-muted-foreground">{formatNumber(check.filesChanged)} file thay đổi</span>
                {check.compareUrl ? (
                  <a
                    href={check.compareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-primary"
                  >
                    Xem trên GitHub <Icon icon={ArrowUpRight01Icon} />
                  </a>
                ) : null}
              </div>
              <ol className="flex max-h-96 flex-col divide-y overflow-y-auto rounded-xl border">
                {check.commits.map((c) => (
                  <li key={c.sha} className="flex flex-col gap-0.5 px-4 py-2.5 text-sm">
                    <span className="font-medium">{c.message}</span>
                    <span className="text-xs text-muted-foreground">
                      <span className="font-mono">{c.sha.slice(0, 7)}</span>
                      {c.author ? ` · ${c.author}` : ""}
                      {c.date ? ` · ${formatDateTime(c.date)}` : ""}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="text-xs text-muted-foreground">
                Khi cập nhật: sao lưu cơ sở dữ liệu → build bản mới (bản cũ vẫn chạy) → cập nhật cấu trúc dữ liệu →
                chuyển sang bản mới (gián đoạn khoảng 10-30 giây) → tự quay về bản cũ nếu bản mới không khởi động được.
              </p>
            </div>
          )}
        </Panel>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Lịch sử cập nhật" bodyClassName="p-0 md:p-0">
            {status && "history" in status && status.history.length ? (
              <ul className="divide-y">
                {status.history.map((h, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 px-5 py-3 text-sm md:px-6">
                    <span className="flex min-w-0 flex-col">
                      <span className="flex items-center gap-2 font-medium">
                        <Icon
                          icon={h.status === "success" ? CheckmarkCircle02Icon : Alert02Icon}
                          className={h.status === "success" ? "text-success-foreground" : "text-destructive"}
                        />
                        {h.status === "success" ? "Thành công" : "Không thành công"}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">{h.requestedBy ?? "Chạy tay"}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      <Icon icon={Clock01Icon} /> {h.startedAt ? formatDateTime(h.startedAt) : "-"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={CloudServerIcon} title="Chưa có lần cập nhật nào" className="py-10" />
            )}
          </Panel>
          {!updaterReady ? (
            <Panel title="Chưa có bộ cập nhật">
              <p className="text-sm text-muted-foreground">
                Bộ cập nhật được cài tự động khi triển khai bằng <code>deploy/install.sh</code>. Có thể cập nhật thủ
                công bằng SSH: <code>sudo bash /opt/ai-cv/deploy/update.sh</code>.
              </p>
            </Panel>
          ) : null}
        </div>
      </div>

      {status && "log" in status && status.log ? (
        <Panel
          title="Nhật ký lần cập nhật gần nhất"
          description={
            status.startedAt
              ? `Bắt đầu ${formatDateTime(status.startedAt)}${status.finishedAt ? ` · kết thúc ${formatDateTime(status.finishedAt)}` : ""}`
              : undefined
          }
        >
          <pre
            ref={logRef}
            className="max-h-[28rem] overflow-auto rounded-xl border bg-muted/40 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap"
            aria-live="polite"
          >
            {status.log}
          </pre>
        </Panel>
      ) : null}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Cập nhật hệ thống?"
        description={`Cập nhật lên ${check?.latest.sha.slice(0, 7) ?? ""} (${formatNumber(check?.behindBy ?? 0)} thay đổi). Hệ thống tự sao lưu dữ liệu trước khi cập nhật và quay lại bản cũ nếu có lỗi. Web gián đoạn khoảng 10-30 giây.`}
        confirmLabel="Cập nhật ngay"
        destructive={false}
        reauth
        onConfirm={async (code) => {
          const r = await startUpdateAction({ code: code ?? "" });
          if (!r.ok) {
            toast.error(r.error);
            return false;
          }
          toast.success("Đã bắt đầu cập nhật.");
          await loadStatus();
          setStatus((s) => (s && "available" in s ? { ...s, running: true, status: "running" as const } : s));
        }}
      />
    </>
  );
}
