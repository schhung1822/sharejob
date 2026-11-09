"use client";

import * as React from "react";
import { Add01Icon, Delete02Icon, SortingDownIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { cn } from "@/lib/utils";
import { Combobox } from "@/app/admin/_components/combobox";
import { Field, TextAreaField, TextField } from "@/app/admin/_components/client";
import { ToneBadge, type Tone } from "@/app/admin/_components/ui";
import { CRITERIA_SCOPE_LABELS, CRITERION_KINDS, CRITERION_KIND_LABELS } from "@/server/knowledge/schema";
import { MoveButtons, SegmentedControl, SenioritySelect, TagsInput, moveItem } from "./inputs";
import { StarRating } from "./star-rating";
import {
  emptyCriterion,
  type CriteriaFormValue,
  type CriterionFormItem,
  type FieldErrors,
  type KnowledgeOptions,
} from "./values";

export const KIND_TONES: Record<CriterionFormItem["kind"], Tone> = {
  must: "brand",
  nice: "success",
  redflag: "warning",
};

/** Tóm tắt: số tiêu chí theo loại + phân bố sao. Dùng lại được ở màn duyệt bản nháp. */
export function CriteriaSummary({ items }: { items: Array<Pick<CriterionFormItem, "kind" | "importance">> }) {
  const byKind = CRITERION_KINDS.map((k) => ({ k, n: items.filter((i) => i.kind === k).length }));
  const stars = [5, 4, 3, 2, 1].map((s) => ({ s, n: items.filter((i) => i.importance === s).length }));
  const maxN = Math.max(1, ...stars.map((x) => x.n));
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-muted-foreground">Theo loại</span>
        <div className="flex flex-wrap gap-1.5">
          <ToneBadge>{items.length} tiêu chí</ToneBadge>
          {byKind.map(({ k, n }) => (
            <ToneBadge key={k} tone={n ? KIND_TONES[k] : "neutral"}>
              {CRITERION_KIND_LABELS[k]} · {n}
            </ToneBadge>
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5 sm:w-64">
        <span className="text-xs font-semibold text-muted-foreground">Phân bố sao</span>
        <ul className="flex flex-col gap-1" aria-label="Phân bố số sao">
          {stars.map(({ s, n }) => (
            <li key={s} className="flex items-center gap-2 text-xs">
              <span className="w-8 shrink-0 font-mono tabular text-muted-foreground">{s} sao</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-warning" style={{ width: `${(n / maxN) * 100}%` }} />
              </span>
              <span className="w-5 text-right font-mono tabular">{n}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function CriterionRow({
  item,
  index,
  count,
  onChange,
  onMove,
  onRemove,
  errors,
  idPrefix,
}: {
  item: CriterionFormItem;
  index: number;
  count: number;
  onChange: (v: CriterionFormItem) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
  errors: FieldErrors;
  idPrefix: string;
}) {
  const set = <K extends keyof CriterionFormItem>(k: K, v: CriterionFormItem[K]) => onChange({ ...item, [k]: v });
  const id = (s: string) => `${idPrefix}-${index}-${s}`;
  const err = (k: string) => errors[`items.${index}.${k}`];
  return (
    <li className="flex gap-2 rounded-2xl border bg-background p-3 md:gap-3 md:p-4">
      <div className="flex flex-col items-center gap-1 pt-1">
        <span className="font-mono text-xs text-muted-foreground tabular">{index + 1}</span>
        <MoveButtons index={index} count={count} label={`tiêu chí ${index + 1}`} onMove={onMove} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex min-w-0 flex-[999_1_16rem] flex-col gap-1.5">
            <label htmlFor={id("label")} className="sr-only">
              Tên tiêu chí {index + 1}
            </label>
            <Input
              id={id("label")}
              value={item.label}
              maxLength={120}
              placeholder="Tên tiêu chí, VD: Kinh nghiệm chạy quảng cáo Facebook"
              aria-invalid={err("label") ? true : undefined}
              className="font-medium"
              onChange={(e) => set("label", e.target.value)}
            />
            {err("label") ? (
              <p className="text-xs text-destructive" role="alert">
                {err("label")}
              </p>
            ) : null}
          </div>
          <div className="flex flex-[1_1_auto] flex-wrap items-center gap-2">
            <Select value={item.kind} onValueChange={(v) => set("kind", v as CriterionFormItem["kind"])}>
              <SelectTrigger id={id("kind")} aria-label="Loại tiêu chí" className="h-10 w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CRITERION_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {CRITERION_KIND_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <StarRating
              value={item.importance}
              onChange={(v) => set("importance", v)}
              label={`Mức quan trọng của tiêu chí ${index + 1}`}
              showLabel
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="ml-auto"
              aria-label={`Xoá tiêu chí ${index + 1}`}
              disabled={count <= 1}
              onClick={onRemove}
            >
              <Icon icon={Delete02Icon} />
            </Button>
          </div>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <Field id={id("desc")} label="Mô tả" error={err("description")}>
            <Textarea
              id={id("desc")}
              rows={2}
              maxLength={600}
              value={item.description}
              placeholder="Nhà tuyển dụng kỳ vọng gì ở tiêu chí này."
              onChange={(e) => set("description", e.target.value)}
            />
          </Field>
          <Field id={id("evidence")} label="Cách thể hiện trên CV" error={err("evidence")}>
            <Textarea
              id={id("evidence")}
              rows={2}
              maxLength={400}
              value={item.evidence}
              placeholder="Mục nào, viết thế nào để nhà tuyển dụng thấy được."
              onChange={(e) => set("evidence", e.target.value)}
            />
          </Field>
        </div>
        <Field id={id("kw")} label="Từ khoá" error={err("keywords")}>
          <TagsInput id={id("kw")} value={item.keywords} onChange={(v) => set("keywords", v)} max={15} />
        </Field>
      </div>
    </li>
  );
}

/**
 * Trình soạn bộ tiêu chí tuyển dụng (controlled, không có nút lưu).
 * Gửi đi: `toCriteriaData(value)` → `saveCriteriaAction({ ...data, id, publish })`.
 */
export function CriteriaEditor({
  value,
  onChange,
  options,
  errors = {},
  idPrefix = "crit",
}: {
  value: CriteriaFormValue;
  onChange: (v: CriteriaFormValue) => void;
  options: Pick<KnowledgeOptions, "fields" | "roles" | "companies">;
  errors?: FieldErrors;
  idPrefix?: string;
}) {
  const set = <K extends keyof CriteriaFormValue>(k: K, v: CriteriaFormValue[K]) => onChange({ ...value, [k]: v });
  const id = (s: string) => `${idPrefix}-${s}`;
  const fieldName = React.useMemo(() => new Map(options.fields.map((f) => [f.id, f.name])), [options.fields]);
  const roleOptions = React.useMemo(
    () => options.roles.map((r) => ({ id: r.id, name: `${r.name} · ${fieldName.get(r.fieldId) ?? ""}` })),
    [options.roles, fieldName],
  );
  const setItem = (i: number, it: CriterionFormItem) =>
    set(
      "items",
      value.items.map((x, j) => (j === i ? it : x)),
    );

  const targetKey = value.scope === "FIELD" ? "fieldId" : value.scope === "ROLE" ? "roleId" : "companyId";
  return (
    <div className="flex flex-col gap-5">
      <Panel title="Áp dụng cho" description="Tiêu chí cụ thể dần: ngành → vị trí → công ty. MCP gộp các cấp khi trả lời.">
        <div className="flex flex-col gap-4">
          <SegmentedControl
            label="Phạm vi"
            value={value.scope}
            onChange={(v) => set("scope", v)}
            options={(["FIELD", "ROLE", "COMPANY"] as const).map((s) => ({ value: s, label: CRITERIA_SCOPE_LABELS[s] }))}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={id("target")} label={CRITERIA_SCOPE_LABELS[value.scope]} error={errors[targetKey]}>
              {value.scope === "FIELD" ? (
                <Combobox
                  id={id("target")}
                  value={value.fieldId}
                  onChange={(v) => set("fieldId", v)}
                  options={options.fields}
                  placeholder="Chọn ngành"
                />
              ) : value.scope === "ROLE" ? (
                <Combobox
                  id={id("target")}
                  value={value.roleId}
                  onChange={(v) => set("roleId", v)}
                  options={roleOptions}
                  placeholder="Chọn vị trí"
                />
              ) : (
                <Combobox
                  id={id("target")}
                  value={value.companyId}
                  onChange={(v) => set("companyId", v)}
                  options={options.companies}
                  placeholder={options.companies.length ? "Chọn công ty" : "Chưa có công ty nào"}
                />
              )}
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
          <TextField
            id={id("title")}
            label="Tiêu đề"
            value={value.title}
            error={errors.title}
            maxLength={160}
            placeholder="VD: Tiêu chí tuyển Nhân viên Digital Marketing"
            onChange={(e) => set("title", e.target.value)}
          />
          <TextAreaField
            id={id("summary")}
            label="Tóm tắt"
            rows={2}
            maxLength={1500}
            value={value.summary}
            error={errors.summary}
            placeholder="Nhà tuyển dụng thường ưu tiên điều gì ở vị trí này."
            onChange={(e) => set("summary", e.target.value)}
          />
          <Field
            id={id("keywords")}
            label="Từ khoá chung"
            error={errors.keywords}
            hint="Từ khoá JD hay dùng cho đối tượng này - giúp phân tích JD khớp đúng bộ tiêu chí."
          >
            <TagsInput id={id("keywords")} value={value.keywords} onChange={(v) => set("keywords", v)} max={60} />
          </Field>
        </div>
      </Panel>

      <Panel bodyClassName="p-4 md:p-5">
        <CriteriaSummary items={value.items} />
      </Panel>

      <Panel
        title="Danh sách tiêu chí"
        description="Sắp theo thứ tự ưu tiên. Số sao = mức quan trọng với nhà tuyển dụng."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={value.items.length < 2}
            onClick={() =>
              set(
                "items",
                [...value.items].sort((a, b) => b.importance - a.importance),
              )
            }
          >
            <Icon icon={SortingDownIcon} /> Sắp theo số sao
          </Button>
        }
      >
        {errors.items ? (
          <p className="mb-3 text-sm text-destructive" role="alert">
            {errors.items}
          </p>
        ) : null}
        <ol className={cn("flex flex-col gap-3")}>
          {value.items.map((it, i) => (
            <CriterionRow
              key={it.uid}
              item={it}
              index={i}
              count={value.items.length}
              errors={errors}
              idPrefix={id("item")}
              onChange={(v) => setItem(i, v)}
              onMove={(to) => set("items", moveItem(value.items, i, to))}
              onRemove={() =>
                set(
                  "items",
                  value.items.filter((_, j) => j !== i),
                )
              }
            />
          ))}
        </ol>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="mt-3 w-full border-dashed"
          disabled={value.items.length >= 40}
          onClick={() => set("items", [...value.items, emptyCriterion()])}
        >
          <Icon icon={Add01Icon} /> Thêm tiêu chí
        </Button>
      </Panel>
    </div>
  );
}
