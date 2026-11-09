"use client";

import * as React from "react";
import { toast } from "sonner";
import { Add01Icon, Alert02Icon, Delete02Icon, SortingDownIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { formatNumber } from "@/lib/format";
import { Combobox } from "@/app/admin/_components/combobox";
import { Field, TextAreaField, TextField } from "@/app/admin/_components/client";
import { ToneBadge, type Tone } from "@/app/admin/_components/ui";
import {
  CRITERIA_SCOPE_LABELS,
  CRITERION_KINDS,
  CRITERION_KIND_LABELS,
  SENIORITY_LABELS,
  criteriaScopeOf,
} from "@/server/knowledge/schema";
import { findDiscrimination, lintCriterion, type LintIssue } from "@/server/knowledge/lint";
import { MoveButtons, SenioritySelect, TagsInput, focusSoon, moveItem, useAnnouncer } from "./inputs";
import { ProvincePicker } from "./province-picker";
import { StarRating } from "./star-rating";
import {
  emptyCriterion,
  provinceLabel,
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

/** Lỗi phân biệt đối xử (chặn xuất bản). Dùng lại ở màn duyệt bản nháp. */
export function DiscriminationAlert({ issues }: { issues: LintIssue[] }) {
  if (!issues.length) return null;
  return (
    <ul className="flex flex-col gap-0.5" role="alert">
      {issues.map((w) => (
        <li key={w.code} className="flex items-start gap-1.5 text-xs text-destructive">
          <Icon icon={Alert02Icon} size={13} className="mt-0.5" />
          {w.message}
        </li>
      ))}
    </ul>
  );
}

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
          <ToneBadge>{formatNumber(items.length)} tiêu chí</ToneBadge>
          {byKind.map(({ k, n }) => (
            <ToneBadge key={k} tone={n ? KIND_TONES[k] : "neutral"}>
              {CRITERION_KIND_LABELS[k]} · {formatNumber(n)}
            </ToneBadge>
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5 sm:w-64">
        <span className="text-xs font-semibold text-muted-foreground">Phân bố sao</span>
        <ul className="flex flex-col gap-1" aria-label="Phân bố số sao">
          {stars.map(({ s, n }) => (
            <li key={s} className="flex items-center gap-2 text-xs">
              <span className="w-10 shrink-0 text-muted-foreground tabular">{s} sao</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-warning" style={{ width: `${(n / maxN) * 100}%` }} />
              </span>
              <span className="w-5 text-right font-mono tabular">{formatNumber(n)}</span>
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
  announce,
  errors,
  idPrefix,
}: {
  item: CriterionFormItem;
  index: number;
  count: number;
  onChange: (v: CriterionFormItem) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
  announce: (msg: string) => void;
  errors: FieldErrors;
  idPrefix: string;
}) {
  const set = <K extends keyof CriterionFormItem>(k: K, v: CriterionFormItem[K]) => onChange({ ...item, [k]: v });
  const id = (s: string) => `${idPrefix}-${index}-${s}`;
  const err = (k: string) => errors[`items.${index}.${k}`];
  const issues = lintCriterion(item);
  const labelError = err("label");
  return (
    <li className="flex gap-2 rounded-2xl border bg-background p-3 md:gap-3 md:p-4">
      <div className="flex flex-col items-center gap-1 pt-1">
        <span className="font-mono text-xs text-muted-foreground tabular">{index + 1}</span>
        <MoveButtons
          uid={item.uid}
          index={index}
          count={count}
          label={`tiêu chí ${index + 1}`}
          onMove={onMove}
          announce={announce}
        />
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
              aria-invalid={labelError || issues.length ? true : undefined}
              className="font-medium"
              onChange={(e) => set("label", e.target.value)}
            />
            {labelError && !issues.some((i) => i.message === labelError) ? (
              <p className="text-xs text-destructive" role="alert">
                {labelError}
              </p>
            ) : null}
            <DiscriminationAlert issues={issues} />
          </div>
          <div className="flex flex-[1_1_auto] flex-wrap items-center gap-2">
            <Select value={item.kind} onValueChange={(v) => set("kind", v as CriterionFormItem["kind"])}>
              <SelectTrigger id={id("kind")} aria-label={`Loại tiêu chí ${index + 1}`} className="h-10 w-40">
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
              data-del={item.uid}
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
 * Gửi đi: `toCriteriaData(value)` → `saveCriteriaAction({ ...data, id, publish, attest })`.
 * Tiêu chí phân biệt đối xử được đánh dấu đỏ ngay khi gõ - server từ chối xuất bản.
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
  options: Pick<KnowledgeOptions, "fields" | "roles" | "companies" | "provinces">;
  errors?: FieldErrors;
  idPrefix?: string;
}) {
  const set = <K extends keyof CriteriaFormValue>(k: K, v: CriteriaFormValue[K]) => onChange({ ...value, [k]: v });
  const id = (s: string) => `${idPrefix}-${s}`;
  const { announce, region } = useAnnouncer();
  const fieldName = React.useMemo(() => new Map(options.fields.map((f) => [f.id, f.name])), [options.fields]);
  // Đã chọn ngành → chỉ hiện vị trí của ngành đó; chưa chọn → mọi vị trí (kèm tên ngành).
  const roleOptions = React.useMemo(
    () =>
      value.fieldId
        ? options.roles.filter((r) => r.fieldId === value.fieldId || r.id === value.roleId)
        : options.roles.map((r) => ({ id: r.id, name: `${r.name} · ${fieldName.get(r.fieldId) ?? ""}` })),
    [options.roles, fieldName, value.fieldId, value.roleId],
  );
  const setItem = (i: number, it: CriterionFormItem) =>
    set(
      "items",
      value.items.map((x, j) => (j === i ? it : x)),
    );
  const headIssues = findDiscrimination([value.title, value.summary, value.keywords.join(" · ")].join("\n"));

  const removeItem = (i: number) => {
    const prev = value;
    const next = value.items[i + 1]?.uid ?? value.items[i - 1]?.uid;
    onChange({ ...value, items: value.items.filter((_, j) => j !== i) });
    announce(`Đã xoá tiêu chí ${i + 1}.`);
    focusSoon(next ? `[data-del="${next}"]` : "", `[data-add="${id("items")}"]`);
    toast(`Đã xoá tiêu chí ${i + 1}`, { action: { label: "Hoàn tác", onClick: () => onChange(prev) } });
  };
  const sortByStars = () => {
    const prev = value;
    onChange({ ...value, items: [...value.items].sort((a, b) => b.importance - a.importance) });
    announce("Đã sắp tiêu chí theo số sao giảm dần.");
    toast("Đã sắp theo số sao", { action: { label: "Hoàn tác", onClick: () => onChange(prev) } });
  };

  const role = options.roles.find((r) => r.id === value.roleId);
  const company = options.companies.find((c) => c.id === value.companyId);
  const companyFieldMismatch = Boolean(company?.fieldId && value.fieldId && company.fieldId !== value.fieldId);
  const companyProvinces = (company?.provinceIds ?? []).map((pid) => provinceLabel(options.provinces, pid));
  const scope = criteriaScopeOf({ roleId: value.roleId, companyId: value.companyId });
  const summary = value.fieldId
    ? [
        role ? role.name : `Ngành ${fieldName.get(value.fieldId) ?? ""}`.trim(),
        company?.name,
        provinceLabel(options.provinces, value.provinceId),
        value.seniority ? SENIORITY_LABELS[value.seniority] : "Mọi cấp bậc",
      ]
        .filter(Boolean)
        .join(" · ")
    : null;

  const pickField = (fieldId: string) =>
    onChange({ ...value, fieldId, roleId: role && role.fieldId !== fieldId ? "" : value.roleId });
  const pickRole = (roleId: string) => {
    const r = options.roles.find((x) => x.id === roleId);
    onChange({ ...value, roleId, fieldId: r ? r.fieldId : value.fieldId });
  };
  const pickCompany = (companyId: string) => {
    const c = options.companies.find((x) => x.id === companyId);
    onChange({ ...value, companyId, fieldId: value.fieldId || c?.fieldId || "" });
  };

  return (
    <div className="flex flex-col gap-5">
      {region}
      <Panel
        title="Áp dụng cho"
        description="Chọn rõ ngành (bắt buộc), rồi thu hẹp theo vị trí, công ty, nơi làm việc, cấp bậc nếu cần. MCP gộp từ chung tới cụ thể khi trả lời."
      >
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Field id={id("field")} label="Ngành (bắt buộc)" error={errors.fieldId}>
              <Combobox
                id={id("field")}
                value={value.fieldId}
                onChange={pickField}
                options={options.fields}
                placeholder="Chọn ngành"
                invalid={Boolean(errors.fieldId)}
              />
            </Field>
            <Field
              id={id("role")}
              label="Vị trí (tuỳ chọn)"
              error={errors.roleId}
              hint={value.fieldId ? undefined : "Chọn vị trí sẽ tự điền ngành của vị trí."}
            >
              <Combobox
                id={id("role")}
                value={value.roleId}
                onChange={pickRole}
                options={roleOptions}
                allLabel="Mọi vị trí trong ngành"
                invalid={Boolean(errors.roleId)}
              />
            </Field>
            <Field
              id={id("company")}
              label="Công ty (tuỳ chọn)"
              error={errors.companyId}
              hint={
                companyFieldMismatch ? (
                  <span className="text-warning-foreground">
                    Công ty có ngành chính là {fieldName.get(company!.fieldId!) ?? "ngành khác"} - vẫn lưu được, bạn
                    kiểm tra lại.
                  </span>
                ) : company ? (
                  "Xuất bản cần quyền và xác nhận nội dung về công ty."
                ) : undefined
              }
            >
              <Combobox
                id={id("company")}
                value={value.companyId}
                onChange={pickCompany}
                options={options.companies}
                allLabel="Không gắn công ty"
                invalid={Boolean(errors.companyId)}
              />
            </Field>
            <Field
              id={id("province")}
              label="Nơi làm việc"
              error={errors.provinceId}
              hint={companyProvinces.length ? `Công ty tuyển ở: ${companyProvinces.join(", ")}` : undefined}
            >
              <ProvincePicker
                id={id("province")}
                value={value.provinceId}
                onChange={(v) => set("provinceId", v)}
                provinces={options.provinces}
                invalid={Boolean(errors.provinceId)}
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
          <p
            className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-muted/60 px-4 py-3 text-sm"
            aria-live="polite"
          >
            <span className="text-muted-foreground">Áp dụng cho:</span>
            {summary ? (
              <>
                <span className="font-semibold">{summary}</span>
                <ToneBadge tone={scope === "COMPANY" ? "brand" : "neutral"}>
                  Mức {CRITERIA_SCOPE_LABELS[scope]}
                </ToneBadge>
              </>
            ) : (
              <span className="text-muted-foreground">Chọn ngành để bắt đầu.</span>
            )}
          </p>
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
            error={errors.summary && !headIssues.length ? errors.summary : undefined}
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
          <DiscriminationAlert issues={headIssues} />
        </div>
      </Panel>

      <Panel bodyClassName="p-4 md:p-5">
        <CriteriaSummary items={value.items} />
      </Panel>

      <Panel
        title="Danh sách tiêu chí"
        description="Sắp theo thứ tự ưu tiên. Số sao = mức quan trọng với nhà tuyển dụng. Không dùng tiêu chí về giới tính, độ tuổi, ngoại hình, hôn nhân, quê quán, tôn giáo, dân tộc."
        actions={
          <Button type="button" variant="outline" size="sm" disabled={value.items.length < 2} onClick={sortByStars}>
            <Icon icon={SortingDownIcon} /> Sắp theo số sao
          </Button>
        }
      >
        {errors.items ? (
          <p className="mb-3 text-sm text-destructive" role="alert">
            {errors.items}
          </p>
        ) : null}
        <ol className="flex flex-col gap-3">
          {value.items.map((it, i) => (
            <CriterionRow
              key={it.uid}
              item={it}
              index={i}
              count={value.items.length}
              errors={errors}
              idPrefix={id("item")}
              announce={announce}
              onChange={(v) => setItem(i, v)}
              onMove={(to) => set("items", moveItem(value.items, i, to))}
              onRemove={() => removeItem(i)}
            />
          ))}
        </ol>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="mt-3 w-full border-dashed"
          data-add={id("items")}
          disabled={value.items.length >= 40}
          onClick={() => {
            const item = emptyCriterion();
            set("items", [...value.items, item]);
            focusSoon(`#${CSS.escape(`${id("item")}-${value.items.length}-label`)}`);
          }}
        >
          <Icon icon={Add01Icon} /> Thêm tiêu chí
        </Button>
      </Panel>
    </div>
  );
}
