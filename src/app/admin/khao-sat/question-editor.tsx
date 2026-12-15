"use client";

import * as React from "react";
import { ArrowDown01Icon, ArrowUp01Icon, Cancel01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { ConfirmDialog, ResponsiveDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ROLE_INFO, type AccountRole } from "@/lib/account-role";
import {
  SURVEY_KINDS,
  SURVEY_KIND_LABELS,
  SURVEY_LIMITS,
  SURVEY_SOURCES,
  SURVEY_SOURCE_LABELS,
  type SurveyKind,
  type SurveySource,
} from "@/lib/survey";
import { saveSurveyQuestion } from "@/server/admin/surveys";
import { Field, TextAreaField, TextField, useAction } from "../_components/client";
import type { AdminQuestion } from "./survey-admin";

type Row = { rid: number; value?: string; label: string };

const DEFAULT_MAX = 3;

/** Hộp thêm / sửa một câu hỏi. Đáp án đã có giữ nguyên giá trị khi sửa chữ, để câu trả lời đã lưu vẫn khớp. */
export function QuestionEditor({
  role,
  question,
  onClose,
}: {
  role: AccountRole;
  /** `null` = đóng, `"new"` = thêm mới */
  question: AdminQuestion | "new" | null;
  onClose: () => void;
}) {
  const open = question !== null;
  const existing = question && question !== "new" ? question : null;
  const { pending, run } = useAction();
  const nextRid = React.useRef(1);
  const [label, setLabel] = React.useState("");
  const [hint, setHint] = React.useState("");
  const [kind, setKind] = React.useState<SurveyKind>("SINGLE");
  const [source, setSource] = React.useState<SurveySource>("CUSTOM");
  const [maxSelect, setMaxSelect] = React.useState(String(DEFAULT_MAX));
  const [required, setRequired] = React.useState(false);
  const [enabled, setEnabled] = React.useState(true);
  const [resetAnswers, setResetAnswers] = React.useState(false);
  const [rows, setRows] = React.useState<Row[]>([]);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [confirming, setConfirming] = React.useState(false);
  /** Đáp án vừa thêm bằng phím Enter: nhận focus sau khi dựng xong */
  const focusRid = React.useRef<number | null>(null);

  // Nạp lại form mỗi lần mở hộp
  React.useEffect(() => {
    if (!open) return;
    const rid = () => nextRid.current++;
    setLabel(existing?.label ?? "");
    setHint(existing?.hint ?? "");
    setKind(existing?.kind ?? "SINGLE");
    setSource(existing?.source ?? "CUSTOM");
    setMaxSelect(String(existing?.maxSelect ?? DEFAULT_MAX));
    setRequired(existing?.required ?? false);
    setEnabled(existing?.enabled ?? true);
    setResetAnswers(false);
    setConfirming(false);
    setRows(
      existing && existing.source === "CUSTOM"
        ? existing.options.map((o) => ({ rid: rid(), value: o.value, label: o.label }))
        : [
            { rid: rid(), label: "" },
            { rid: rid(), label: "" },
          ],
    );
    setErrors({});
  }, [open, existing]);

  React.useEffect(() => {
    if (focusRid.current === null) return;
    document.getElementById(`sq-opt-${focusRid.current}`)?.focus();
    focusRid.current = null;
  }, [rows]);

  const choice = kind !== "URL";
  const custom = choice && source === "CUSTOM";
  const clear = (key: string) => setErrors(({ [key]: _fixed, ...rest }) => rest);

  function move(i: number, dir: -1 | 1) {
    setRows((rs) => {
      const j = i + dir;
      if (j < 0 || j >= rs.length) return rs;
      const next = [...rs];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });
  }

  function addRowAfter(i: number) {
    if (rows.length >= SURVEY_LIMITS.optionsMax) return;
    const rid = nextRid.current++;
    focusRid.current = rid;
    setRows((rs) => [...rs.slice(0, i + 1), { rid, label: "" }, ...rs.slice(i + 1)]);
  }

  /** Lưu sẽ xoá câu trả lời đã có (không khôi phục được): bắt xác nhận trước */
  const wipesAnswers = Boolean(existing && (resetAnswers || (kind === "URL" && existing.enabled && !enabled)));

  /** Đưa focus tới ô lỗi đầu tiên, vì lỗi ở đáp án / số tối đa nằm dưới vùng cuộn của hộp */
  function focusError(found: Record<string, string>, sent: Row[]) {
    const order: Array<[string, string | undefined]> = [
      ["label", "sq-label"],
      ["hint", "sq-hint"],
      ["maxSelect", "sq-max"],
    ];
    let id = order.find(([k]) => found[k])?.[1];
    if (!id) {
      const idx = Object.keys(found)
        .map((k) => /^options\.(\d+)\.label$/.exec(k)?.[1])
        .find((v) => v !== undefined);
      const row = idx !== undefined ? sent[Number(idx)] : found.options ? sent[0] : undefined;
      if (row) id = `sq-opt-${row.rid}`;
    }
    if (id) requestAnimationFrame(() => document.getElementById(id)?.focus());
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (wipesAnswers) {
      setConfirming(true);
      return;
    }
    void save();
  }

  async function save(): Promise<boolean> {
    const max = Number.parseInt(maxSelect, 10);
    const sent = custom ? rows.filter((o) => o.label.trim()) : [];
    const r = await run(
      () =>
        saveSurveyQuestion({
          id: existing?.id,
          role,
          label,
          hint,
          kind,
          required: kind === "URL" ? false : required,
          resetAnswers: existing ? resetAnswers : undefined,
          maxSelect: kind === "MULTI" ? (Number.isFinite(max) ? max : null) : null,
          source: kind === "URL" ? "CUSTOM" : source,
          options: sent.map(({ value, label: l }) => ({ value, label: l })),
          enabled,
        }),
      { success: existing ? "Đã lưu câu hỏi." : "Đã thêm câu hỏi." },
    );
    if (r.ok) {
      onClose();
    } else {
      const found = r.fieldErrors ?? {};
      setErrors(found);
      focusError(found, sent);
    }
    return r.ok;
  }

  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={(o) => {
          if (!o && !pending) onClose();
        }}
        title={existing ? "Sửa câu hỏi" : "Thêm câu hỏi"}
        description={`Khảo sát của ${ROLE_INFO[role].label.toLowerCase()}.`}
        scrollBody
        className="sm:max-w-2xl"
        footer={
          <>
            <Button type="button" variant="outline" size="lg" onClick={onClose} disabled={pending}>
              Huỷ
            </Button>
            <Button type="submit" form="survey-question-form" variant="brand" size="lg" disabled={pending}>
              {pending ? "Đang lưu..." : "Lưu câu hỏi"}
            </Button>
          </>
        }
      >
        <form id="survey-question-form" onSubmit={submit} noValidate className="flex flex-col gap-4 pb-2">
          <p className="rounded-2xl bg-muted/60 p-3 text-sm text-muted-foreground">
            Không hỏi giới tính, hôn nhân, quê quán, sức khoẻ, tuổi, ngoại hình, tiền án, tài khoản ngân hàng hay số
            giấy tờ. Hệ thống sẽ chặn câu hỏi về các chủ đề này.
          </p>
          <TextField
            id="sq-label"
            label="Câu hỏi"
            value={label}
            maxLength={SURVEY_LIMITS.label}
            error={errors.label}
            onChange={(e) => {
              setLabel(e.target.value);
              clear("label");
            }}
          />
          <TextAreaField
            id="sq-hint"
            label="Gợi ý (không bắt buộc)"
            value={hint}
            maxLength={SURVEY_LIMITS.hint}
            error={errors.hint}
            className="[&_textarea]:min-h-16"
            onChange={(e) => {
              setHint(e.target.value);
              clear("hint");
            }}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="sq-kind" label="Kiểu câu hỏi" error={errors.kind}>
              <Select
                value={kind}
                disabled={Boolean(existing)}
                onValueChange={(v) => {
                  setKind(v as SurveyKind);
                  if (v === "URL") setSource("CUSTOM");
                }}
              >
                <SelectTrigger id="sq-kind" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SURVEY_KINDS.filter((k) => k !== "URL" || role === "COLLABORATOR").map((k) => (
                    <SelectItem key={k} value={k}>
                      {SURVEY_KIND_LABELS[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {choice ? (
              <Field id="sq-source" label="Nguồn đáp án" error={errors.source}>
                <Select value={source} disabled={Boolean(existing)} onValueChange={(v) => setSource(v as SurveySource)}>
                  <SelectTrigger id="sq-source" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SURVEY_SOURCES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {SURVEY_SOURCE_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            ) : null}
          </div>

          {kind === "MULTI" ? (
            <TextField
              id="sq-max"
              label="Số đáp án tối đa được chọn"
              type="number"
              inputMode="numeric"
              min={1}
              max={SURVEY_LIMITS.selectMax}
              value={maxSelect}
              error={errors.maxSelect}
              className="sm:max-w-56"
              onChange={(e) => {
                setMaxSelect(e.target.value);
                clear("maxSelect");
              }}
            />
          ) : null}

          {custom ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">Đáp án</legend>
              <ul className="flex flex-col gap-2">
                {rows.map((row, i) => {
                  const err = errors[`options.${i}.label`];
                  return (
                    <li key={row.rid} className="flex flex-col gap-1">
                      <div className="flex items-center gap-1">
                        <Input
                          id={`sq-opt-${row.rid}`}
                          aria-label={`Đáp án ${i + 1}`}
                          value={row.label}
                          maxLength={SURVEY_LIMITS.optionLabel}
                          aria-invalid={err ? true : undefined}
                          aria-describedby={err ? `sq-opt-${row.rid}-err` : undefined}
                          onKeyDown={(e) => {
                            // Enter thêm đáp án kế tiếp, không lưu cả câu hỏi
                            if (e.key !== "Enter") return;
                            e.preventDefault();
                            addRowAfter(i);
                          }}
                          onChange={(e) => {
                            const v = e.target.value;
                            setRows((rs) => rs.map((r) => (r.rid === row.rid ? { ...r, label: v } : r)));
                            clear(`options.${i}.label`);
                            clear("options");
                          }}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Đưa đáp án ${i + 1} lên trên`}
                          disabled={i === 0}
                          onClick={() => move(i, -1)}
                        >
                          <Icon icon={ArrowUp01Icon} />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Đưa đáp án ${i + 1} xuống dưới`}
                          disabled={i === rows.length - 1}
                          onClick={() => move(i, 1)}
                        >
                          <Icon icon={ArrowDown01Icon} />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Xoá đáp án ${i + 1}`}
                          onClick={() => setRows((rs) => rs.filter((r) => r.rid !== row.rid))}
                        >
                          <Icon icon={Cancel01Icon} />
                        </Button>
                      </div>
                      {err ? (
                        <p id={`sq-opt-${row.rid}-err`} role="alert" className="text-xs text-destructive">
                          {err}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {errors.options ? (
                <p role="alert" className="text-xs text-destructive">
                  {errors.options}
                </p>
              ) : null}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={rows.length >= SURVEY_LIMITS.optionsMax}
                  onClick={() => setRows((rs) => [...rs, { rid: nextRid.current++, label: "" }])}
                >
                  <Icon icon={PlusSignIcon} /> Thêm đáp án
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Sửa chữ của đáp án đã có không làm mất câu trả lời cũ. Xoá một đáp án thì câu trả lời cũ cho đáp án đó
                vẫn được đếm trong thống kê, kèm ghi chú &quot;đáp án đã gỡ&quot;.
              </p>
            </fieldset>
          ) : choice ? (
            <p className="rounded-2xl bg-muted/60 p-3 text-sm text-muted-foreground">
              Đáp án lấy tự động từ {SURVEY_SOURCE_LABELS[source].toLowerCase()}
              {existing && existing.source === source ? ` (hiện có ${existing.options.length} mục)` : ""}, nên luôn khớp
              với bộ lọc ở trang việc làm.
            </p>
          ) : (
            <p className="rounded-2xl bg-muted/60 p-3 text-sm text-muted-foreground">
              Người dùng nhập một đường dẫn. Đường dẫn được lưu mã hoá và không hiện trong thống kê.
            </p>
          )}

          <div className="flex flex-col gap-3 rounded-2xl border p-4">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="sq-required" className="flex flex-col items-start gap-0.5 font-normal">
                <span className="text-sm font-medium">Bắt buộc trả lời</span>
                <span className="text-xs text-muted-foreground">
                  {kind === "URL"
                    ? "Ô nhập đường dẫn luôn là tuỳ chọn."
                    : "Người dùng phải trả lời câu này mới lưu được."}
                </span>
              </Label>
              <Switch
                id="sq-required"
                checked={kind === "URL" ? false : required}
                disabled={kind === "URL"}
                onCheckedChange={setRequired}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="sq-enabled" className="flex flex-col items-start gap-0.5 font-normal">
                <span className="text-sm font-medium">Hiện cho người dùng</span>
                <span className="text-xs text-muted-foreground">
                  {kind === "URL"
                    ? "Tắt thì câu hỏi ẩn đi và các đường dẫn đã lưu bị xoá."
                    : "Tắt thì câu hỏi ẩn đi, câu trả lời kiểu chọn vẫn giữ để thống kê."}
                </span>
              </Label>
              <Switch id="sq-enabled" checked={enabled} onCheckedChange={setEnabled} />
            </div>
            {existing ? (
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="sq-reset" className="flex flex-col items-start gap-0.5 font-normal">
                  <span className="text-sm font-medium">Đổi nghĩa câu hỏi: xoá câu trả lời cũ</span>
                  <span className="text-xs text-muted-foreground">
                    Bật khi bạn đổi nghĩa câu hỏi hoặc đáp án, vì người dùng đã trả lời theo nghĩa cũ. Chỉ sửa chữ cho
                    rõ hơn thì để tắt. Không khôi phục được.
                  </span>
                </Label>
                <Switch
                  id="sq-reset"
                  checked={resetAnswers}
                  onCheckedChange={setResetAnswers}
                  className="data-[state=checked]:bg-destructive"
                />
              </div>
            ) : null}
            {existing ? (
              <p className="text-xs text-muted-foreground">
                Không đổi được kiểu câu hỏi và nguồn đáp án của câu đã có; cần đổi thì tạo câu mới rồi xoá câu này.
                {kind === "URL" ? " Tắt câu hỏi này sẽ xoá các đường dẫn đã lưu." : ""}
              </p>
            ) : null}
          </div>
        </form>
      </ResponsiveDialog>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Xoá câu trả lời đã lưu của câu hỏi này?"
        description={
          <>
            {resetAnswers ? "Mọi câu trả lời đã lưu cho câu hỏi này sẽ bị xoá và người dùng phải trả lời lại. " : ""}
            {kind === "URL" && existing?.enabled && !enabled
              ? "Tắt câu hỏi sẽ xoá các đường dẫn người dùng đã nhập. "
              : ""}
            Không khôi phục được.
          </>
        }
        confirmLabel="Lưu và xoá câu trả lời"
        onConfirm={async () => {
          await save();
          // Đóng hộp xác nhận cả khi lưu lỗi: lỗi hiện ngay trong form để sửa
          return true;
        }}
      />
    </>
  );
}
