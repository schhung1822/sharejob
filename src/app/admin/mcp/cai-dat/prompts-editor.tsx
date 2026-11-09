"use client";

import * as React from "react";
import { Add01Icon, Delete02Icon, Edit02Icon, NoteEditIcon, Undo02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/page";
import { ConfirmDialog, ResponsiveDialog } from "@/components/dialogs";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PROMPT_ARG_LABELS, promptArgs, type McpPromptDef } from "@/server/mcp/catalog";
import { saveMcpSettings } from "@/server/mcp/admin";
import { TextAreaField, TextField, useAction } from "../../_components/client";
import { ToneBadge } from "../../_components/ui";
import { SaveBar, useUnsavedGuard } from "./unsaved";

const NAME_RE = /^[a-z0-9_-]{2,40}$/;
const EMPTY: McpPromptDef = { name: "", title: "", description: "", content: "", enabled: true };

/** Kiểm tra 1 prompt ở phía trình duyệt (server kiểm tra lại bằng schema Cài đặt). */
function validatePrompt(p: McpPromptDef, others: McpPromptDef[]): Record<string, string> {
  const e: Record<string, string> = {};
  if (!NAME_RE.test(p.name)) e.name = "Tên chỉ gồm chữ thường a-z, số, - và _ (2-40 ký tự).";
  else if (others.some((o) => o.name === p.name)) e.name = "Tên prompt bị trùng.";
  if (!p.title.trim()) e.title = "Bạn nhập tiêu đề.";
  else if (p.title.length > 80) e.title = "Tiêu đề tối đa 80 ký tự.";
  if (p.description.length > 300) e.description = "Mô tả tối đa 300 ký tự.";
  if (!p.content.trim()) e.content = "Bạn nhập nội dung prompt.";
  else if (p.content.length > 4000) e.content = "Nội dung tối đa 4.000 ký tự.";
  return e;
}

