"use client";

import * as React from "react";
import { Alert02Icon, Copy01Icon, Undo02Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Icon } from "@/components/icon";
import { ConfirmDialog } from "@/components/dialogs";
import { cn } from "@/lib/utils";
import { saveKnowledgeSettings, saveMcpSettings, saveVerificationSettings } from "@/server/mcp/admin";
import { TextAreaField, TextField, useAction } from "../../_components/client";
import { ToneBadge } from "../../_components/ui";
import { SaveBar, useUnsavedGuard } from "./unsaved";

type Kind = "mcp" | "verification" | "knowledge";
const SAVE: Record<Kind, typeof saveMcpSettings> = {
  mcp: saveMcpSettings,
  verification: saveVerificationSettings,
  knowledge: saveKnowledgeSettings,
};

export type FieldDef = {
  key: string;
  label: string;
  type: "text" | "number" | "bool" | "textarea";
  hint?: string;
  /** Cảnh báo hiển thị khi công tắc đang bật. */
  warn?: string;
};

type Values = Record<string, string | number | boolean>;

function toPayload(fields: FieldDef[], values: Values) {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.key];
    if (f.type === "number") {
      const s = String(v ?? "").trim();
      out[f.key] = s === "" ? null : Number(s);
    } else if (f.type === "bool") out[f.key] = Boolean(v);
    else out[f.key] = String(v ?? "");
  }
  return out;
}

