"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Add01Icon,
  AiBrain01Icon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  Delete02Icon,
  Edit02Icon,
  RefreshIcon,
  Activity01Icon,
  NoteEditIcon,
  SecurityCheckIcon,
} from "@hugeicons/core-free-icons";
import {
  deleteAiProvider,
  moveAiProvider,
  resetAiCircuit,
  saveAiProvider,
  testAiProvider,
  toggleAiProvider,
} from "@/server/ai-config/actions";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import {
  ANTHROPIC_THINKING_MIN_TOKENS,
  anthropicAcceptsTemperature,
  anthropicThinksByDefault,
  looksLikeClaudeModelId,
} from "@/lib/ai-sampling";
import { ConfirmDialog, MoreMenu, ReauthField, ResponsiveDialog, toastResult } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { formatCurrency, formatDuration, formatNumber, formatPercent, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Field, ToneBadge } from "@/app/admin/chien-dich/_components/bits";

export type ProviderRow = {
  id: string;
  name: string;
  type: "OPENAI_COMPATIBLE" | "ANTHROPIC";
  baseUrl: string;
  model: string;
  apiKeyHint: string | null;
  position: number;
  enabled: boolean;
  disabledReason: string | null;
  timeoutMs: number;
  maxRetries: number;
  temperature: number;
  maxTokens: number;
  jsonMode: boolean;
  inputPricePer1M: number;
  outputPricePer1M: number;
  dailyBudget: number;
  calls24: number;
  successRate24: number | null;
  medianLatency24: number | null;
  circuitOpenUntil: string | null;
};

type Preset = {
  label: string;
  type: "OPENAI_COMPATIBLE" | "ANTHROPIC";
  baseUrl: string;
  model: string;
  timeoutMs?: number;
  maxTokens?: number;
};

const LOGO_TONES = [
  "bg-chart-3/15 text-chart-3",
  "bg-brand-blue/15 text-brand-blue",
  "bg-success/15 text-success-foreground",
  "bg-chart-5/20 text-warning-foreground",
  "bg-primary/10 text-primary",
];

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)).toUpperCase();
}

const EMPTY = {
  name: "",
  type: "OPENAI_COMPATIBLE" as ProviderRow["type"],
  baseUrl: "",
  apiKey: "",
  model: "",
  timeoutMs: "45000",
  maxRetries: "1",
  temperature: "0.2",
  maxTokens: "4000",
  jsonMode: true,
  inputPricePer1M: "0",
  outputPricePer1M: "0",
  dailyBudget: "0",
  enabled: true,
};

