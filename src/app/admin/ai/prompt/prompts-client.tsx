"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Add01Icon, PlayIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { activatePrompt, createPromptVersion, runJdAnalysisTest } from "@/server/ai-config/actions";
import { PageHeader, Panel } from "@/components/page";
import { ConfirmDialog, MoreMenu, ReauthField, ResponsiveDialog, toastResult } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { estimateTokens } from "@/lib/tokens";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/icon";
import { formatDateTime, formatDuration, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Field, ToneBadge } from "@/app/admin/chien-dich/_components/bits";

type Version = {
  id: string;
  version: number;
  system: string;
  content: string;
  isActive: boolean;
  note: string | null;
  createdAt: string;
};

/** So sánh theo dòng (LCS) - đủ cho prompt vài trăm dòng. */
function diffLines(a: string, b: string): Array<{ t: "same" | "add" | "del"; s: string }> {
  const x = a.split("\n");
  const y = b.split("\n");
  const n = x.length;
  const m = y.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: Array<{ t: "same" | "add" | "del"; s: string }> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      out.push({ t: "same", s: x[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: "del", s: x[i++] });
    else out.push({ t: "add", s: y[j++] });
  }
  while (i < n) out.push({ t: "del", s: x[i++] });
  while (j < m) out.push({ t: "add", s: y[j++] });
  return out;
}

function Diff({ a, b }: { a: string; b: string }) {
  const lines = diffLines(a, b);
  const changed = lines.some((l) => l.t !== "same");
  if (!changed) return <p className="text-sm text-muted-foreground">Không có khác biệt.</p>;
  return (
    <div className="max-h-96 overflow-auto rounded-xl border bg-muted/40 p-3 font-mono text-xs leading-relaxed">
      {lines.map((l, k) => (
        <div
          key={k}
          className={cn(
            "whitespace-pre-wrap",
            l.t === "add" && "bg-success/15 text-success-foreground",
            l.t === "del" && "bg-destructive/10 text-destructive line-through decoration-destructive/40",
          )}
        >
          <span aria-hidden>{l.t === "add" ? "+ " : l.t === "del" ? "- " : "  "}</span>
          {l.t === "add" ? (
            <span className="sr-only">Thêm: </span>
          ) : l.t === "del" ? (
            <span className="sr-only">Bỏ: </span>
          ) : null}
          {l.s}
        </div>
      ))}
    </div>
  );
}

function NewVersionDialog({
  open,
  onOpenChange,
  promptKey,
  base,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  promptKey: string;
  base: { system: string; content: string };
}) {
  const router = useRouter();
  const [system, setSystem] = React.useState(base.system);
  const [content, setContent] = React.useState(base.content);
  const [note, setNote] = React.useState("");
  const [activate, setActivate] = React.useState(false);
  const [code, setCode] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, setPending] = React.useState(false);
  React.useEffect(() => {
    if (open) {
      setSystem(base.system);
      setContent(base.content);
      setNote("");
      setActivate(false);
      setCode("");
      setErrors({});
    }
  }, [open, base]);
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Tạo phiên bản prompt mới"
      description="Phiên bản cũ được giữ lại để so sánh và quay lại khi cần."
      className="sm:max-w-4xl"
      footer={
        <>
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button
            variant="brand"
            size="lg"
            disabled={pending || (activate && code.length !== 6)}
            onClick={async () => {
              setPending(true);
              const r = await createPromptVersion({
                key: promptKey as "jd_analysis" | "cv_blueprint" | "knowledge_extract" | "job_draft" | "job_brief",
                system,
                content,
                note,
                activate,
                code: activate ? code : undefined,
              });
              setPending(false);
              setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
              if (toastResult(r)) {
                onOpenChange(false);
                router.refresh();
              }
            }}
          >
            {pending ? "Đang lưu..." : "Lưu phiên bản"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <Field label="Ghi chú thay đổi" htmlFor="pv-note">
          <Input
            id="pv-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="VD: Thêm hướng dẫn chọn từ khoá ATS tiếng Anh"
          />
        </Field>
        <Field label="System prompt" htmlFor="pv-system" error={errors.system}>
          <Textarea
            id="pv-system"
            value={system}
            onChange={(e) => setSystem(e.target.value)}
            className="min-h-40 resize-y font-mono text-xs"
            spellCheck={false}
          />
        </Field>
        <Field
          label="Nội dung prompt"
          htmlFor="pv-content"
          error={errors.content}
          hint={
            promptKey === "jd_analysis"
              ? "Bắt buộc có {{jd}}. Có thể dùng {{fields}}, {{templates}}."
              : promptKey === "job_brief"
                ? "Bắt buộc có {{job}} (nội dung tin đã đăng, không có tên công ty và thông tin liên hệ)."
                : promptKey === "job_draft"
                  ? "Bắt buộc có {{job}} (tên vị trí, ngành, cấp bậc, nơi làm việc và ý chính của người đăng)."
                  : promptKey === "knowledge_extract"
                    ? "Bắt buộc có {{source}}. Có thể dùng {{taxonomy}} (ngành, vị trí, công ty có sẵn - chỉ tên/slug), {{hint}} (gợi ý của biên tập viên)."
                    : "Bắt buộc có {{analysis}}, {{template}}, {{variables}}."
          }
        >
          <Textarea
            id="pv-content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="min-h-80 resize-y font-mono text-xs"
            spellCheck={false}
          />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          <span>
            Mẹo: viết prompt bằng <strong className="text-foreground">tiếng Anh</strong> (ít token hơn), yêu cầu kết quả
            bằng tiếng Việt; JSON không thụt lề; giới hạn độ dài danh sách.
          </span>
          <span className="font-mono font-semibold text-foreground tabular" aria-live="polite">
            ≈ {formatNumber(estimateTokens(`${system}\n${content}`))} token (
            {promptKey === "knowledge_extract"
              ? "chưa gồm nguồn"
              : promptKey === "job_draft" || promptKey === "job_brief"
                ? "chưa gồm tin"
                : "chưa gồm JD"}
            )
          </span>
        </div>
        <label htmlFor="pv-activate" className="flex items-center gap-3 text-sm">
          <Checkbox id="pv-activate" checked={activate} onCheckedChange={(v) => setActivate(v === true)} />
          Kích hoạt ngay sau khi lưu
        </label>
        {activate ? <ReauthField value={code} onChange={setCode} /> : null}
      </div>
    </ResponsiveDialog>
  );
}

