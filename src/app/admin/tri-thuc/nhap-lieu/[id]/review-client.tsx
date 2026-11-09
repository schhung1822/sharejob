"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { IconSvgElement } from "@hugeicons/react";
import {
  Alert02Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowUp01Icon,
  Briefcase01Icon,
  Building03Icon,
  Cancel01Icon,
  CheckListIcon,
  Delete02Icon,
  Edit02Icon,
  InformationCircleIcon,
  Layout01Icon,
  LinkSquare02Icon,
  Loading03Icon,
  RepeatIcon,
  SentIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Icon } from "@/components/icon";
import { EmptyState, ErrorState, PageHeader, Panel } from "@/components/page";
import { ConfirmDialog, MoreMenu, ResponsiveDialog } from "@/components/dialogs";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Field, useAction } from "@/app/admin/_components/client";
import { InfoRow, ToneBadge, type Tone } from "@/app/admin/_components/ui";
import {
  CompanyForm,
  CompanyPublishGate,
  CriteriaEditor,
  GuidelineEditor,
  RoleForm,
  companyFormFromData,
  criteriaFormFromData,
  guidelineFormFromData,
  roleFormFromData,
  toCompanyData,
  toCriteriaData,
  toGuidelineData,
  toRoleData,
  type CompanyFormValue,
  type CriteriaFormValue,
  type FieldErrors,
  type GuidelineFormValue,
  type KnowledgeOptions,
  type RoleFormValue,
} from "@/app/admin/tri-thuc/_components";
import { KNOWLEDGE_ENTITY_LABELS, type KnowledgeEntityType } from "@/server/knowledge/schema";
import { isCompanyContent, publishBlockers } from "@/server/knowledge/lint";
import type { DiffRow } from "@/server/knowledge/ingest-match";
import { approveAll, approveDraft, deleteSource, rejectDraft, retrySource } from "@/server/knowledge/ingest-actions";
import { AutoRefresh, SourceStatusBadge, type SourceStatus } from "../_components/shared";

/* ---------------- Kiểu dữ liệu từ server ---------------- */

type DraftStatus = "PENDING" | "APPROVED" | "REJECTED";

export type DraftView = {
  id: string;
  type: KnowledgeEntityType;
  action: "create" | "update";
  targetName: string | null;
  /** Bản nháp "Cập nhật" nhưng bản đích đã bị xoá → duyệt sẽ tạo mới. */
  targetMissing: boolean;
  title: string;
  status: DraftStatus;
  note: string | null;
  reviewed: string | null;
  resultHref: string | null;
  entity: Record<string, unknown>;
  warnings: string[];
  /** Tham chiếu vị trí/công ty mới trong cùng nguồn. */
  refName: string | null;
  refKind: "role" | "company" | null;
  dep: { id: string; title: string; status: DraftStatus } | null;
  diff: DiffRow[] | null;
  preview: DiffRow[];
};

export type SourceView = {
  id: string;
  title: string;
  status: SourceStatus;
  error: string | null;
  inputLabel: string;
  fileName: string | null;
  sourceKindLabel: string | null;
  sourceUrl: string | null;
  rightsConfirmed: boolean;
  rawText: string;
  createdLabel: string;
  createdBy: string | null;
  processedLabel: string | null;
  hint: string[];
  aiNotes: string | null;
  provider: string | null;
  autoPublished: number;
  canRetry: boolean;
};

const TYPE_ICON: Record<KnowledgeEntityType, IconSvgElement> = {
  role: Briefcase01Icon,
  company: Building03Icon,
  criteria: CheckListIcon,
  guideline: Layout01Icon,
};

const DRAFT_STATUS: Record<DraftStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "Chờ duyệt", tone: "warning" },
  APPROVED: { label: "Đã duyệt", tone: "success" },
  REJECTED: { label: "Đã từ chối", tone: "neutral" },
};

const lower = (t: KnowledgeEntityType) => KNOWLEDGE_ENTITY_LABELS[t].toLowerCase();

/* ---------------- So sánh / xem trước ---------------- */

