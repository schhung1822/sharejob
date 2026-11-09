"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Add01Icon, Alert02Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { Combobox } from "@/app/admin/_components/combobox";
import { Field, TextAreaField, TextField } from "@/app/admin/_components/client";
import { SECTION_KEYS, SECTION_LABELS_VI } from "@/server/knowledge/schema";
import { lintSampleLine } from "@/server/knowledge/lint";
import { LinesEditor, MoveButtons, SenioritySelect, focusSoon, moveItem, useAnnouncer } from "./inputs";
import {
  newSection,
  type FieldErrors,
  type GuidelineFormSection,
  type GuidelineFormValue,
  type KnowledgeOptions,
} from "./values";

type SectionKey = (typeof SECTION_KEYS)[number];

/** Cảnh báo câu mẫu (không chặn lưu). Dùng lại được ở màn duyệt bản nháp. */
export function SampleLineHint({ line }: { line: string }) {
  const warnings = lintSampleLine(line);
  if (!warnings.length) return null;
  return (
    <ul className="flex flex-col gap-0.5">
      {warnings.map((w) => (
        <li key={w.code} className="flex items-center gap-1.5 text-xs text-warning-foreground">
          <Icon icon={Alert02Icon} size={13} />
          {w.message}
        </li>
      ))}
    </ul>
  );
}