function JdTester() {
  const [jd, setJd] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [result, setResult] = React.useState<{
    provider: string;
    latencyMs: number;
    redactions: number;
    promptVersion: number;
    result: unknown;
  } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  return (
    <Panel
      title="Chạy thử với JD mẫu"
      description="Thông tin liên hệ trong JD được che trước khi gửi. Lượt chạy thử được ghi vào Nhật ký AI."
    >
      <div className="flex flex-col gap-3">
        <Textarea
          aria-label="JD mẫu"
          value={jd}
          onChange={(e) => setJd(e.target.value)}
          placeholder="Dán nội dung một JD thật để thử prompt đang chạy..."
          className="min-h-40 resize-y"
        />
        <Button
          variant="outline"
          size="lg"
          className="self-start"
          disabled={pending || jd.trim().length < 50}
          onClick={async () => {
            setPending(true);
            setError(null);
            const r = await runJdAnalysisTest({ jd });
            setPending(false);
            if (r.ok) setResult(r.data);
            else {
              setResult(null);
              setError(r.error);
            }
          }}
        >
          <Icon icon={PlayIcon} /> {pending ? "Đang phân tích..." : "Chạy thử"}
        </Button>
        {error ? (
          <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {result ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-1.5">
              <ToneBadge tone="success">{result.provider}</ToneBadge>
              <ToneBadge>{formatDuration(result.latencyMs)}</ToneBadge>
              <ToneBadge>Prompt v{result.promptVersion || "mặc định"}</ToneBadge>
              <ToneBadge tone="info">Đã che {result.redactions} thông tin liên hệ</ToneBadge>
            </div>
            <pre className="max-h-[480px] overflow-auto rounded-xl border bg-muted/40 p-3 font-mono text-xs leading-relaxed">
              {JSON.stringify(result.result, null, 2)}
            </pre>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

export function PromptsClient({
  promptKey,
  keys,
  versions,
  fallback,
}: {
  promptKey: string;
  keys: Array<{ key: string; label: string; note: string }>;
  versions: Version[];
  fallback: { system: string; content: string };
}) {
  const router = useRouter();
  const active = versions.find((v) => v.isActive) ?? null;
  const [selectedId, setSelectedId] = React.useState<string | null>(active?.id ?? versions[0]?.id ?? null);
  const [newOpen, setNewOpen] = React.useState(false);
  const [activating, setActivating] = React.useState<Version | null>(null);
  React.useEffect(() => setSelectedId(active?.id ?? versions[0]?.id ?? null), [promptKey, active?.id, versions]);
  const selected = versions.find((v) => v.id === selectedId) ?? null;
  const base = active ?? fallback;

  return (
    <>
      <PageHeader
        title="Prompt AI"
        description="Quản lý phiên bản prompt cho từng tác vụ. Prompt chỉ chứa JD hoặc nguồn tri thức và tên biến - không có dữ liệu ứng viên."
        more={
          <MoreMenu
            items={[
              { label: "Nhà cung cấp AI", href: "/admin/ai" },
              { label: "Nhật ký AI", href: "/admin/ai/nhat-ky" },
            ]}
          />
        }
        action={
          <Button variant="brand" size="lg" onClick={() => setNewOpen(true)}>
            <Icon icon={Add01Icon} /> Tạo phiên bản mới
          </Button>
        }
      />
      <nav aria-label="Tác vụ AI" className="flex w-fit flex-wrap gap-1 rounded-4xl bg-muted p-1">
        {keys.map((k) => (
          <Link
            prefetch={false}
            key={k.key}
            href={`/admin/ai/prompt?key=${k.key}`}
            aria-current={k.key === promptKey ? "page" : undefined}
            className={cn(
              "rounded-4xl px-4 py-2 text-sm font-semibold",
              k.key === promptKey ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {k.label}
          </Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-start gap-5">
        <Panel
          title="Phiên bản"
          description={`Mặc định: ${keys.find((k) => k.key === promptKey)?.note ?? ""}`}
          className="min-w-0 flex-[1_1_280px]"
          bodyClassName="flex flex-col gap-2 p-3"
        >
          {versions.length === 0 ? (
            <div className="flex flex-col items-start gap-3 p-2">
              <p className="text-sm text-muted-foreground">
                Chưa có phiên bản nào - hệ thống đang dùng prompt mặc định. Tạo phiên bản mới để tuỳ chỉnh.
              </p>
              <Button variant="outline" size="sm" onClick={() => setNewOpen(true)}>
                <Icon icon={Add01Icon} /> Tạo phiên bản mới
              </Button>
            </div>
          ) : (
            versions.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={v.id === selectedId}
                onClick={() => setSelectedId(v.id)}
                className={cn(
                  "flex flex-col gap-1 rounded-2xl border px-4 py-3 text-left",
                  v.id === selectedId ? "border-primary/40 bg-primary/5" : "hover:bg-muted/50",
                )}
              >
                <span className="flex items-center gap-2">
                  <strong className="font-mono">v{v.version}</strong>
                  {v.isActive ? (
                    <ToneBadge tone="success">
                      <Icon icon={Tick02Icon} size={12} /> Đang chạy
                    </ToneBadge>
                  ) : null}
                </span>
                {v.note ? <span className="line-clamp-2 text-xs text-muted-foreground">{v.note}</span> : null}
                <span className="font-mono text-[11px] text-muted-foreground">{formatDateTime(v.createdAt)}</span>
              </button>
            ))
          )}
        </Panel>
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
          {selected ? (
            <Panel
              title={`Phiên bản v${selected.version} · ≈ ${formatNumber(estimateTokens(`${selected.system}\n${selected.content}`))} token`}
              description={
                selected.isActive
                  ? promptKey === "job_brief"
                    ? "Đang được dùng cho mọi lượt viết nháp ghi chú tuyển hộ mới."
                    : promptKey === "job_draft"
                      ? "Đang được dùng cho mọi lượt viết nháp tin mới."
                      : promptKey === "knowledge_extract"
                        ? "Đang được dùng cho mọi lượt nhập liệu tri thức mới."
                        : "Đang được dùng cho mọi lượt tạo CV mới."
                  : "Không hoạt động."
              }
              actions={
                !selected.isActive ? (
                  <Button variant="outline" size="sm" onClick={() => setActivating(selected)}>
                    Kích hoạt phiên bản này
                  </Button>
                ) : null
              }
            >
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-muted-foreground">System prompt</span>
                  <pre className="max-h-60 overflow-auto rounded-xl border bg-muted/40 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
                    {selected.system}
                  </pre>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-muted-foreground">Nội dung</span>
                  <pre className="max-h-96 overflow-auto rounded-xl border bg-muted/40 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
                    {selected.content}
                  </pre>
                </div>
                {active && active.id !== selected.id ? (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-muted-foreground">
                      So sánh với phiên bản đang chạy (v{active.version} → v{selected.version})
                    </span>
                    <Diff
                      a={`${active.system}\n---\n${active.content}`}
                      b={`${selected.system}\n---\n${selected.content}`}
                    />
                  </div>
                ) : null}
              </div>
            </Panel>
          ) : null}
          {promptKey === "jd_analysis" ? <JdTester /> : null}
        </div>
      </div>
      <NewVersionDialog open={newOpen} onOpenChange={setNewOpen} promptKey={promptKey} base={base} />
      <ConfirmDialog
        open={Boolean(activating)}
        onOpenChange={(o) => !o && setActivating(null)}
        destructive={false}
        reauth
        title={`Kích hoạt prompt v${activating?.version ?? ""}?`}
        description={`${
          promptKey === "job_brief"
            ? "Mọi lượt viết nháp ghi chú tuyển hộ mới sẽ dùng phiên bản này."
            : promptKey === "job_draft"
              ? "Mọi lượt viết nháp tin mới sẽ dùng phiên bản này."
              : promptKey === "knowledge_extract"
                ? "Mọi lượt nhập liệu tri thức mới sẽ dùng phiên bản này."
                : "Mọi lượt tạo CV mới sẽ dùng phiên bản này."
        } Bạn có thể quay lại phiên bản cũ bất cứ lúc nào.`}
        confirmLabel="Kích hoạt"
        onConfirm={async (code) => {
          if (!activating) return;
          const r = await activatePrompt({ id: activating.id, code: code ?? "" });
          if (toastResult(r)) router.refresh();
          else return false;
        }}
      />
    </>
  );
}