function SwitchRow({
  id,
  label,
  hint,
  warn,
  checked,
  onChange,
  error,
}: {
  id: string;
  label: string;
  hint?: string;
  warn?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  error?: string;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border p-3 md:col-span-2">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Label htmlFor={id}>{label}</Label>
          {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        <Switch id={id} checked={checked} onCheckedChange={(v) => onChange(Boolean(v))} />
      </div>
      {warn && checked ? (
        <p className="flex items-start gap-2 rounded-xl bg-warning/15 px-3 py-2 text-xs text-warning-foreground">
          <Icon icon={Alert02Icon} size={14} className="mt-px" /> {warn}
        </p>
      ) : null}
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function FieldsGrid({
  idPrefix,
  fields,
  values,
  errors,
  set,
}: {
  idPrefix: string;
  fields: FieldDef[];
  values: Values;
  errors: Record<string, string>;
  set: (k: string, v: string | boolean) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {fields.map((f) => {
        const id = `${idPrefix}-${f.key}`;
        if (f.type === "bool")
          return (
            <SwitchRow
              key={f.key}
              id={id}
              label={f.label}
              hint={f.hint}
              warn={f.warn}
              checked={Boolean(values[f.key])}
              onChange={(v) => set(f.key, v)}
              error={errors[f.key]}
            />
          );
        if (f.type === "textarea")
          return (
            <TextAreaField
              key={f.key}
              id={id}
              label={f.label}
              hint={f.hint}
              error={errors[f.key]}
              className="md:col-span-2"
              rows={6}
              value={String(values[f.key] ?? "")}
              onChange={(e) => set(f.key, e.target.value)}
            />
          );
        return (
          <TextField
            key={f.key}
            id={id}
            label={f.label}
            hint={f.hint}
            error={errors[f.key]}
            type={f.type}
            inputMode={f.type === "number" ? "numeric" : undefined}
            value={String(values[f.key] ?? "")}
            onChange={(e) => set(f.key, e.target.value)}
          />
        );
      })}
    </div>
  );
}

function useFormState(initial: Values) {
  const [values, setValues] = React.useState<Values>(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  // So sánh dạng chuỗi (ô số trả về chuỗi); sau khi lưu + refresh, giá trị mới từ server là mốc so sánh
  const norm = (o: Values) =>
    JSON.stringify(
      Object.keys(o)
        .sort()
        .map((k) => [k, typeof o[k] === "boolean" ? o[k] : String(o[k])]),
    );
  const dirty = norm(values) !== norm(initial);
  const set = (k: string, v: string | boolean) => {
    setValues((s) => ({ ...s, [k]: v }));
    setErrors((s) => {
      if (!s[k]) return s;
      const n = { ...s };
      delete n[k];
      return n;
    });
  };
  return { values, setValues, errors, setErrors, dirty, set, reset: () => setValues(initial) };
}

/** Form 1 nhóm cài đặt (các trường đơn giản) với nút Lưu riêng. */
export function SettingsGroupForm({
  kind,
  title,
  description,
  submitLabel,
  fields,
  initial,
}: {
  kind: Kind;
  title: string;
  description: string;
  submitLabel: string;
  fields: FieldDef[];
  initial: Values;
}) {
  const { pending, run } = useAction();
  const s = useFormState(initial);
  useUnsavedGuard(`group-${kind}`, s.dirty);
  return (
    <form
      className="flex flex-col gap-5 rounded-2xl border bg-card p-5 md:p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await run(() => SAVE[kind](toPayload(fields, s.values)));
        s.setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
      }}
    >
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <FieldsGrid idPrefix={`mcp-${kind}`} fields={fields} values={s.values} errors={s.errors} set={s.set} />
      <SaveBar dirty={s.dirty}>
        <Button type="submit" variant="brand" size="lg" disabled={pending || !s.dirty}>
          {submitLabel}
        </Button>
        {s.dirty ? (
          <Button type="button" variant="ghost" size="lg" onClick={s.reset}>
            Hoàn tác
          </Button>
        ) : null}
      </SaveBar>
    </form>
  );
}

const GENERAL_FIELDS: FieldDef[] = [
  {
    key: "enabled",
    label: "Bật kết nối AI (MCP)",
    type: "bool",
    hint: "Tắt = ẩn trang Kết nối AI và từ chối mọi kết nối.",
  },
  { key: "serverName", label: "Tên máy chủ", type: "text", hint: "Hiển thị trong ứng dụng AI của ứng viên." },
  {
    key: "instructions",
    label: "Hướng dẫn gửi cho AI (instructions)",
    type: "textarea",
    hint: "AI đọc đoạn này khi kết nối. Nên nhắc: chỉ dùng dữ kiện người dùng cung cấp, không bịa.",
  },
];

/** Tab Chung: bật/tắt (xác nhận khi tắt), tên máy chủ, instructions, URL endpoint. */
export function GeneralForm({
  initial,
  endpoint,
  fromEnv,
}: {
  initial: { enabled: boolean; serverName: string; instructions: string };
  endpoint: string;
  fromEnv: boolean;
}) {
  const { pending, run } = useAction();
  const s = useFormState(initial);
  useUnsavedGuard("general", s.dirty);
  const [confirmOff, setConfirmOff] = React.useState(false);
  const save = async () => {
    const r = await run(() => saveMcpSettings(toPayload(GENERAL_FIELDS, s.values)));
    s.setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
    return r.ok;
  };

  return (
    <div className="flex flex-col gap-6">
      <form
        className="flex flex-col gap-5 rounded-2xl border bg-card p-5 md:p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          if (initial.enabled && !s.values.enabled) setConfirmOff(true);
          else await save();
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">Chung</h2>
            <p className="text-sm text-muted-foreground">
              Bật tắt tính năng và thông tin máy chủ MCP gửi cho ứng dụng AI.
            </p>
          </div>
          <ToneBadge tone={initial.enabled ? "success" : "neutral"}>
            {initial.enabled ? "Đang bật" : "Đang tắt"}
          </ToneBadge>
        </div>
        <FieldsGrid idPrefix="mcp-general" fields={GENERAL_FIELDS} values={s.values} errors={s.errors} set={s.set} />
        <SaveBar dirty={s.dirty}>
          <Button type="submit" variant="brand" size="lg" disabled={pending || !s.dirty}>
            Lưu cài đặt chung
          </Button>
          {s.dirty ? (
            <Button type="button" variant="ghost" size="lg" onClick={s.reset}>
              Hoàn tác
            </Button>
          ) : null}
        </SaveBar>
      </form>

      <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5 md:p-6">
        <div>
          <h2 className="font-semibold">Địa chỉ endpoint MCP</h2>
          <p className="text-sm text-muted-foreground">
            Ứng viên dán địa chỉ này kèm <span className="font-mono">?key=</span> khoá của họ vào ứng dụng AI. Trang Kết
            nối AI tự tạo URL đầy đủ.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor="mcp-endpoint" className="sr-only">
            Địa chỉ endpoint MCP
          </label>
          <Input id="mcp-endpoint" readOnly value={endpoint} className="font-mono" onFocus={(e) => e.target.select()} />
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() =>
              void navigator.clipboard
                ?.writeText(endpoint)
                .then(() => toast.success("Đã sao chép."))
                .catch(() => toast.error("Không sao chép được. Bạn chọn và sao chép thủ công nhé."))
            }
          >
            <Icon icon={Copy01Icon} /> Sao chép
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {fromEnv
            ? "Tên miền lấy từ biến môi trường APP_URL (đặt khi cài đặt máy chủ)."
            : "Chưa đặt APP_URL nên tên miền lấy theo địa chỉ bạn đang truy cập trang quản trị. Đặt APP_URL khi cài máy chủ để cố định."}{" "}
          Đổi tên miền thì ứng viên cần cập nhật URL trong ứng dụng AI.
        </p>
      </section>

      <ConfirmDialog
        open={confirmOff}
        onOpenChange={setConfirmOff}
        title="Tắt kết nối AI (MCP)?"
        description="Ứng viên đang kết nối sẽ bị từ chối ngay và trang Kết nối AI bị ẩn. Khoá vẫn được giữ, bật lại là dùng được tiếp."
        confirmLabel="Tắt MCP"
        onConfirm={save}
      />
    </div>
  );
}

type ToolItem = { name: string; title: string; defaultDescription: string; enabled: boolean; description: string };

/** Tab Công cụ: bật/tắt + mô tả từng tool (rỗng = mô tả mặc định). */
export function ToolsForm({ tools }: { tools: ToolItem[] }) {
  const { pending, run } = useAction();
  const initial = React.useMemo(
    () => Object.fromEntries(tools.map((t) => [t.name, { enabled: t.enabled, description: t.description }])),
    [tools],
  );
  const [values, setValues] = React.useState(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  useUnsavedGuard("tools", dirty);
  const set = (name: string, patch: Partial<{ enabled: boolean; description: string }>) =>
    setValues((s) => ({ ...s, [name]: { ...s[name], ...patch } }));
  const enabledCount = Object.values(values).filter((v) => v.enabled).length;

  return (
    <form
      className="flex flex-col gap-5 rounded-2xl border bg-card p-5 md:p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await run(() => saveMcpSettings({ tools: values }));
        setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Công cụ</h2>
          <p className="text-sm text-muted-foreground">
            Công cụ chỉ đọc kho tri thức đã xuất bản. Mô tả giúp AI biết khi nào gọi công cụ - để trống dùng mô tả mặc
            định.
          </p>
        </div>
        <ToneBadge tone="neutral">
          {enabledCount}/{tools.length} đang bật
        </ToneBadge>
      </div>
      <ul className="flex flex-col gap-3">
        {tools.map((t) => {
          const v = values[t.name];
          const id = `tool-${t.name}`;
          return (
            <li key={t.name} className={cn("flex flex-col gap-3 rounded-xl border p-4", !v.enabled && "bg-muted/40")}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <Label htmlFor={`${id}-on`}>{t.title}</Label>
                  <span className="font-mono text-xs text-muted-foreground">{t.name}</span>
                </div>
                <Switch
                  id={`${id}-on`}
                  checked={v.enabled}
                  onCheckedChange={(on) => set(t.name, { enabled: Boolean(on) })}
                  aria-label={`Bật công cụ ${t.title}`}
                />
              </div>
              <TextAreaField
                id={`${id}-desc`}
                label="Mô tả cho AI"
                rows={3}
                placeholder={t.defaultDescription}
                value={v.description}
                error={errors[`tools.${t.name}.description`]}
                hint={v.description ? "Đang dùng mô tả riêng." : "Đang dùng mô tả mặc định."}
                onChange={(e) => set(t.name, { description: e.target.value })}
              />
              {v.description ? (
                <div>
                  <Button type="button" variant="ghost" size="sm" onClick={() => set(t.name, { description: "" })}>
                    <Icon icon={Undo02Icon} /> Khôi phục mặc định
                  </Button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <SaveBar dirty={dirty}>
        <Button type="submit" variant="brand" size="lg" disabled={pending || !dirty}>
          Lưu công cụ
        </Button>
        {dirty ? (
          <Button type="button" variant="ghost" size="lg" onClick={() => setValues(initial)}>
            Hoàn tác
          </Button>
        ) : null}
      </SaveBar>
    </form>
  );
}