function SectionRow({
  s,
  index,
  count,
  usedKeys,
  onChange,
  onMove,
  onRemove,
  announce,
  errors,
  idPrefix,
}: {
  s: GuidelineFormSection;
  index: number;
  count: number;
  usedKeys: Set<SectionKey>;
  onChange: (v: GuidelineFormSection) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
  announce: (msg: string) => void;
  errors: FieldErrors;
  idPrefix: string;
}) {
  const set = <K extends keyof GuidelineFormSection>(k: K, v: GuidelineFormSection[K]) => onChange({ ...s, [k]: v });
  const id = (x: string) => `${idPrefix}-${index}-${x}`;
  const err = (k: string) => errors[`sections.${index}.${k}`];
  return (
    <li className="flex gap-2 rounded-2xl border bg-background p-3 md:gap-3 md:p-4">
      <div className="flex flex-col items-center gap-1 pt-1">
        <span className="font-mono text-xs text-muted-foreground tabular">{index + 1}</span>
        <MoveButtons
          uid={s.uid}
          index={index}
          count={count}
          label={`mục ${index + 1}`}
          onMove={onMove}
          announce={announce}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto]">
          <Field id={id("key")} label="Mục" error={err("key")}>
            <Select value={s.key} onValueChange={(v) => set("key", v as SectionKey)}>
              <SelectTrigger id={id("key")} className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SECTION_KEYS.map((k) => (
                  <SelectItem key={k} value={k} disabled={k !== s.key && usedKeys.has(k)}>
                    {SECTION_LABELS_VI[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <TextField
            id={id("label")}
            label="Tên hiển thị"
            value={s.label}
            maxLength={60}
            error={err("label")}
            placeholder={SECTION_LABELS_VI[s.key]}
            onChange={(e) => set("label", e.target.value)}
          />
          <Field id={id("max")} label="Tối đa" error={err("maxItems")} hint="0 = không giới hạn">
            <Input
              id={id("max")}
              inputMode="numeric"
              className="w-24 font-mono"
              value={String(s.maxItems)}
              onChange={(e) => set("maxItems", Math.min(20, Number(e.target.value.replace(/\D/g, "") || 0)))}
            />
          </Field>
        </div>
        <Field id={id("tips")} label="Mẹo viết mục này" error={err("tips")}>
          <Textarea
            id={id("tips")}
            rows={2}
            maxLength={500}
            value={s.tips}
            onChange={(e) => set("tips", e.target.value)}
          />
        </Field>
        <div className="flex items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm">
            <Switch
              checked={s.required}
              onCheckedChange={(v) => set("required", v)}
              aria-label={`Bắt buộc có - mục ${index + 1}`}
            />
            Bắt buộc có
          </label>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            data-del={s.uid}
            aria-label={`Xoá mục ${index + 1}`}
            disabled={count <= 1}
            onClick={onRemove}
          >
            <Icon icon={Delete02Icon} />
          </Button>
        </div>
      </div>
    </li>
  );
}

/**
 * Trình soạn bố cục CV chuẩn (controlled, không có nút lưu).
 * Gửi đi: `toGuidelineData(value)` → `saveGuidelineAction({ ...data, id, publish })`.
 */
export function GuidelineEditor({
  value,
  onChange,
  options,
  errors = {},
  idPrefix = "gl",
}: {
  value: GuidelineFormValue;
  onChange: (v: GuidelineFormValue) => void;
  options: KnowledgeOptions;
  errors?: FieldErrors;
  idPrefix?: string;
}) {
  const set = <K extends keyof GuidelineFormValue>(k: K, v: GuidelineFormValue[K]) => onChange({ ...value, [k]: v });
  const id = (s: string) => `${idPrefix}-${s}`;
  const { announce, region } = useAnnouncer();
  const used = new Set(value.sections.map((s) => s.key));
  const nextKey = SECTION_KEYS.find((k) => !used.has(k));
  const roles = React.useMemo(
    () => options.roles.filter((r) => !value.fieldId || r.fieldId === value.fieldId),
    [options.roles, value.fieldId],
  );
  const knownTemplates = new Set(options.templates.map((t) => t.slug));
  const unknownTemplates = value.templateSlugs.filter((s) => !knownTemplates.has(s));

  const removeSection = (i: number) => {
    const prev = value;
    const next = value.sections[i + 1]?.uid ?? value.sections[i - 1]?.uid;
    const label = value.sections[i].label || SECTION_LABELS_VI[value.sections[i].key];
    onChange({ ...value, sections: value.sections.filter((_, j) => j !== i) });
    announce(`Đã xoá mục ${label}.`);
    focusSoon(next ? `[data-del="${next}"]` : "", `[data-add="${id("sections")}"]`);
    toast(`Đã xoá mục ${label}`, { action: { label: "Hoàn tác", onClick: () => onChange(prev) } });
  };

  return (
    <div className="flex flex-col gap-5">
      {region}
      <Panel title="Áp dụng cho" description="Bố cục theo vị trí ưu tiên hơn bố cục mặc định của ngành.">
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field id={id("field")} label="Ngành" error={errors.fieldId}>
              <Combobox
                id={id("field")}
                value={value.fieldId}
                onChange={(v) => {
                  const keepRole = options.roles.find((r) => r.id === value.roleId)?.fieldId === v;
                  onChange({ ...value, fieldId: v, roleId: keepRole ? value.roleId : "" });
                }}
                options={options.fields}
                placeholder="Chọn ngành"
                invalid={Boolean(errors.fieldId)}
              />
            </Field>
            <Field id={id("role")} label="Vị trí" error={errors.roleId} hint="Bỏ trống = bố cục mặc định cho cả ngành.">
              <Combobox
                id={id("role")}
                value={value.roleId}
                onChange={(v) => {
                  const role = options.roles.find((r) => r.id === v);
                  onChange({ ...value, roleId: v, fieldId: role?.fieldId ?? value.fieldId });
                }}
                options={roles}
                allLabel="Mọi vị trí trong ngành"
                invalid={Boolean(errors.roleId)}
              />
            </Field>
            <Field id={id("seniority")} label="Cấp bậc" error={errors.seniority}>
              <SenioritySelect
                id={id("seniority")}
                value={value.seniority}
                onChange={(v) => set("seniority", v)}
                invalid={Boolean(errors.seniority)}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,10rem)]">
            <TextField
              id={id("title")}
              label="Tiêu đề"
              value={value.title}
              error={errors.title}
              maxLength={160}
              placeholder="VD: Bố cục CV Nhân viên Kinh doanh B2B"
              onChange={(e) => set("title", e.target.value)}
            />
            <Field id={id("pages")} label="Số trang" error={errors.pages}>
              <Select value={String(value.pages)} onValueChange={(v) => set("pages", Number(v))}>
                <SelectTrigger id={id("pages")} className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} trang
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <TextAreaField
            id={id("summary")}
            label="Tóm tắt"
            rows={2}
            maxLength={1500}
            value={value.summary}
            error={errors.summary}
            placeholder="Nguyên tắc chung khi trình bày CV cho đối tượng này."
            onChange={(e) => set("summary", e.target.value)}
          />
        </div>
      </Panel>

      <Panel title="Các mục trong CV" description="Theo thứ tự xuất hiện trên CV. Mỗi mục chỉ dùng một lần.">
        {errors.sections ? (
          <p className="mb-3 text-sm text-destructive" role="alert">
            {errors.sections}
          </p>
        ) : null}
        <ol className="flex flex-col gap-3">
          {value.sections.map((s, i) => (
            <SectionRow
              key={s.uid}
              s={s}
              index={i}
              count={value.sections.length}
              usedKeys={used}
              errors={errors}
              idPrefix={id("sec")}
              announce={announce}
              onChange={(v) =>
                set(
                  "sections",
                  value.sections.map((x, j) => (j === i ? v : x)),
                )
              }
              onMove={(to) => set("sections", moveItem(value.sections, i, to))}
              onRemove={() => removeSection(i)}
            />
          ))}
        </ol>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="mt-3 w-full border-dashed"
          data-add={id("sections")}
          disabled={!nextKey}
          onClick={() => {
            if (!nextKey) return;
            set("sections", [...value.sections, newSection(nextKey)]);
            focusSoon(`#${CSS.escape(`${id("sec")}-${value.sections.length}-key`)}`);
          }}
        >
          <Icon icon={Add01Icon} /> {nextKey ? "Thêm mục" : "Đã dùng hết các mục"}
        </Button>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Mẹo trình bày" description="Lời khuyên ngắn, mỗi dòng một ý.">
          <LinesEditor
            id={id("tips")}
            value={value.tips}
            onChange={(v) => set("tips", v)}
            addLabel="Thêm mẹo"
            itemLabel="Mẹo"
            errors={errors}
            errorKey="tips"
          />
        </Panel>
        <Panel title="Lỗi cần tránh" description="Những điều khiến CV bị loại ở vòng hồ sơ.">
          <LinesEditor
            id={id("pitfalls")}
            value={value.pitfalls}
            onChange={(v) => set("pitfalls", v)}
            addLabel="Thêm lỗi cần tránh"
            itemLabel="Lỗi cần tránh"
            errors={errors}
            errorKey="pitfalls"
          />
        </Panel>
      </div>

      <Panel
        title="Câu mẫu"
        description="Khung câu có chỗ trống {{bien}}, không chứa số liệu, năm hay tên riêng cụ thể. AI của ứng viên điền bằng thông tin thật của họ."
      >
        <LinesEditor
          id={id("samples")}
          value={value.sampleLines}
          onChange={(v) => set("sampleLines", v)}
          addLabel="Thêm câu mẫu"
          itemLabel="Câu mẫu"
          placeholder="VD: Phụ trách {{nhiem_vu}}, đạt {{ket_qua}} trong {{thoi_gian}}"
          errors={errors}
          errorKey="sampleLines"
          renderHint={(line) => <SampleLineHint line={line} />}
        />
      </Panel>

      <Panel title="Mẫu CV gợi ý" description="Chọn tối đa 10 mẫu đang bật phù hợp với bố cục này.">
        {options.templates.length ? (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {options.templates.map((t) => {
              const checked = value.templateSlugs.includes(t.slug);
              const cid = id(`tpl-${t.slug}`);
              return (
                <li key={t.slug}>
                  <label
                    htmlFor={cid}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border bg-background px-3 py-2.5 text-sm has-[[data-state=checked]]:border-primary/40 has-[[data-state=checked]]:bg-primary/5"
                  >
                    <Checkbox
                      id={cid}
                      checked={checked}
                      disabled={!checked && value.templateSlugs.length >= 10}
                      onCheckedChange={(v) =>
                        set(
                          "templateSlugs",
                          v ? [...value.templateSlugs, t.slug] : value.templateSlugs.filter((x) => x !== t.slug),
                        )
                      }
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">{t.name}</span>
                      <span className="truncate font-mono text-xs text-muted-foreground">{t.slug}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Chưa có mẫu CV nào đang bật.{" "}
            <Link prefetch={false} href="/admin/mau-cv" className="font-medium text-primary hover:underline">
              Bật mẫu CV
            </Link>
          </p>
        )}
        {unknownTemplates.length ? (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-warning-foreground">
            <Icon icon={Alert02Icon} size={13} />
            Mẫu không còn bật sẽ bị bỏ khi lưu: {unknownTemplates.join(", ")}
          </p>
        ) : null}
      </Panel>
    </div>
  );
}