function Chips({ items, tone }: { items: string[]; tone: "add" | "del" | "plain" }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((x, i) => (
        <li
          key={`${x}-${i}`}
          className={cn(
            "max-w-full rounded-xl px-2 py-0.5 text-xs break-words",
            tone === "add" && "bg-success/15 text-success-foreground",
            tone === "del" && "bg-destructive/10 text-destructive line-through decoration-destructive/40",
            tone === "plain" && "bg-muted",
          )}
        >
          {tone === "add" ? "+ " : tone === "del" ? "- " : ""}
          {x}
        </li>
      ))}
    </ul>
  );
}

const empty = <span className="text-muted-foreground italic">(trống)</span>;

/** So sánh từng trường: bản đang có → bản nháp. */
function DiffTable({ rows }: { rows: DiffRow[] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Bản nháp không khác bản đang có.</p>;
  return (
    <div className="flex flex-col divide-y rounded-xl border">
      <div className="hidden grid-cols-[10rem_1fr_1fr] gap-4 bg-muted/50 px-4 py-2 text-xs font-semibold text-muted-foreground md:grid">
        <span>Trường</span>
        <span>Hiện tại</span>
        <span>Bản nháp</span>
      </div>
      {rows.map((r) => (
        <div key={r.key} className="grid gap-2 px-4 py-3 text-sm md:grid-cols-[10rem_1fr_1fr] md:gap-4">
          <span className="text-xs font-semibold text-muted-foreground md:text-sm md:font-normal">{r.label}</span>
          {r.added || r.removed ? (
            <div className="flex flex-col gap-1.5 md:col-span-2">
              {r.removed?.length ? <Chips items={r.removed} tone="del" /> : null}
              {r.added?.length ? <Chips items={r.added} tone="add" /> : null}
            </div>
          ) : (
            <>
              <div className="min-w-0 rounded-lg bg-destructive/5 px-2 py-1 break-words whitespace-pre-line md:bg-transparent md:p-0">
                <span className="mr-1 text-xs text-muted-foreground md:hidden">Hiện tại:</span>
                {r.before || empty}
              </div>
              <div className="min-w-0 rounded-lg bg-success/10 px-2 py-1 break-words whitespace-pre-line md:bg-transparent md:p-0">
                <span className="mr-1 text-xs text-muted-foreground md:hidden">Bản nháp:</span>
                {r.after || empty}
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

/** Xem nhanh nội dung bản nháp tạo mới. */
function Preview({ rows, refName }: { rows: DiffRow[]; refName: string | null }) {
  return (
    <dl className="flex flex-col divide-y">
      {rows.map((r) => (
        <InfoRow key={r.key} label={r.label}>
          {r.key === "target" && refName ? (
            <span>
              {r.after.split(":")[0]}: {refName} <ToneBadge tone="info">Mới trong nguồn này</ToneBadge>
            </span>
          ) : r.added ? (
            <Chips items={r.added} tone="plain" />
          ) : (
            <span className="line-clamp-4 whitespace-pre-line">{r.after}</span>
          )}
        </InfoRow>
      ))}
    </dl>
  );
}

/* ---------------- Sửa bản nháp ---------------- */

type FormState =
  | { type: "role"; v: RoleFormValue }
  | { type: "company"; v: CompanyFormValue }
  | { type: "criteria"; v: CriteriaFormValue }
  | { type: "guideline"; v: GuidelineFormValue };

function initForm(d: DraftView): FormState {
  switch (d.type) {
    case "role":
      return { type: "role", v: roleFormFromData(d.entity) };
    case "company":
      return { type: "company", v: companyFormFromData(d.entity) };
    case "criteria":
      return { type: "criteria", v: criteriaFormFromData(d.entity) };
    case "guideline":
      return { type: "guideline", v: guidelineFormFromData(d.entity) };
  }
}

function formData(f: FormState): Record<string, unknown> {
  switch (f.type) {
    case "role":
      return toRoleData(f.v);
    case "company":
      return toCompanyData(f.v);
    case "criteria":
      return toCriteriaData(f.v);
    case "guideline":
      return toGuidelineData(f.v);
  }
}

function EditDraftDialog({
  draft,
  open,
  onOpenChange,
  options,
  canPublishCompany,
}: {
  draft: DraftView;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  options: KnowledgeOptions;
  canPublishCompany: boolean;
}) {
  const { pending, run } = useAction();
  const [form, setForm] = React.useState<FormState>(() => initForm(draft));
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [attested, setAttested] = React.useState(false);
  React.useEffect(() => {
    if (open) {
      setForm(initForm(draft));
      setErrors({});
      setAttested(false);
    }
  }, [open, draft]);

  const data = formData(form);
  const company = isCompanyContent(draft.type, data);
  const blockers = publishBlockers(draft.type, data);
  const publishLocked = (company && (!canPublishCompany || !attested)) || Object.keys(blockers).length > 0;
  const id = `ed-${draft.id}`;

  const save = async (publish: boolean) => {
    const r = await run(() =>
      approveDraft({ id: draft.id, data, publish, attest: publish && company ? attested : undefined }),
    );
    if (r.ok) onOpenChange(false);
    else setErrors(r.fieldErrors ?? {});
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => !pending && onOpenChange(o)}
      title={`Sửa ${lower(draft.type)}: ${draft.title}`}
      description='"Lưu bản nháp" đưa vào kho tri thức ở trạng thái Bản nháp (chưa hiện qua MCP). "Duyệt & xuất bản" hiện ngay qua MCP.'
      className={draft.type === "criteria" || draft.type === "guideline" ? "sm:max-w-5xl" : "sm:max-w-2xl"}
      footer={
        <>
          <Button variant="ghost" size="lg" onClick={() => onOpenChange(false)} disabled={pending}>
            Huỷ
          </Button>
          <Button variant="outline" size="lg" disabled={pending} onClick={() => save(false)}>
            Lưu bản nháp
          </Button>
          <Button variant="brand" size="lg" disabled={pending || publishLocked} onClick={() => save(true)}>
            <Icon icon={SentIcon} /> {pending ? "Đang lưu..." : "Duyệt & xuất bản"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        {draft.refName && draft.refKind && draft.dep?.status !== "REJECTED" ? (
          <p className="flex items-start gap-2 rounded-2xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
            <Icon icon={InformationCircleIcon} className="mt-0.5 shrink-0" />
            <span>
              Để trống ô {KNOWLEDGE_ENTITY_LABELS[draft.refKind]} để dùng {lower(draft.refKind)} mới &quot;
              {draft.refName}&quot; trong nguồn này (được duyệt kèm).
            </span>
          </p>
        ) : null}
        {form.type === "role" ? (
          <RoleForm
            idPrefix={id}
            value={form.v}
            onChange={(v) => setForm({ type: "role", v })}
            fields={options.fields}
            errors={errors}
          />
        ) : form.type === "company" ? (
          <CompanyForm
            idPrefix={id}
            value={form.v}
            onChange={(v) => setForm({ type: "company", v })}
            fields={options.fields}
            errors={errors}
          />
        ) : form.type === "criteria" ? (
          <CriteriaEditor
            idPrefix={id}
            value={form.v}
            onChange={(v) => setForm({ type: "criteria", v })}
            options={options}
            errors={errors}
          />
        ) : (
          <GuidelineEditor
            idPrefix={id}
            value={form.v}
            onChange={(v) => setForm({ type: "guideline", v })}
            options={options}
            errors={errors}
          />
        )}
        {company ? (
          <CompanyPublishGate
            id={`${id}-attest`}
            canPublish={canPublishCompany}
            attested={attested}
            onAttestedChange={setAttested}
            error={errors.attest}
          />
        ) : null}
        {Object.keys(blockers).length ? (
          <ul
            className="flex flex-col gap-1 rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
            role="alert"
          >
            {Array.from(new Set(Object.values(blockers))).map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}

/* ---------------- Thẻ bản nháp ---------------- */

function DraftCard({
  draft,
  options,
  canPublishCompany,
}: {
  draft: DraftView;
  options: KnowledgeOptions;
  canPublishCompany: boolean;
}) {
  const { pending, run } = useAction();
  const [edit, setEdit] = React.useState(false);
  const [reject, setReject] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [gate, setGate] = React.useState(false);
  const [attested, setAttested] = React.useState(false);
  const [expanded, setExpanded] = React.useState(draft.status === "PENDING");

  const isPending = draft.status === "PENDING";
  const company = isCompanyContent(draft.type, draft.entity);
  const blockers = Array.from(new Set(Object.values(publishBlockers(draft.type, draft.entity))));
  const depRejected = draft.dep?.status === "REJECTED";
  const needsTarget = draft.warnings.some((w) => w.includes("trước khi duyệt"));
  const quickBlocked = depRejected || needsTarget;
  const st = DRAFT_STATUS[draft.status];
  const bodyId = `draft-body-${draft.id}`;

  const approve = (publish: boolean, attest?: boolean) => run(() => approveDraft({ id: draft.id, publish, attest }));

  return (
    <li className={cn("rounded-2xl border bg-card", !isPending && "bg-muted/20")}>
      <div className="flex flex-wrap items-start gap-3 p-4 md:px-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon icon={TYPE_ICON[draft.type]} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <ToneBadge>{KNOWLEDGE_ENTITY_LABELS[draft.type]}</ToneBadge>
            {draft.action === "update" && !draft.targetMissing ? (
              <ToneBadge tone="brand" className="max-w-full">
                <span className="truncate">Cập nhật &quot;{draft.targetName ?? draft.title}&quot;</span>
              </ToneBadge>
            ) : (
              <ToneBadge tone="info">Tạo mới</ToneBadge>
            )}
            {!isPending ? <ToneBadge tone={st.tone}>{st.label}</ToneBadge> : null}
          </div>
          <h3 className="font-semibold break-words">{draft.title}</h3>
          {draft.reviewed ? <p className="text-xs text-muted-foreground">{draft.reviewed}</p> : null}
          {draft.status === "REJECTED" && draft.note ? (
            <p className="text-xs text-muted-foreground">Lý do: {draft.note}</p>
          ) : null}
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={() => setExpanded((x) => !x)}
        >
          <Icon icon={expanded ? ArrowUp01Icon : ArrowDown01Icon} />
          {expanded ? "Thu gọn" : draft.diff ? `Xem thay đổi (${draft.diff.length})` : "Xem nội dung"}
        </Button>
      </div>

      {isPending && (draft.warnings.length || draft.targetMissing || draft.refName || blockers.length) ? (
        <ul className="flex flex-col gap-1.5 px-4 pb-3 text-sm md:px-5">
          {draft.targetMissing ? (
            <li className="flex items-start gap-2 text-warning-foreground">
              <Icon icon={Alert02Icon} className="mt-0.5 shrink-0" />
              Bản đang có đã bị xoá - duyệt sẽ tạo mới.
            </li>
          ) : null}
          {draft.refName && draft.refKind ? (
            <li className={cn("flex items-start gap-2", depRejected ? "text-destructive" : "text-muted-foreground")}>
              <Icon icon={depRejected ? Alert02Icon : InformationCircleIcon} className="mt-0.5 shrink-0" />
              {depRejected
                ? `${KNOWLEDGE_ENTITY_LABELS[draft.refKind]} "${draft.refName}" đã bị từ chối - bạn bấm Sửa và chọn ${lower(draft.refKind)} có sẵn.`
                : draft.dep?.status === "APPROVED"
                  ? `Áp dụng cho ${lower(draft.refKind)} "${draft.refName}" (đã duyệt).`
                  : draft.refKind === "company"
                    ? `Áp dụng cho công ty mới "${draft.refName}" trong nguồn này - công ty được lưu kèm ở dạng bản nháp, bạn xuất bản công ty riêng.`
                    : `Áp dụng cho vị trí mới "${draft.refName}" trong nguồn này - vị trí được duyệt kèm.`}
            </li>
          ) : null}
          {draft.warnings.map((w) => (
            <li key={w} className="flex items-start gap-2 text-warning-foreground">
              <Icon icon={Alert02Icon} className="mt-0.5 shrink-0" />
              {w}
            </li>
          ))}
          {blockers.map((m) => (
            <li key={m} className="flex items-start gap-2 text-destructive">
              <Icon icon={Alert02Icon} className="mt-0.5 shrink-0" />
              {m}
            </li>
          ))}
        </ul>
      ) : null}

      {expanded ? (
        <div id={bodyId} className="border-t px-4 py-4 md:px-5">
          {draft.diff ? <DiffTable rows={draft.diff} /> : <Preview rows={draft.preview} refName={draft.refName} />}
        </div>
      ) : null}

      {isPending ? (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t px-4 py-3 md:px-5">
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => setReject(true)}>
            <Icon icon={Cancel01Icon} /> Từ chối
          </Button>
          <Button variant="outline" size="sm" disabled={pending} onClick={() => setEdit(true)}>
            <Icon icon={Edit02Icon} /> Sửa
          </Button>
          <Button variant="outline" size="sm" disabled={pending || quickBlocked} onClick={() => approve(false)}>
            Lưu bản nháp
          </Button>
          <Button
            size="sm"
            disabled={pending || quickBlocked || blockers.length > 0}
            onClick={() => (company ? setGate(true) : approve(true))}
          >
            <Icon icon={SentIcon} /> Duyệt & xuất bản
          </Button>
        </div>
      ) : draft.resultHref ? (
        <div className="flex justify-end border-t px-4 py-3 md:px-5">
          <Button asChild variant="ghost" size="sm">
            <Link prefetch={false} href={draft.resultHref}>
              <Icon icon={LinkSquare02Icon} /> Mở trong kho tri thức
            </Link>
          </Button>
        </div>
      ) : null}

      {isPending ? (
        <>
          <EditDraftDialog
            draft={draft}
            open={edit}
            onOpenChange={setEdit}
            options={options}
            canPublishCompany={canPublishCompany}
          />
          <ResponsiveDialog
            open={reject}
            onOpenChange={(o) => {
              setReject(o);
              if (!o) setNote("");
            }}
            title={`Từ chối "${draft.title}"?`}
            description="Bản nháp được giữ lại trong lịch sử nguồn, không đưa vào kho tri thức."
            footer={
              <>
                <Button variant="outline" size="lg" onClick={() => setReject(false)} disabled={pending}>
                  Huỷ
                </Button>
                <Button
                  variant="destructive"
                  size="lg"
                  disabled={pending}
                  onClick={async () => {
                    const r = await run(() => rejectDraft({ id: draft.id, note: note.trim() || undefined }));
                    if (r.ok) setReject(false);
                  }}
                >
                  <Icon icon={Cancel01Icon} /> Từ chối
                </Button>
              </>
            }
          >
            <div className="pb-2">
              <Field
                id={`rj-${draft.id}`}
                label="Lý do (tuỳ chọn)"
                hint="Giúp người khác hiểu vì sao bản nháp không được dùng."
              >
                <Textarea
                  id={`rj-${draft.id}`}
                  value={note}
                  maxLength={300}
                  rows={3}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="VD: Nguồn không đáng tin cậy, thông tin đã cũ..."
                />
              </Field>
            </div>
          </ResponsiveDialog>
          <ResponsiveDialog
            open={gate}
            onOpenChange={(o) => {
              setGate(o);
              if (!o) setAttested(false);
            }}
            title="Xuất bản thông tin về công ty"
            description="Nội dung về công ty hiện qua MCP cho mọi người dùng. Bạn rà soát kỹ trước khi xuất bản."
            footer={
              <>
                <Button variant="outline" size="lg" onClick={() => setGate(false)} disabled={pending}>
                  Huỷ
                </Button>
                <Button
                  variant="brand"
                  size="lg"
                  disabled={pending || !canPublishCompany || !attested}
                  onClick={async () => {
                    const r = await approve(true, true);
                    if (r.ok) setGate(false);
                  }}
                >
                  <Icon icon={SentIcon} /> Duyệt & xuất bản
                </Button>
              </>
            }
          >
            <div className="pb-2">
              <CompanyPublishGate
                id={`gate-${draft.id}`}
                canPublish={canPublishCompany}
                attested={attested}
                onAttestedChange={setAttested}
              />
            </div>
          </ResponsiveDialog>
        </>
      ) : null}
    </li>
  );
}

/* ---------------- Văn bản nguồn ---------------- */

function SourcePanel({ source }: { source: SourceView }) {
  const [full, setFull] = React.useState(false);
  const long = source.rawText.length > 1200;
  return (
    <Panel title="Nguồn" description="Văn bản đã che thông tin liên hệ - đúng như nội dung đã gửi AI.">
      <dl className="-mt-2 flex flex-col divide-y">
        <InfoRow label="Cách nhập">{[source.inputLabel, source.fileName].filter(Boolean).join(" · ")}</InfoRow>
        <InfoRow label="Loại nguồn">{source.sourceKindLabel ?? "-"}</InfoRow>
        <InfoRow label="Link nguồn">
          {source.sourceUrl ? (
            <a
              href={source.sourceUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="font-mono text-xs break-all text-primary underline-offset-4 hover:underline"
            >
              {source.sourceUrl}
            </a>
          ) : (
            "-"
          )}
        </InfoRow>
        <InfoRow label="Quyền sử dụng">
          {source.rightsConfirmed ? (
            <ToneBadge tone="success">
              <Icon icon={Tick02Icon} size={12} /> Người nhập đã xác nhận
            </ToneBadge>
          ) : (
            <ToneBadge tone="warning">Chưa xác nhận</ToneBadge>
          )}
        </InfoRow>
        {source.hint.length ? (
          <InfoRow label="Gợi ý cho AI">
            <ul className="flex flex-col gap-0.5">
              {source.hint.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </InfoRow>
        ) : null}
        <InfoRow label="Nhập lúc">{[source.createdLabel, source.createdBy].filter(Boolean).join(" · ")}</InfoRow>
        {source.processedLabel ? (
          <InfoRow label="AI xử lý">{[source.processedLabel, source.provider].filter(Boolean).join(" · ")}</InfoRow>
        ) : null}
        {source.aiNotes ? <InfoRow label="Ghi chú của AI">{source.aiNotes}</InfoRow> : null}
      </dl>
      <div className="mt-4 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted-foreground">
            Văn bản · {formatNumber(source.rawText.length)} ký tự
          </span>
          {long ? (
            <Button variant="ghost" size="sm" aria-expanded={full} onClick={() => setFull((x) => !x)}>
              <Icon icon={full ? ArrowUp01Icon : ArrowDown01Icon} /> {full ? "Thu gọn" : "Xem toàn bộ"}
            </Button>
          ) : null}
        </div>
        {source.rawText ? (
          <pre
            className={cn(
              "overflow-auto rounded-xl border bg-muted/40 p-3 font-sans text-xs leading-relaxed whitespace-pre-wrap",
              full ? "max-h-[70svh]" : "max-h-64",
            )}
            tabIndex={0}
            aria-label="Văn bản nguồn"
          >
            {source.rawText}
          </pre>
        ) : (
          <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
            Văn bản nguồn đã được xoá theo thời hạn lưu trữ (90 ngày sau khi xử lý).
          </p>
        )}
      </div>
    </Panel>
  );
}

/* ---------------- Duyệt tất cả ---------------- */

function ApproveAllDialog({
  open,
  onOpenChange,
  sourceId,
  pendingCount,
  companyCount,
  canPublishCompany,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  sourceId: string;
  pendingCount: number;
  companyCount: number;
  canPublishCompany: boolean;
}) {
  const { pending, run } = useAction();
  const [attested, setAttested] = React.useState(false);
  const [failed, setFailed] = React.useState<Array<{ id: string; title: string; error: string }>>([]);
  React.useEffect(() => {
    if (open) {
      setAttested(false);
      setFailed([]);
    }
  }, [open]);

  const go = async (publish: boolean) => {
    const r = await run(
      () => approveAll({ sourceId, publish, attest: publish && companyCount ? attested : undefined }),
      {
        success: "Đã duyệt.",
      },
    );
    if (!r.ok) return;
    if (r.data.failed.length) setFailed(r.data.failed);
    else onOpenChange(false);
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => !pending && onOpenChange(o)}
      title={`Duyệt ${formatNumber(pendingCount)} bản nháp`}
      description="Duyệt theo thứ tự: vị trí, công ty trước, rồi tiêu chí và bố cục CV. Bản nháp còn thiếu thông tin được bỏ qua để bạn sửa."
      footer={
        failed.length ? (
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        ) : (
          <>
            <Button variant="ghost" size="lg" onClick={() => onOpenChange(false)} disabled={pending}>
              Huỷ
            </Button>
            <Button variant="outline" size="lg" disabled={pending} onClick={() => go(false)}>
              Lưu tất cả thành bản nháp
            </Button>
            <Button variant="brand" size="lg" disabled={pending} onClick={() => go(true)}>
              <Icon icon={SentIcon} /> {pending ? "Đang duyệt..." : "Duyệt & xuất bản tất cả"}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        {failed.length ? (
          <div className="flex flex-col gap-2" role="alert">
            <p className="text-sm font-semibold">{formatNumber(failed.length)} bản nháp cần bạn sửa trước khi duyệt:</p>
            <ul className="flex flex-col gap-2">
              {failed.map((f) => (
                <li key={f.id} className="rounded-xl bg-destructive/10 px-3 py-2 text-sm">
                  <span className="font-semibold">{f.title}</span>
                  <span className="block text-destructive">{f.error}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : companyCount ? (
          <>
            <p className="text-sm text-muted-foreground">
              Có {formatNumber(companyCount)} bản nháp về công ty.{" "}
              {canPublishCompany
                ? "Tích ô xác nhận để xuất bản kèm; nếu không, chúng được lưu ở dạng bản nháp."
                : "Chúng được lưu ở dạng bản nháp để người có quyền rà soát."}
            </p>
            {canPublishCompany ? (
              <CompanyPublishGate id="all-attest" canPublish attested={attested} onAttestedChange={setAttested} />
            ) : null}
          </>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}

/* ---------------- Trang ---------------- */

export function ReviewClient({
  source,
  drafts,
  options,
  canPublishCompany,
}: {
  source: SourceView;
  drafts: DraftView[];
  options: KnowledgeOptions;
  canPublishCompany: boolean;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [all, setAll] = React.useState(false);
  const [del, setDel] = React.useState(false);
  const [retry, setRetry] = React.useState(false);
  const pendingDrafts = drafts.filter((d) => d.status === "PENDING");
  const reviewed = drafts.filter((d) => d.status !== "PENDING");
  const companyCount = pendingDrafts.filter((d) => isCompanyContent(d.type, d.entity)).length;
  const busy = source.status === "PENDING" || source.status === "PROCESSING";

  const doRetry = () => run(() => retrySource({ id: source.id }));

  return (
    <>
      <AutoRefresh active={busy} />
      <PageHeader
        title={source.title}
        description="Xem từng bản nháp AI tạo, sửa nếu cần rồi duyệt vào kho tri thức."
        more={
          <MoreMenu
            items={[
              { label: "Về danh sách nguồn", icon: ArrowLeft01Icon, href: "/admin/tri-thuc/nhap-lieu" },
              {
                label: "Chạy lại",
                icon: RepeatIcon,
                disabled: !source.canRetry || pending,
                onSelect: () => (pendingDrafts.length ? setRetry(true) : void doRetry()),
              },
              "separator",
              { label: "Xoá nguồn", icon: Delete02Icon, destructive: true, onSelect: () => setDel(true) },
            ]}
          />
        }
        action={
          pendingDrafts.length ? (
            <Button variant="brand" size="lg" onClick={() => setAll(true)}>
              <Icon icon={Tick02Icon} /> Duyệt tất cả ({formatNumber(pendingDrafts.length)})
            </Button>
          ) : undefined
        }
      >
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <SourceStatusBadge status={source.status} pending={pendingDrafts.length} />
          <span>
            {formatNumber(pendingDrafts.length)} chờ duyệt · {formatNumber(reviewed.length)} đã xử lý
          </span>
          {source.autoPublished ? <span>· {formatNumber(source.autoPublished)} bản tự xuất bản</span> : null}
        </div>
      </PageHeader>

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
          {busy ? (
            <Panel>
              <div className="flex items-center gap-3 text-sm" role="status" aria-live="polite">
                <Icon icon={Loading03Icon} className="animate-spin text-primary motion-reduce:animate-none" />
                <span>
                  {source.status === "PENDING"
                    ? "Nguồn đang chờ đến lượt xử lý."
                    : "AI đang đọc nguồn và tạo bản nháp."}{" "}
                  Trang tự cập nhật khi xong.
                </span>
              </div>
            </Panel>
          ) : null}

          {source.status === "FAILED" ? (
            <section className="rounded-2xl border bg-card">
              <ErrorState
                title="AI chưa xử lý được nguồn này"
                description={source.error ?? "Có lỗi khi xử lý nguồn. Bạn thử chạy lại."}
                action={
                  <Button
                    variant="outline"
                    size="lg"
                    disabled={pending || !source.canRetry}
                    onClick={() => void doRetry()}
                  >
                    <Icon icon={RepeatIcon} /> Chạy lại
                  </Button>
                }
              />
            </section>
          ) : null}

          {source.status === "DONE" && drafts.length === 0 ? (
            <section className="rounded-2xl border bg-card">
              <EmptyState
                icon={CheckListIcon}
                title="AI không tìm thấy tri thức phù hợp trong nguồn"
                description={
                  source.aiNotes ??
                  "Nguồn có thể quá ngắn hoặc không nói về yêu cầu tuyển dụng. Bạn thêm gợi ý rồi chạy lại, hoặc dùng nguồn khác."
                }
                action={
                  <Button
                    variant="outline"
                    size="lg"
                    disabled={pending || !source.canRetry}
                    onClick={() => void doRetry()}
                  >
                    <Icon icon={RepeatIcon} /> Chạy lại
                  </Button>
                }
              />
            </section>
          ) : null}

          {pendingDrafts.length ? (
            <section aria-labelledby="pending-title" className="flex flex-col gap-3">
              <h2 id="pending-title" className="px-1 text-base font-semibold">
                Chờ duyệt ({formatNumber(pendingDrafts.length)})
              </h2>
              <ul className="flex flex-col gap-3">
                {pendingDrafts.map((d) => (
                  <DraftCard key={d.id} draft={d} options={options} canPublishCompany={canPublishCompany} />
                ))}
              </ul>
            </section>
          ) : source.status === "DONE" && drafts.length ? (
            <p
              className="flex items-center gap-2 rounded-2xl bg-success/10 px-4 py-3 text-sm text-success-foreground"
              role="status"
            >
              <Icon icon={Tick02Icon} /> Đã xử lý hết bản nháp của nguồn này.
            </p>
          ) : null}

          {reviewed.length ? (
            <section aria-labelledby="reviewed-title" className="flex flex-col gap-3">
              <h2 id="reviewed-title" className="px-1 text-base font-semibold text-muted-foreground">
                Đã xử lý ({formatNumber(reviewed.length)})
              </h2>
              <ul className="flex flex-col gap-3">
                {reviewed.map((d) => (
                  <DraftCard key={d.id} draft={d} options={options} canPublishCompany={canPublishCompany} />
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4 xl:sticky xl:top-20">
          <SourcePanel source={source} />
        </div>
      </div>

      <ApproveAllDialog
        open={all}
        onOpenChange={setAll}
        sourceId={source.id}
        pendingCount={pendingDrafts.length}
        companyCount={companyCount}
        canPublishCompany={canPublishCompany}
      />
      <ConfirmDialog
        open={retry}
        onOpenChange={setRetry}
        destructive={false}
        title="Chạy lại nguồn này?"
        description={`${formatNumber(pendingDrafts.length)} bản nháp chưa duyệt sẽ được thay bằng kết quả mới. Bản nháp đã duyệt hoặc từ chối được giữ.`}
        confirmLabel="Chạy lại"
        onConfirm={async () => (await doRetry()).ok}
      />
      <ConfirmDialog
        open={del}
        onOpenChange={setDel}
        title={`Xoá nguồn "${source.title}"?`}
        description={
          pendingDrafts.length
            ? `${formatNumber(pendingDrafts.length)} bản nháp chưa duyệt sẽ bị xoá theo. Mục đã duyệt vào kho tri thức vẫn được giữ.`
            : "Văn bản nguồn và lịch sử bản nháp bị xoá. Mục đã duyệt vào kho tri thức vẫn được giữ."
        }
        confirmLabel="Xoá nguồn"
        onConfirm={async () => {
          const r = await run(() => deleteSource({ id: source.id }), { refresh: false });
          if (r.ok) router.push("/admin/tri-thuc/nhap-lieu");
          return r.ok;
        }}
      />
    </>
  );
}