export function PromptsEditor({
  initial,
  usingDefaults,
  defaults,
}: {
  initial: McpPromptDef[];
  usingDefaults: boolean;
  defaults: McpPromptDef[];
}) {
  const { pending, run } = useAction();
  const [items, setItems] = React.useState<McpPromptDef[]>(initial);
  const [serverErrors, setServerErrors] = React.useState<Record<string, string>>({});
  const [editing, setEditing] = React.useState<{ index: number | null; draft: McpPromptDef } | null>(null);
  const [draftErrors, setDraftErrors] = React.useState<Record<string, string>>({});
  const [resetOpen, setResetOpen] = React.useState(false);
  const initialJson = JSON.stringify(initial);
  const dirty = JSON.stringify(items) !== initialJson;
  useUnsavedGuard("prompts", dirty);

  // Sau khi lưu, server trả danh sách mới → đồng bộ lại
  React.useEffect(() => {
    setItems(JSON.parse(initialJson) as McpPromptDef[]);
  }, [initialJson]);

  const openEditor = (index: number | null) => {
    setDraftErrors({});
    setEditing({ index, draft: index === null ? { ...EMPTY } : { ...items[index] } });
  };
  const applyDraft = () => {
    if (!editing) return;
    const draft = { ...editing.draft, name: editing.draft.name.trim(), title: editing.draft.title.trim() };
    const others = items.filter((_, i) => i !== editing.index);
    const errs = validatePrompt(draft, others);
    setDraftErrors(errs);
    if (Object.keys(errs).length) return;
    setItems((s) => (editing.index === null ? [...s, draft] : s.map((p, i) => (i === editing.index ? draft : p))));
    setEditing(null);
    setServerErrors({});
  };
  const setDraft = (patch: Partial<McpPromptDef>) => {
    setEditing((e) => (e ? { ...e, draft: { ...e.draft, ...patch } } : e));
    setDraftErrors((s) => {
      const n = { ...s };
      for (const k of Object.keys(patch)) delete n[k];
      return n;
    });
  };
  const draftArgs = editing ? promptArgs(editing.draft.content) : [];

  return (
    <div className="flex flex-col gap-5 rounded-2xl border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-semibold">Prompt soạn sẵn</h2>
          <p className="text-sm text-muted-foreground">
            Hiện trong ứng dụng AI của ứng viên (Claude, Cursor...). Biến dạng{" "}
            <span className="font-mono">{"{{jd}}"}</span> được tự nhận làm tham số - ứng dụng AI sẽ hỏi người dùng điền.
          </p>
          {usingDefaults ? (
            <p className="text-xs text-muted-foreground">Đang dùng bộ prompt mặc định. Sửa rồi lưu để dùng bộ riêng.</p>
          ) : null}
        </div>
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={() => openEditor(null)}
          disabled={items.length >= 30}
        >
          <Icon icon={Add01Icon} /> Thêm prompt
        </Button>
      </div>

      {items.length ? (
        <ul className="flex flex-col gap-3">
          {items.map((p, i) => {
            const args = promptArgs(p.content);
            const errs = Object.entries(serverErrors).filter(([k]) => k.startsWith(`prompts.${i}.`));
            return (
              <li
                key={`${p.name}-${i}`}
                className={cn("flex flex-col gap-2 rounded-xl border p-4", !p.enabled && "bg-muted/40")}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-medium">{p.title || "(chưa có tiêu đề)"}</span>
                    <span className="font-mono text-xs text-muted-foreground">{p.name}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Switch
                      checked={p.enabled}
                      onCheckedChange={(on) =>
                        setItems((s) => s.map((x, j) => (j === i ? { ...x, enabled: Boolean(on) } : x)))
                      }
                      aria-label={`Bật prompt ${p.title}`}
                      className="mr-2"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => openEditor(i)}
                      aria-label={`Sửa ${p.title}`}
                    >
                      <Icon icon={Edit02Icon} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setItems((s) => s.filter((_, j) => j !== i))}
                      aria-label={`Xoá ${p.title}`}
                    >
                      <Icon icon={Delete02Icon} />
                    </Button>
                  </div>
                </div>
                {p.description ? <p className="text-sm text-muted-foreground">{p.description}</p> : null}
                <div className="flex flex-wrap items-center gap-1.5">
                  {args.length ? (
                    args.map((a) => (
                      <ToneBadge key={a} tone="neutral">
                        <span className="font-mono">{a}</span>
                        {PROMPT_ARG_LABELS[a] ? ` · ${PROMPT_ARG_LABELS[a]}` : ""}
                      </ToneBadge>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground">Không có tham số</span>
                  )}
                </div>
                {errs.length ? (
                  <p className="text-xs text-destructive" role="alert">
                    {errs.map(([, m]) => m).join(" · ")}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          icon={NoteEditIcon}
          title="Chưa có prompt nào"
          description="Lưu danh sách trống sẽ dùng lại bộ prompt mặc định."
          action={
            <Button type="button" variant="outline" size="lg" onClick={() => openEditor(null)}>
              <Icon icon={Add01Icon} /> Thêm prompt
            </Button>
          }
        />
      )}

      <SaveBar dirty={dirty}>
        <Button
          type="button"
          variant="brand"
          size="lg"
          disabled={pending || !dirty}
          onClick={async () => {
            const r = await run(() => saveMcpSettings({ prompts: items }));
            setServerErrors(r.ok ? {} : (r.fieldErrors ?? {}));
          }}
        >
          Lưu prompt
        </Button>
        {dirty ? (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            onClick={() => setItems(JSON.parse(initialJson) as McpPromptDef[])}
          >
            Hoàn tác
          </Button>
        ) : null}
        {!usingDefaults ? (
          <Button type="button" variant="ghost" size="lg" className="ml-auto" onClick={() => setResetOpen(true)}>
            <Icon icon={Undo02Icon} /> Khôi phục bộ mặc định
          </Button>
        ) : null}
      </SaveBar>

      <ResponsiveDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing?.index === null ? "Thêm prompt" : "Sửa prompt"}
        description="Thay đổi chỉ áp dụng sau khi bạn bấm Lưu prompt."
        className="sm:max-w-2xl"
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setEditing(null)}>
              Huỷ
            </Button>
            <Button variant="brand" size="lg" onClick={applyDraft}>
              Áp dụng
            </Button>
          </>
        }
      >
        {editing ? (
          <div className="flex flex-col gap-4 pb-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField
                id="prompt-name"
                label="Tên (định danh)"
                className="[&_input]:font-mono"
                value={editing.draft.name}
                placeholder="vd: sua-cv-theo-jd"
                hint="Chữ thường a-z, số, - và _."
                error={draftErrors.name}
                onChange={(e) => setDraft({ name: e.target.value.toLowerCase() })}
              />
              <TextField
                id="prompt-title"
                label="Tiêu đề"
                value={editing.draft.title}
                maxLength={80}
                error={draftErrors.title}
                onChange={(e) => setDraft({ title: e.target.value })}
              />
            </div>
            <TextField
              id="prompt-desc"
              label="Mô tả ngắn"
              value={editing.draft.description}
              maxLength={300}
              error={draftErrors.description}
              onChange={(e) => setDraft({ description: e.target.value })}
            />
            <TextAreaField
              id="prompt-content"
              label="Nội dung"
              rows={12}
              maxLength={4000}
              className="[&_textarea]:min-h-64 [&_textarea]:font-mono [&_textarea]:text-[13px]"
              value={editing.draft.content}
              error={draftErrors.content}
              hint={`${formatNumber(editing.draft.content.length)}/${formatNumber(4000)} ký tự. Nhắc AI không bịa dữ kiện về người dùng.`}
              onChange={(e) => setDraft({ content: e.target.value })}
            />
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              Tham số nhận được:
              {draftArgs.length ? (
                draftArgs.map((a) => (
                  <ToneBadge key={a} tone="neutral">
                    <span className="font-mono">{a}</span>
                  </ToneBadge>
                ))
              ) : (
                <span>không có</span>
              )}
            </div>
          </div>
        ) : null}
      </ResponsiveDialog>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Khôi phục bộ prompt mặc định?"
        description={`Bộ prompt riêng sẽ bị thay bằng ${defaults.length} prompt mặc định của hệ thống.`}
        confirmLabel="Khôi phục mặc định"
        destructive={false}
        onConfirm={async () => {
          const r = await run(() => saveMcpSettings({ prompts: [] }));
          if (r.ok) setServerErrors({});
          return r.ok;
        }}
      />
    </div>
  );
}
