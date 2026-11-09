import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatDateTime, formatRelative } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { KNOWLEDGE_ENTITY_TYPES, type KnowledgeEntityType } from "@/server/knowledge/schema";
import { readEntityForEdit } from "@/server/knowledge/write";
import { EXTRACT_STALE_MS, parseHint } from "@/server/knowledge/ingest";
import {
  SOURCE_INPUT_LABELS,
  SOURCE_KIND_LABELS,
  diffEntity,
  parseDraftPayload,
  previewEntity,
  sortForApproval,
  type NameLookup,
  type SourceInput,
  type SourceKind,
} from "@/server/knowledge/ingest-match";
import { loadKnowledgeOptions, updaterNames } from "../../_lib/queries";
import { ReviewClient, type DraftView, type SourceView } from "./review-client";

export const metadata = { title: "Duyệt bản nháp tri thức" };
export const dynamic = "force-dynamic";

const isType = (s: string): s is KnowledgeEntityType => (KNOWLEDGE_ENTITY_TYPES as readonly string[]).includes(s);

function resultHref(type: KnowledgeEntityType, id: string, title: string): string {
  if (type === "criteria") return `/admin/tri-thuc/tieu-chi/${id}`;
  if (type === "guideline") return `/admin/tri-thuc/bo-cuc/${id}`;
  return `/admin/tri-thuc?tab=${type === "role" ? "vi-tri" : "cong-ty"}&q=${encodeURIComponent(title.slice(0, 80))}`;
}

const entityName = (type: KnowledgeEntityType, d: Record<string, unknown>) =>
  String((type === "role" || type === "company" ? d.name : d.title) ?? "");

export default async function SourceReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireAdmin("knowledge.manage");
  const { id } = await params;
  const [source, drafts, options] = await Promise.all([
    db.knowledgeSource.findUnique({ where: { id } }),
    db.knowledgeDraft.findMany({ where: { sourceId: id }, orderBy: { createdAt: "asc" } }),
    loadKnowledgeOptions(),
  ]);
  if (!source) notFound();

  const now = new Date();
  const fieldName = new Map(options.fields.map((f) => [f.id, f.name]));
  const roleName = new Map(options.roles.map((r) => [r.id, r.name]));
  const companyName = new Map(options.companies.map((c) => [c.id, c.name]));
  const provinceName = new Map(options.provinces.map((p) => [p.id, p.name]));
  const gone = "(không còn trong danh sách)";
  const names: NameLookup = {
    field: (x) => fieldName.get(x) ?? gone,
    role: (x) => roleName.get(x) ?? gone,
    company: (x) => companyName.get(x) ?? gone,
    province: (x) => provinceName.get(x) ?? gone,
  };
  const people = await updaterNames([source.createdBy, ...drafts.map((d) => d.reviewedBy)]);
  const hint = parseHint(source.hint);
  const keyed = drafts.map((d) => ({ d, payload: parseDraftPayload(d.data) }));

  const views: DraftView[] = await Promise.all(
    sortForApproval(keyed.map((k) => ({ ...k, entityType: k.d.entityType }))).flatMap(({ d, payload }) => {
      if (!isType(d.entityType)) return [];
      const type = d.entityType;
      return [
        (async (): Promise<DraftView> => {
          let current: Record<string, unknown> | null = null;
          if (d.status === "PENDING" && d.action === "update" && d.targetId) {
            current = await readEntityForEdit(type, d.targetId).then(
              (x) => x as Record<string, unknown>,
              () => null,
            );
          }
          const depKey = payload.refs?.role ?? payload.refs?.company;
          const dep = depKey ? keyed.find((k) => k.payload.key === depKey) : undefined;
          return {
            id: d.id,
            type,
            action: d.action === "update" ? "update" : "create",
            targetName: current ? entityName(type, current) : null,
            targetMissing: d.action === "update" && d.status === "PENDING" && !current,
            title: d.title,
            status: d.status,
            note: d.note,
            // PENDING có reviewedAt = đang được giữ chỗ duyệt, chưa phải đã duyệt
            reviewed:
              d.reviewedAt && d.status !== "PENDING"
                ? [formatRelative(d.reviewedAt, now), d.reviewedBy ? people.get(d.reviewedBy) : null]
                    .filter(Boolean)
                    .join(" · ")
                : null,
            resultHref: d.status === "APPROVED" && d.resultId ? resultHref(type, d.resultId, d.title) : null,
            entity: payload.entity,
            warnings: d.status === "PENDING" ? (payload.warnings ?? []) : [],
            refName: payload.refNames?.role ?? payload.refNames?.company ?? null,
            refKind: payload.refs?.role ? "role" : payload.refs?.company ? "company" : null,
            companyRef: Boolean(payload.refs?.company),
            dep: dep ? { id: dep.d.id, title: dep.d.title, status: dep.d.status } : null,
            diff: current ? diffEntity(type, current, payload.entity, names) : null,
            preview: previewEntity(type, payload.entity, names),
          };
        })(),
      ];
    }),
  );

  const since = (source.processedAt ?? source.createdAt).getTime();
  const busy = source.status === "PENDING" || source.status === "PROCESSING";
  const view: SourceView = {
    id: source.id,
    title: source.title,
    status: source.status,
    error: source.error,
    inputLabel: SOURCE_INPUT_LABELS[source.kind as SourceInput] ?? source.kind,
    fileName: source.fileName,
    sourceKindLabel: source.sourceKind
      ? (SOURCE_KIND_LABELS[source.sourceKind as SourceKind] ?? source.sourceKind)
      : null,
    sourceUrl: source.sourceUrl,
    rightsConfirmed: source.rightsConfirmed,
    rawText: source.rawText,
    createdLabel: formatDateTime(source.createdAt),
    createdBy: source.createdBy ? (people.get(source.createdBy) ?? null) : null,
    processedLabel: source.processedAt ? formatDateTime(source.processedAt) : null,
    hint: [
      hint.fieldId ? `Ngành: ${names.field(hint.fieldId)}` : null,
      hint.roleId ? `Vị trí: ${names.role(hint.roleId)}` : null,
      hint.companyId ? `Công ty: ${names.company(hint.companyId)}` : null,
      hint.provinceId ? `Nơi làm việc: ${provinceName.get(hint.provinceId) ?? gone}` : null,
      hint.note ? `Ghi chú: ${hint.note}` : null,
    ].filter((x): x is string => Boolean(x)),
    aiNotes: hint.result?.notes || null,
    provider: hint.result?.provider || null,
    autoPublished: hint.result?.autoPublished ?? 0,
    canRetry: !busy || now.getTime() - since > EXTRACT_STALE_MS,
  };

  return (
    <ReviewClient
      key={source.id}
      source={view}
      drafts={views}
      options={options}
      canPublishCompany={can(viewer.admin.role, "knowledge.publishCompany")}
    />
  );
}