function ProviderDialog({
  open,
  onOpenChange,
  initial,
  presets,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial: ProviderRow | null;
  presets: Preset[];
}) {
  const router = useRouter();
  const [f, setF] = React.useState(EMPTY);
  const [code, setCode] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, setPending] = React.useState(false);
  React.useEffect(() => {
    if (!open) return;
    setF(
      initial
        ? {
            name: initial.name,
            type: initial.type,
            baseUrl: initial.baseUrl,
            apiKey: "",
            model: initial.model,
            timeoutMs: String(initial.timeoutMs),
            maxRetries: String(initial.maxRetries),
            temperature: String(initial.temperature),
            maxTokens: String(initial.maxTokens),
            jsonMode: initial.jsonMode,
            inputPricePer1M: String(initial.inputPricePer1M),
            outputPricePer1M: String(initial.outputPricePer1M),
            dailyBudget: String(initial.dailyBudget),
            enabled: initial.enabled,
          }
        : EMPTY,
    );
    setCode("");
    setErrors({});
  }, [open, initial]);
  const up = (k: keyof typeof EMPTY, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));
  // Khớp máy chủ: đổi baseUrl/giao thức cũng cần 2FA (API key cũ sẽ được gửi tới địa chỉ mới)
  const needsCode =
    !initial ||
    Boolean(f.apiKey) ||
    f.type !== initial.type ||
    f.baseUrl.trim().replace(/\/+$/, "") !== initial.baseUrl.replace(/\/+$/, "");
  const n = (s: string) => s.replace(/[^\d.]/g, "");
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={initial ? `Sửa "${initial.name}"` : "Thêm nhà cung cấp AI"}
      description="API key được mã hoá và không hiển thị lại. Nhà cung cấp chỉ nhận JD đã che thông tin liên hệ."
      className="sm:max-w-2xl"
      footer={
        <>
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button
            variant="brand"
            size="lg"
            disabled={pending || (needsCode && code.length !== 6)}
            onClick={async () => {
              setPending(true);
              const r = await saveAiProvider({
                id: initial?.id,
                name: f.name,
                type: f.type,
                baseUrl: f.baseUrl,
                apiKey: f.apiKey || undefined,
                model: f.model,
                timeoutMs: Number(f.timeoutMs),
                maxRetries: Number(f.maxRetries),
                temperature: Number(f.temperature),
                maxTokens: Number(f.maxTokens),
                jsonMode: f.jsonMode,
                inputPricePer1M: Number(f.inputPricePer1M),
                outputPricePer1M: Number(f.outputPricePer1M),
                dailyBudget: Number(f.dailyBudget),
                enabled: f.enabled,
                code,
              });
              setPending(false);
              setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
              if (toastResult(r)) {
                onOpenChange(false);
                router.refresh();
              }
            }}
          >
            {pending ? "Đang lưu..." : "Lưu nhà cung cấp"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        {!initial ? (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Mẫu có sẵn</span>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() =>
                    setF((s) => ({
                      ...s,
                      name: s.name || p.label,
                      type: p.type,
                      baseUrl: p.baseUrl || s.baseUrl,
                      model: p.model || s.model,
                      timeoutMs: p.timeoutMs ? String(p.timeoutMs) : s.timeoutMs,
                      maxTokens: p.maxTokens ? String(p.maxTokens) : s.maxTokens,
                    }))
                  }
                  className="rounded-4xl border px-3 py-1.5 text-sm hover:border-primary/40 hover:text-primary"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Tên hiển thị" htmlFor="p-name" error={errors.name}>
            <Input id="p-name" value={f.name} onChange={(e) => up("name", e.target.value)} />
          </Field>
          <Field label="Giao thức" htmlFor="p-type">
            <Select value={f.type} onValueChange={(v) => up("type", v)}>
              <SelectTrigger id="p-type" className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="OPENAI_COMPATIBLE">Tương thích OpenAI (DeepSeek, OpenAI, 9router...)</SelectItem>
                <SelectItem value="ANTHROPIC">Anthropic (Claude)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field
            label="Base URL"
            htmlFor="p-url"
            error={errors.baseUrl}
            className="sm:col-span-2"
            hint={
              f.type === "ANTHROPIC"
                ? "VD: https://api.anthropic.com (không cần thêm /v1/messages)"
                : "VD: https://api.deepseek.com/v1"
            }
          >
            <Input id="p-url" value={f.baseUrl} onChange={(e) => up("baseUrl", e.target.value)} className="font-mono" />
          </Field>
          <Field
            label="Model"
            htmlFor="p-model"
            error={errors.model}
            hint={
              f.type === "ANTHROPIC" && f.model.trim() && !looksLikeClaudeModelId(f.model)
                ? "Tên model chưa đúng dạng Claude, VD claude-opus-5-5 hoặc claude-sonnet-5-5 (không thêm hậu tố ngày)."
                : undefined
            }
          >
            <Input
              id="p-model"
              value={f.model}
              onChange={(e) => up("model", e.target.value)}
              className="font-mono"
              placeholder="Tên model của nhà cung cấp"
            />
          </Field>
          <Field
            label="API key"
            htmlFor="p-key"
            error={errors.apiKey}
            hint={
              initial
                ? `Đang dùng ${initial.apiKeyHint ?? "••••"} - để trống nếu giữ nguyên`
                : "Chỉ ghi, không hiển thị lại"
            }
          >
            <Input
              id="p-key"
              type="password"
              value={f.apiKey}
              onChange={(e) => up("apiKey", e.target.value)}
              autoComplete="new-password"
              className="font-mono"
            />
          </Field>
          <Field
            label="Thời gian chờ (ms)"
            htmlFor="p-timeout"
            error={errors.timeoutMs}
            hint={
              f.type === "ANTHROPIC" && anthropicThinksByDefault(f.model) && Number(f.timeoutMs) < 90_000
                ? "Claude này suy luận trước khi trả lời, nên đặt từ 90000 trở lên."
                : undefined
            }
          >
            <Input
              id="p-timeout"
              inputMode="numeric"
              value={f.timeoutMs}
              onChange={(e) => up("timeoutMs", n(e.target.value))}
              className="font-mono"
            />
          </Field>
          <Field
            label="Thử lại khi sai định dạng"
            htmlFor="p-retry"
            error={errors.maxRetries}
            hint="0-3 lần trước khi chuyển backup"
          >
            <Input
              id="p-retry"
              inputMode="numeric"
              value={f.maxRetries}
              onChange={(e) => up("maxRetries", n(e.target.value))}
              className="font-mono"
            />
          </Field>
          <Field
            label="Temperature"
            htmlFor="p-temp"
            error={errors.temperature}
            hint={
              f.type === "ANTHROPIC" && !anthropicAcceptsTemperature(f.model)
                ? "Model Claude này không nhận temperature nên hệ thống không gửi giá trị này."
                : undefined
            }
          >
            <Input
              id="p-temp"
              inputMode="decimal"
              value={f.temperature}
              onChange={(e) => up("temperature", n(e.target.value))}
              className="font-mono"
            />
          </Field>
          <Field
            label="Max tokens"
            htmlFor="p-maxtok"
            error={errors.maxTokens}
            hint={
              f.type === "ANTHROPIC" && anthropicThinksByDefault(f.model)
                ? `Claude này luôn suy luận và phần suy luận tính vào Max tokens, nên hệ thống dùng tối thiểu ${formatNumber(ANTHROPIC_THINKING_MIN_TOKENS)}.`
                : undefined
            }
          >
            <Input
              id="p-maxtok"
              inputMode="numeric"
              value={f.maxTokens}
              onChange={(e) => up("maxTokens", n(e.target.value))}
              className="font-mono"
            />
          </Field>
          <Field label="Giá input (₫ / 1 triệu token)" htmlFor="p-pin">
            <Input
              id="p-pin"
              inputMode="numeric"
              value={f.inputPricePer1M}
              onChange={(e) => up("inputPricePer1M", n(e.target.value))}
              className="font-mono"
            />
          </Field>
          <Field label="Giá output (₫ / 1 triệu token)" htmlFor="p-pout">
            <Input
              id="p-pout"
              inputMode="numeric"
              value={f.outputPricePer1M}
              onChange={(e) => up("outputPricePer1M", n(e.target.value))}
              className="font-mono"
            />
          </Field>
          <Field
            label="Ngân sách/ngày (₫)"
            htmlFor="p-budget"
            hint="0 = không giới hạn. Hết ngân sách sẽ chuyển backup."
          >
            <Input
              id="p-budget"
              inputMode="numeric"
              value={f.dailyBudget}
              onChange={(e) => up("dailyBudget", n(e.target.value))}
              className="font-mono"
            />
          </Field>
          <div className="flex flex-col justify-end gap-3">
            <label
              htmlFor="p-json"
              className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-sm"
            >
              Bật JSON mode
              <Switch id="p-json" checked={f.jsonMode} onCheckedChange={(v) => up("jsonMode", Boolean(v))} />
            </label>
            <label
              htmlFor="p-enabled"
              className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-sm"
            >
              Đang bật
              <Switch id="p-enabled" checked={f.enabled} onCheckedChange={(v) => up("enabled", Boolean(v))} />
            </label>
          </div>
        </div>
        {needsCode ? <ReauthField value={code} onChange={setCode} /> : null}
      </div>
    </ResponsiveDialog>
  );
}

export function ProvidersClient({
  providers,
  presets,
  kpis,
  activePrompts,
}: {
  providers: ProviderRow[];
  presets: Preset[];
  kpis: React.ReactNode;
  activePrompts: string[];
}) {
  const router = useRouter();
  const [dlg, setDlg] = React.useState<{ open: boolean; row: ProviderRow | null }>({ open: false, row: null });
  const [del, setDel] = React.useState<ProviderRow | null>(null);
  const [enabling, setEnabling] = React.useState<ProviderRow | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  const act = async (key: string, fn: () => Promise<Parameters<typeof toastResult>[0]>, quiet = false) => {
    setBusy(key);
    const r = await fn();
    setBusy(null);
    if (quiet ? r.ok : toastResult(r)) router.refresh();
    else if (quiet && !r.ok) toast.error(r.error);
  };

  const test = async (p: ProviderRow) => {
    setBusy(`t${p.id}`);
    const r = await testAiProvider({ id: p.id });
    setBusy(null);
    if (!r.ok) return toast.error(r.error);
    if (r.data.ok) toast.success(`${p.name} hoạt động · ${formatDuration(r.data.latencyMs)}`);
    else toast.error(`${p.name} lỗi: ${r.data.error ?? "phản hồi không đúng"}`);
    router.refresh();
  };

  return (
    <>
      <PageHeader
        title="Nhà cung cấp AI"
        description="Đổi thứ tự bằng nút lên/xuống. Khi nhà cung cấp chính lỗi, hệ thống tự chuyển xuống backup kế tiếp."
        more={
          <MoreMenu
            items={[
              { label: "Prompt AI", icon: NoteEditIcon, href: "/admin/ai/prompt" },
              { label: "Nhật ký AI & chi phí", icon: Activity01Icon, href: "/admin/ai/nhat-ky" },
            ]}
          />
        }
        action={
          <Button variant="brand" size="lg" onClick={() => setDlg({ open: true, row: null })}>
            <Icon icon={Add01Icon} /> Thêm nhà cung cấp
          </Button>
        }
      />
      {kpis}
      <div className="flex flex-wrap items-start gap-5">
        <Panel title="Thứ tự chạy" className="min-w-0 flex-[999_1_560px]" bodyClassName="flex flex-col gap-3">
          {providers.length === 0 ? (
            <EmptyState
              icon={AiBrain01Icon}
              title="Chưa có nhà cung cấp AI"
              description="Thêm ít nhất một nhà cung cấp (DeepSeek, OpenAI, Claude, 9router...) để hệ thống phân tích JD."
              action={
                <Button variant="brand" size="lg" onClick={() => setDlg({ open: true, row: null })}>
                  <Icon icon={Add01Icon} /> Thêm nhà cung cấp
                </Button>
              }
            />
          ) : (
            providers.map((p, i) => {
              const circuit = p.circuitOpenUntil && new Date(p.circuitOpenUntil).getTime() > Date.now();
              return (
                <div
                  key={p.id}
                  className={cn(
                    "flex flex-wrap items-center gap-3 rounded-2xl border bg-background/40 p-4",
                    !p.enabled && "opacity-70",
                  )}
                >
                  <div className="flex flex-col gap-1">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Đưa ${p.name} lên`}
                      disabled={i === 0 || busy !== null}
                      onClick={() => act(`m${p.id}`, () => moveAiProvider({ id: p.id, direction: "up" }), true)}
                    >
                      <Icon icon={ArrowUp01Icon} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Đưa ${p.name} xuống`}
                      disabled={i === providers.length - 1 || busy !== null}
                      onClick={() => act(`m${p.id}`, () => moveAiProvider({ id: p.id, direction: "down" }), true)}
                    >
                      <Icon icon={ArrowDown01Icon} />
                    </Button>
                  </div>
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold",
                      LOGO_TONES[i % LOGO_TONES.length],
                    )}
                  >
                    {initials(p.name)}
                  </span>
                  <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong>{p.name}</strong>
                      {i === 0 ? <ToneBadge tone="brand">Chính</ToneBadge> : <ToneBadge>Backup {i}</ToneBadge>}
                      {!p.enabled ? (
                        <ToneBadge>{p.disabledReason ? "Tự tắt do lỗi xác thực" : "Đang tắt"}</ToneBadge>
                      ) : circuit ? (
                        <ToneBadge tone="warning">Tạm ngắt đến {formatTime(p.circuitOpenUntil)}</ToneBadge>
                      ) : p.calls24 ? (
                        <ToneBadge tone={p.successRate24 !== null && p.successRate24 < 0.9 ? "warning" : "success"}>
                          Hoạt động
                        </ToneBadge>
                      ) : (
                        <ToneBadge tone="info">Chưa có lượt gọi</ToneBadge>
                      )}
                    </div>
                    <span className="truncate font-mono text-xs text-muted-foreground">
                      {p.type === "ANTHROPIC" ? "anthropic" : "openai_compatible"} ·{" "}
                      {p.baseUrl.replace(/^https?:\/\//, "")} · {p.model} · {p.apiKeyHint ?? "••••"}
                    </span>
                    {p.disabledReason ? <span className="text-xs text-destructive">{p.disabledReason}</span> : null}
                  </div>
                  <div className="flex flex-col items-end gap-0.5 text-right">
                    <span className="font-mono text-sm tabular">{formatDuration(p.medianLatency24)}</span>
                    <span className="text-xs text-muted-foreground">
                      {p.successRate24 !== null
                        ? `${formatPercent(p.successRate24)} · ${formatNumber(p.calls24)} lượt`
                        : "24 giờ: chưa có dữ liệu"}
                    </span>
                    {p.dailyBudget ? (
                      <span className="text-xs text-muted-foreground">
                        Ngân sách {formatCurrency(p.dailyBudget)}/ngày
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={p.enabled}
                      aria-label={`Bật ${p.name}`}
                      disabled={busy !== null}
                      onCheckedChange={(v) =>
                        v ? setEnabling(p) : act(`e${p.id}`, () => toggleAiProvider({ id: p.id, enabled: false }))
                      }
                    />
                    <Button variant="outline" size="sm" disabled={busy === `t${p.id}`} onClick={() => test(p)}>
                      {busy === `t${p.id}` ? "Đang thử..." : "Kiểm tra"}
                    </Button>
                    <MoreMenu
                      label=""
                      items={[
                        { label: "Sửa", icon: Edit02Icon, onSelect: () => setDlg({ open: true, row: p }) },
                        ...(circuit
                          ? [
                              {
                                label: "Mở lại ngay (bỏ ngắt tạm)",
                                icon: RefreshIcon,
                                onSelect: () => act(`r${p.id}`, () => resetAiCircuit({ id: p.id })),
                              },
                            ]
                          : []),
                        "separator" as const,
                        { label: "Xoá", icon: Delete02Icon, destructive: true, onSelect: () => setDel(p) },
                      ]}
                    />
                  </div>
                </div>
              );
            })
          )}
          {providers.length ? (
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              Chuyển backup khi: quá thời gian chờ · lỗi 5xx · bị giới hạn (429) · kết quả sai định dạng sau số lần thử
              lại · hết ngân sách ngày. Lỗi xác thực sẽ tự tắt nhà cung cấp và báo ở đây.
            </p>
          ) : null}
        </Panel>
        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
          <Panel
            title={
              <span className="flex items-center gap-2">
                <Icon icon={SecurityCheckIcon} className="text-success-foreground" /> Bảo vệ dữ liệu cá nhân
              </span>
            }
          >
            <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
              <li>AI chỉ nhận JD đã che email, số điện thoại, liên kết cá nhân.</li>
              <li>Hồ sơ ứng viên không bao giờ được gửi tới nhà cung cấp AI.</li>
              <li>Kết quả AI có dữ kiện lạ sẽ bị từ chối trước khi ghép vào CV.</li>
            </ul>
          </Panel>
          <Panel
            title="Prompt đang chạy"
            actions={
              <Link href="/admin/ai/prompt" className="text-sm font-semibold text-primary">
                Quản lý
              </Link>
            }
          >
            {activePrompts.length ? (
              <ul className="flex flex-wrap gap-1.5">
                {activePrompts.map((p) => (
                  <li key={p} className="rounded-4xl bg-muted px-3 py-1 font-mono text-xs">
                    {p}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Đang dùng prompt mặc định.</p>
            )}
          </Panel>
        </aside>
      </div>
      <ProviderDialog
        open={dlg.open}
        onOpenChange={(o) => setDlg((s) => ({ ...s, open: o }))}
        initial={dlg.row}
        presets={presets}
      />
      <ConfirmDialog
        open={Boolean(enabling)}
        onOpenChange={(o) => !o && setEnabling(null)}
        destructive={false}
        reauth
        title={`Bật nhà cung cấp "${enabling?.name ?? ""}"?`}
        description="JD (đã che thông tin liên hệ) sẽ được gửi tới nhà cung cấp này theo thứ tự chạy. Bạn nên bấm Kiểm tra sau khi bật."
        confirmLabel="Bật nhà cung cấp"
        onConfirm={async (code) => {
          if (!enabling) return;
          const r = await toggleAiProvider({ id: enabling.id, enabled: true, code: code ?? "" });
          if (toastResult(r)) router.refresh();
          else return false;
        }}
      />
      <ConfirmDialog
        open={Boolean(del)}
        onOpenChange={(o) => !o && setDel(null)}
        reauth
        title={`Xoá nhà cung cấp "${del?.name ?? ""}"?`}
        description="API key bị xoá vĩnh viễn. Nhật ký gọi AI vẫn được giữ."
        confirmLabel="Xoá nhà cung cấp"
        onConfirm={async (code) => {
          if (!del) return;
          const r = await deleteAiProvider({ id: del.id, code: code ?? "" });
          if (toastResult(r)) router.refresh();
          else return false;
        }}
      />
    </>
  );
}
