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
  ArrowTurnBackwardIcon,
  Clock01Icon,
  CloudServerIcon,
  InformationCircleIcon,
  Loading03Icon,
  Tag01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, KpiCard, PageHeader, Panel } from "@/components/page";
import { ConfirmDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { formatDateTime, formatDuration, formatNumber, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { checkUpdateAction, previewTagAction, startUpdateAction, updateStatusAction } from "@/server/system/actions";

type Current = { version: string; tag: string | null; sha: string | null; shortSha: string; buildTime: string | null };
type VersionLabel = { title: string; hint: string; tagged: boolean };
type Check = Extract<Awaited<ReturnType<typeof checkUpdateAction>>, { ok: true }>["data"];
type Preview = Extract<Awaited<ReturnType<typeof previewTagAction>>, { ok: true }>["data"];
type Status = Extract<Awaited<ReturnType<typeof updateStatusAction>>, { ok: true }>["data"];
type Commit = NonNullable<Check["changelog"]>["commits"][number];
type Relation = Check["tags"][number]["relation"];
type Target = { tag: string; relation: Relation; count: number | null };

const MODE_LABEL: Record<string, string> = {
  "cloudflare-tunnel": "Cloudflare Tunnel",
  "cloudflare-origin": "Cloudflare proxy + Origin Certificate",
  direct: "Trỏ thẳng IP · Let's Encrypt",
};
const RELATION_LABEL: Record<Relation, string> = {
  newer: "mới hơn",
  current: "đang chạy",
  older: "cũ hơn",
  unknown: "",
};
const POLL_MS = 2000;

export function UpdateClient({
  current,
  currentLabel,
  github,
  updaterReady,
  has2fa,
  deployMode,
  domain,
}: {
  current: Current;
  currentLabel: VersionLabel;
  github: { repo: string; branch: string; username: string; tokenHint: string } | null;
  updaterReady: boolean;
  has2fa: boolean;
  deployMode: string | null;
  domain: string | null;
}) {
  const [check, setCheck] = React.useState<Check | null>(null);
  const [checking, setChecking] = React.useState(false);
  const [target, setTarget] = React.useState<Target | null>(null);
  const [picked, setPicked] = React.useState<string>("");
  const [preview, setPreview] = React.useState<Preview | null>(null);
  const [previewing, setPreviewing] = React.useState(false);
  const [checkError, setCheckError] = React.useState<string | null>(null);
  const [previewError, setPreviewError] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<Status | null>(null);
  const [lostConnection, setLostConnection] = React.useState(false);
  // Chỉ báo kết quả (toast, tải lại trang) cho lần cập nhật mà trang này đã thấy đang chạy hoặc vừa bắt đầu -
  // mất kết nối tạm thời lúc trang đứng yên không được hiểu thành "cập nhật xong"
  const [watching, setWatching] = React.useState(false);
  const watchingRef = React.useRef(false);
  const logRef = React.useRef<HTMLPreElement>(null);
  const stickToBottom = React.useRef(true);

  const live = status && status.available ? status : null;
  const running = Boolean(live && (live.running || live.status === "running"));
  const supportsRef = live ? live.supportsRef : true;
  const updaterDown = updaterReady && status !== null && !status.available;

  const watch = React.useCallback((on: boolean) => {
    watchingRef.current = on;
    setWatching(on);
  }, []);

  const loadStatus = React.useCallback(async () => {
    try {
      const r = await updateStatusAction();
      setLostConnection(false);
      if (!r.ok) return null;
      setStatus(r.data);
      if (r.data.available && (r.data.running || r.data.status === "running")) watch(true);
      return r.data;
    } catch {
      // Web đang khởi động lại trong lúc cập nhật
      setLostConnection(true);
      return null;
    }
  }, [watch]);

  React.useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  // Theo dõi khi đang cập nhật (kể cả lúc web khởi động lại)
  React.useEffect(() => {
    if (!running && !(lostConnection && watching)) return;
    const t = setInterval(async () => {
      const s = await loadStatus();
      if (s && s.available && !s.running && s.status !== "running") {
        clearInterval(t);
        if (!watchingRef.current) return;
        watch(false);
        if (s.status === "success") {
          toast.success("Cập nhật thành công. Đang tải lại trang...");
          setTimeout(() => window.location.reload(), 1500);
        } else if (s.status === "failed") {
          toast.error("Cập nhật không thành công. Hệ thống đã giữ phiên bản cũ - xem nhật ký bên dưới.");
        }
      }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [running, lostConnection, watching, loadStatus, watch]);

  // Tự cuộn xuống cuối nhật ký chỉ khi người dùng đang ở gần cuối (không giật khi đang đọc phần trên)
  React.useEffect(() => {
    const el = logRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [status]);

  async function runCheck() {
    setChecking(true);
    setCheckError(null);
    try {
      const r = await checkUpdateAction();
      if (r.ok) {
        setCheck(r.data);
        setPicked("");
        setPreview(null);
        setPreviewError(null);
        if (r.data.latest && !r.data.hasUpdate && !r.data.note) toast.success("Bạn đang dùng phiên bản mới nhất.");
      } else setCheckError(r.error);
    } catch {
      setCheckError("Không kết nối được máy chủ. Bạn thử lại nhé.");
    } finally {
      setChecking(false);
    }
  }

  async function pickTag(tag: string) {
    setPicked(tag);
    setPreview(null);
    setPreviewError(null);
    setPreviewing(true);
    try {
      const r = await previewTagAction({ tag });
      if (r.ok) setPreview(r.data);
      else setPreviewError(r.error);
    } catch {
      setPreviewError("Không kết nối được máy chủ. Bạn thử lại nhé.");
    } finally {
      setPreviewing(false);
    }
  }

  const step = live?.step ?? null;
  const canStart = Boolean(live) && updaterReady && has2fa && !running;
  const checkButton = (variant: "brand" | "outline") => (
    <Button variant={variant} size="lg" onClick={runCheck} disabled={checking || !github || running}>
      <Icon icon={checking ? Loading03Icon : RefreshIcon} className={checking ? "animate-spin" : undefined} />
      {checking ? "Đang kiểm tra..." : check ? "Kiểm tra lại" : "Kiểm tra cập nhật"}
    </Button>
  );
  const runningLabel = check?.current.resolvedTag ?? currentLabel.title;
  const latest = check?.latest ?? null;

  return (
    <>
      <PageHeader
        title="Cập nhật hệ thống"
        description="Cập nhật theo phiên bản phát hành (git tag) trên GitHub. Dữ liệu được sao lưu trước mỗi lần cập nhật."
        action={
          check?.hasUpdate && latest ? (
            <div className="flex flex-wrap items-center gap-2">
              {checkButton("outline")}
              <Button
                variant="brand"
                size="lg"
                onClick={() => setTarget({ tag: latest.tag, relation: "newer", count: check.changelog?.count ?? null })}
                disabled={!canStart}
              >
                <Icon icon={Download01Icon} /> Cập nhật lên {latest.tag}
              </Button>
            </div>
          ) : (
            checkButton("brand")
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <KpiCard
          label="Phiên bản đang chạy"
          value={runningLabel}
          hint={check?.current.resolvedTag && !current.tag ? `Commit ${current.shortSha}` : currentLabel.hint}
        />
        <KpiCard
          label="Bản build"
          value={current.buildTime ? formatRelative(current.buildTime) : "-"}
          hint={current.buildTime ? formatDateTime(current.buildTime) : "Môi trường phát triển"}
        />
        <KpiCard
          label="Phiên bản mới nhất"
          value={check ? (latest?.tag ?? "Chưa có tag") : github ? "-" : "Chưa cấu hình"}
          hint={
            !github
              ? "Thiếu GITHUB_* trong .env"
              : !check
                ? `Theo tag · ${github.repo}`
                : check.hasUpdate
                  ? "Có phiên bản mới"
                  : latest
                    ? "Bạn đang dùng bản mới nhất"
                    : "Tạo tag phát hành để cập nhật"
          }
          tone={!github ? "warning" : check?.hasUpdate ? "warning" : check && latest ? "success" : "default"}
        />
        <KpiCard
          label="Bộ cập nhật"
          value={
            !updaterReady
              ? "Chưa cài"
              : updaterDown
                ? "Không kết nối"
                : !live
                  ? "Đang kiểm tra"
                  : supportsRef
                    ? "Sẵn sàng"
                    : "Bản cũ"
          }
          hint={
            updaterDown
              ? "Container updater không phản hồi - kiểm tra: docker compose ps updater"
              : live && !supportsRef
                ? "Lần cập nhật tới chạy theo nhánh, sau đó tự nâng cấp"
                : deployMode
                  ? `${MODE_LABEL[deployMode] ?? deployMode}${domain ? ` · ${domain}` : ""}`
                  : "Cài bằng deploy/install.sh"
          }
          tone={updaterDown ? "danger" : !updaterReady || (live && !supportsRef) ? "warning" : "success"}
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

      {running || (lostConnection && watching) ? (
        <Panel
          title={live?.ref ? `Đang cập nhật lên ${live.ref}` : "Đang cập nhật"}
          description={
            lostConnection
              ? "Web đang khởi động lại với phiên bản mới - trang sẽ tự kết nối lại."
              : "Bạn có thể ở lại trang này để theo dõi nhật ký trực tiếp."
          }
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2 font-medium" role="status">
                <Icon icon={Loading03Icon} className="shrink-0 animate-spin text-primary" />
                <span className="truncate">
                  {step ? `Bước ${step.n}/${step.total}: ${step.label}` : "Đang bắt đầu..."}
                </span>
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
        <div className="flex min-w-0 flex-col gap-6">
          <Panel
            title="Phiên bản mới"
            description={
              github
                ? `Từ ${github.repo} · theo tag phát hành · tài khoản ${github.username} (${github.tokenHint})`
                : undefined
            }
          >
            {!github ? (
              <EmptyState
                icon={Alert02Icon}
                title="Chưa cấu hình GitHub"
                description="Thêm GITHUB_USERNAME, GITHUB_TOKEN (token classic, quyền repo), GITHUB_REPO vào .env trên máy chủ rồi khởi động lại."
              />
            ) : checking ? (
              <div className="flex flex-col gap-3">
                <Skeleton className="h-5 w-1/2" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
              </div>
            ) : checkError ? (
              <ErrorState
                title="Không kiểm tra được cập nhật"
                description={checkError}
                action={
                  <Button variant="outline" size="lg" onClick={runCheck}>
                    <Icon icon={RefreshIcon} /> Thử lại
                  </Button>
                }
              />
            ) : !check ? (
              <EmptyState
                icon={RefreshIcon}
                title="Chưa kiểm tra"
                description="So sánh bản đang chạy với phiên bản phát hành mới nhất trên GitHub."
                action={
                  <Button variant="outline" size="lg" onClick={runCheck}>
                    <Icon icon={RefreshIcon} /> Kiểm tra cập nhật
                  </Button>
                }
              />
            ) : !latest ? (
              <EmptyState icon={Tag01Icon} title="Chưa có phiên bản phát hành" description={check.note ?? undefined} />
            ) : (
              <div className="flex flex-col gap-4">
                {check.hasUpdate ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="h-6 bg-brand-gradient px-2.5 text-white">
                      {runningLabel} → {latest.tag}
                    </Badge>
                    {check.changelog ? (
                      <Badge variant="secondary" className="h-6 px-2.5">
                        {formatNumber(check.changelog.count)} thay đổi · {formatNumber(check.changelog.filesChanged)}{" "}
                        file
                      </Badge>
                    ) : null}
                    {latest.date ? (
                      <span className="text-xs text-muted-foreground">Phát hành {formatRelative(latest.date)}</span>
                    ) : null}
                    {check.changelog?.url ? <GithubLink href={check.changelog.url} /> : null}
                  </div>
                ) : (
                  <div className="flex items-start gap-3 rounded-2xl bg-success/10 p-4 text-sm">
                    <Icon icon={CheckmarkCircle02Icon} size={20} className="mt-0.5 shrink-0 text-success-foreground" />
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="font-semibold">
                        {check.current.resolvedTag === latest.tag
                          ? "Bạn đang dùng phiên bản mới nhất"
                          : `Phiên bản mới nhất: ${latest.tag}`}
                      </p>
                      <p className="text-muted-foreground">
                        <span className="font-mono">{latest.sha.slice(0, 7)}</span>
                        {latest.message ? ` · ${latest.message}` : ""}
                        {latest.date ? ` · ${formatRelative(latest.date)}` : ""}
                      </p>
                    </div>
                  </div>
                )}
                {check.note ? <Note>{check.note}</Note> : null}
                {latest.release?.notes ? <ReleaseNotes release={latest.release} /> : null}
                {check.hasUpdate && check.changelog?.commits.length ? (
                  <CommitList commits={check.changelog.commits} total={check.changelog.count} />
                ) : null}
                {check.hasUpdate ? <StepsHint /> : null}
              </div>
            )}
          </Panel>

          {check && check.tags.length ? (
            <Panel
              title="Chọn phiên bản khác"
              description="Chọn tag cũ hơn để quay lại phiên bản trước, hoặc một tag cụ thể để cập nhật."
            >
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Select value={picked} onValueChange={pickTag} disabled={running}>
                    <SelectTrigger className="h-10 w-full sm:w-72" aria-label="Chọn phiên bản">
                      <SelectValue placeholder="Chọn tag phiên bản" />
                    </SelectTrigger>
                    <SelectContent>
                      {check.tags.map((t, i) => (
                        <SelectItem key={t.name} value={t.name}>
                          <span className="font-mono">{t.name}</span>
                          <span className="text-muted-foreground">
                            {[i === 0 ? "mới nhất" : "", RELATION_LABEL[t.relation]].filter(Boolean).join(" · ")}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {preview && preview.target.tag === picked && preview.relation !== "current" ? (
                    <Button
                      variant="outline"
                      size="lg"
                      disabled={!canStart || (preview.relation === "older" && !supportsRef)}
                      onClick={() =>
                        setTarget({
                          tag: preview.target.tag,
                          relation: preview.relation,
                          count: preview.changelog?.count ?? null,
                        })
                      }
                    >
                      <Icon icon={preview.relation === "older" ? ArrowTurnBackwardIcon : Download01Icon} />
                      {preview.relation === "older" ? `Quay lại ${picked}` : `Cài ${picked}`}
                    </Button>
                  ) : null}
                </div>
                {previewing ? (
                  <div className="flex flex-col gap-2">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                ) : previewError ? (
                  <ErrorState
                    title="Không xem trước được phiên bản"
                    description={previewError}
                    action={
                      <Button variant="outline" size="lg" onClick={() => pickTag(picked)}>
                        <Icon icon={RefreshIcon} /> Thử lại
                      </Button>
                    }
                  />
                ) : preview && preview.target.tag === picked ? (
                  <TagPreview preview={preview} supportsRef={supportsRef} />
                ) : null}
              </div>
            </Panel>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Lịch sử cập nhật" bodyClassName="p-0 md:p-0">
            {live && live.history.length ? (
              <ul className="divide-y">
                {live.history.map((h, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 px-5 py-3 text-sm md:px-6">
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="flex items-center gap-2 font-medium">
                        <Icon
                          icon={h.status === "success" ? CheckmarkCircle02Icon : Alert02Icon}
                          className={cn(
                            "shrink-0",
                            h.status === "success" ? "text-success-foreground" : "text-destructive",
                          )}
                        />
                        <span className="font-mono">{h.ref ?? "Theo nhánh"}</span>
                        <span className="font-normal text-muted-foreground">
                          {h.status === "success" ? "Thành công" : "Không thành công"}
                        </span>
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {h.requestedBy ?? "Chạy tay"}
                        {h.startedAt && h.finishedAt
                          ? ` · ${formatDuration(new Date(h.finishedAt).getTime() - new Date(h.startedAt).getTime())}`
                          : ""}
                      </span>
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
          {live && !supportsRef ? (
            <Panel title="Bộ cập nhật đời cũ">
              <p className="text-sm text-muted-foreground">
                Bộ cập nhật đang chạy chưa hỗ trợ chọn tag. Lần cập nhật tới sẽ lấy bản mới nhất của nhánh{" "}
                <span className="font-mono">{github?.branch ?? "main"}</span> và tự nâng cấp bộ cập nhật. Từ lần sau bạn
                chọn được tag và quay lại bản cũ.
              </p>
            </Panel>
          ) : null}
          {!updaterReady ? (
            <Panel title="Chưa có bộ cập nhật">
              <p className="text-sm text-muted-foreground">
                Bộ cập nhật được cài tự động khi triển khai bằng <code>deploy/install.sh</code>. Có thể cập nhật thủ
                công bằng SSH: <code>sudo bash /opt/ai-cv/deploy/update.sh</code> (tag mới nhất) hoặc{" "}
                <code>sudo bash /opt/ai-cv/deploy/update.sh v1.2.3</code>.
              </p>
            </Panel>
          ) : null}
        </div>
      </div>

      {live && live.log ? (
        <Panel
          title="Nhật ký lần cập nhật gần nhất"
          description={
            live.startedAt
              ? `${live.ref ? `${live.ref} · ` : ""}Bắt đầu ${formatDateTime(live.startedAt)}${live.finishedAt ? ` · kết thúc ${formatDateTime(live.finishedAt)}` : ""}`
              : undefined
          }
          actions={
            running ? null : live.status === "success" ? (
              <Badge variant="secondary" className="h-6 px-2.5 text-success-foreground">
                Thành công
              </Badge>
            ) : live.status === "failed" ? (
              <Badge variant="secondary" className="h-6 px-2.5 text-destructive">
                Không thành công
              </Badge>
            ) : null
          }
        >
          <pre
            ref={logRef}
            role="log"
            aria-label="Nhật ký cập nhật"
            tabIndex={0}
            onScroll={(e) => {
              const el = e.currentTarget;
              stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
            }}
            className="max-h-[28rem] overflow-auto rounded-xl border bg-muted/40 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {live.log}
          </pre>
        </Panel>
      ) : null}

      <ConfirmDialog
        open={Boolean(target)}
        onOpenChange={(o) => !o && setTarget(null)}
        title={target?.relation === "older" ? `Quay lại ${target.tag}?` : `Cập nhật lên ${target?.tag ?? ""}?`}
        description={
          target
            ? `${runningLabel} → ${target.tag}${target.count != null ? ` (${formatNumber(target.count)} thay đổi)` : ""}. Hệ thống sao lưu cơ sở dữ liệu trước, tự quay lại bản đang chạy nếu có lỗi. Web gián đoạn khoảng 10-30 giây.`
            : undefined
        }
        confirmLabel={target?.relation === "older" ? "Quay lại" : "Cập nhật ngay"}
        destructive={false}
        reauth
        onConfirm={async (code) => {
          if (!target) return false;
          const r = await startUpdateAction({ code: code ?? "", ref: target.tag });
          if (!r.ok) {
            toast.error(r.error);
            return false;
          }
          if (r.data.refHonored) toast.success(`Đã bắt đầu cập nhật lên ${r.data.ref}.`);
          else
            toast.warning(
              `Bộ cập nhật đời cũ: lần này cập nhật theo nhánh ${github?.branch ?? "main"}. Từ lần sau sẽ theo tag.`,
            );
          watch(true);
          stickToBottom.current = true;
          await loadStatus();
          setStatus((s) => (s && s.available ? { ...s, running: true, status: "running" as const } : s));
        }}
      >
        {target?.relation === "older" ? (
          <Note tone="warning">
            Quay lại bản cũ <b>không hoàn tác cấu trúc cơ sở dữ liệu</b> (migration) mà bản mới hơn đã áp dụng. Bản cũ
            có thể lỗi nếu cấu trúc mới không tương thích. Bản sao lưu DB được tạo trước khi chuyển - cần thì khôi phục
            theo hướng dẫn trong README.
          </Note>
        ) : null}
        {!supportsRef ? (
          <Note tone="warning">
            Bộ cập nhật đang chạy là bản cũ, chưa hiểu tag: lần này hệ thống cập nhật lên bản mới nhất của nhánh{" "}
            <span className="font-mono">{github?.branch ?? "main"}</span>, sau đó tự nâng cấp bộ cập nhật.
          </Note>
        ) : null}
      </ConfirmDialog>
    </>
  );
}

function GithubLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-primary"
    >
      Xem trên GitHub <Icon icon={ArrowUpRight01Icon} />
    </a>
  );
}

function Note({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warning" }) {
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-xl p-3 text-sm",
        tone === "warning" ? "border border-warning/40 bg-warning/10 text-warning-foreground" : "bg-muted/60",
      )}
    >
      <Icon icon={tone === "warning" ? Alert02Icon : InformationCircleIcon} className="mt-0.5 shrink-0" />
      <p className="min-w-0">{children}</p>
    </div>
  );
}

function ReleaseNotes({ release }: { release: { name: string | null; notes: string | null; url: string } }) {
  return (
    <details className="group rounded-xl border px-4 py-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        Ghi chú phát hành{release.name ? `: ${release.name}` : ""}
      </summary>
      <p className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap text-muted-foreground">{release.notes}</p>
      <a
        href={release.url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary"
      >
        Mở bản phát hành <Icon icon={ArrowUpRight01Icon} />
      </a>
    </details>
  );
}

function CommitList({ commits, total }: { commits: Commit[]; total: number }) {
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex max-h-96 flex-col divide-y overflow-y-auto rounded-xl border">
        {commits.map((c) => (
          <li key={c.sha} className="flex flex-col gap-0.5 px-4 py-2.5 text-sm">
            <span className="font-medium break-words">{c.message}</span>
            <span className="text-xs text-muted-foreground">
              <span className="font-mono">{c.sha.slice(0, 7)}</span>
              {c.author ? ` · ${c.author}` : ""}
              {c.date ? ` · ${formatDateTime(c.date)}` : ""}
            </span>
          </li>
        ))}
      </ol>
      {total > commits.length ? (
        <p className="text-xs text-muted-foreground">
          Hiện {formatNumber(commits.length)}/{formatNumber(total)} thay đổi gần nhất - xem đủ trên GitHub.
        </p>
      ) : null}
    </div>
  );
}

function StepsHint() {
  return (
    <p className="text-xs text-muted-foreground">
      Khi cập nhật: sao lưu cơ sở dữ liệu → build bản mới (bản cũ vẫn chạy) → cập nhật cấu trúc dữ liệu → chuyển sang
      bản mới (gián đoạn khoảng 10-30 giây) → tự quay về bản cũ nếu bản mới không khởi động được.
    </p>
  );
}

function TagPreview({ preview, supportsRef }: { preview: Preview; supportsRef: boolean }) {
  const { target, relation, changelog } = preview;
  if (relation === "current") return <Note>Hệ thống đang chạy đúng phiên bản {target.tag}.</Note>;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="secondary" className="h-6 px-2.5 font-mono">
          {target.tag} · {target.sha.slice(0, 7)}
        </Badge>
        {target.date ? <span className="text-xs text-muted-foreground">{formatDateTime(target.date)}</span> : null}
        {changelog?.url ? <GithubLink href={changelog.url} /> : null}
      </div>
      {relation === "older" ? (
        <Note tone="warning">
          Đây là phiên bản <b>cũ hơn</b> bản đang chạy
          {changelog ? ` - ${formatNumber(changelog.count)} thay đổi sẽ bị gỡ` : ""}. Cấu trúc cơ sở dữ liệu không được
          hoàn tác tự động; bản sao lưu DB được tạo trước khi chuyển.
          {!supportsRef ? " Cần nâng cấp bộ cập nhật (cập nhật một lần) trước khi quay lại bản cũ." : ""}
        </Note>
      ) : changelog ? (
        <p className="text-sm text-muted-foreground">
          {formatNumber(changelog.count)} thay đổi mới · {formatNumber(changelog.filesChanged)} file
        </p>
      ) : null}
      {target.release?.notes ? <ReleaseNotes release={target.release} /> : null}
      {changelog?.commits.length ? <CommitList commits={changelog.commits} total={changelog.count} /> : null}
    </div>
  );
}
