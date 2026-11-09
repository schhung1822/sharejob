import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { addDays, formatRelative } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { getSetting } from "@/server/settings";
import { EXTRACT_STALE_MS } from "@/server/knowledge/ingest";
import {
  SOURCE_INPUT_LABELS,
  SOURCE_KIND_LABELS,
  type SourceInput,
  type SourceKind,
} from "@/server/knowledge/ingest-match";
import { parsePage } from "../../_components/ui";
import { loadKnowledgeOptions, updaterNames } from "../_lib/queries";
import { SourcesClient, type SourceRow } from "./sources-client";

export const metadata = { title: "Nhập liệu bằng AI" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

const FILTERS: Record<string, Prisma.KnowledgeSourceWhereInput> = {
  "cho-duyet": { status: "DONE", drafts: { some: { status: "PENDING" } } },
  "dang-xu-ly": { status: { in: ["PENDING", "PROCESSING"] } },
  loi: { status: "FAILED" },
};

export default async function IngestPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const viewer = await requireAdmin("knowledge.manage");
  const sp = await searchParams;
  const filter = sp.trang_thai && FILTERS[sp.trang_thai] ? sp.trang_thai : "";
  const where = filter ? FILTERS[filter] : {};
  const page = parsePage(sp.page);
  const now = new Date();

  const [sources, total, pendingDrafts, busy, failed, approved30, cfg, options] = await Promise.all([
    db.knowledgeSource.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        title: true,
        kind: true,
        sourceKind: true,
        fileName: true,
        status: true,
        error: true,
        createdAt: true,
        processedAt: true,
        createdBy: true,
      },
    }),
    db.knowledgeSource.count({ where }),
    db.knowledgeDraft.count({ where: { status: "PENDING" } }),
    db.knowledgeSource.count({ where: { status: { in: ["PENDING", "PROCESSING"] } } }),
    db.knowledgeSource.count({ where: { status: "FAILED" } }),
    db.knowledgeDraft.count({ where: { status: "APPROVED", reviewedAt: { gte: addDays(now, -30) } } }),
    getSetting("knowledge"),
    loadKnowledgeOptions(),
  ]);

  const ids = sources.map((s) => s.id);
  const [counts, names] = await Promise.all([
    ids.length
      ? db.knowledgeDraft.groupBy({ by: ["sourceId", "status"], where: { sourceId: { in: ids } }, _count: true })
      : Promise.resolve([]),
    updaterNames(sources.map((s) => s.createdBy)),
  ]);
  const count = (id: string, status: string) =>
    counts.find((c) => c.sourceId === id && c.status === status)?._count ?? 0;

  const rows: SourceRow[] = sources.map((s) => {
    const since = (s.processedAt ?? s.createdAt).getTime();
    const busyNow = s.status === "PENDING" || s.status === "PROCESSING";
    return {
      id: s.id,
      title: s.title,
      meta: [
        SOURCE_INPUT_LABELS[s.kind as SourceInput] ?? s.kind,
        s.sourceKind ? (SOURCE_KIND_LABELS[s.sourceKind as SourceKind] ?? s.sourceKind) : null,
        s.fileName,
      ]
        .filter(Boolean)
        .join(" · "),
      status: s.status,
      error: s.error,
      pending: count(s.id, "PENDING"),
      approved: count(s.id, "APPROVED"),
      rejected: count(s.id, "REJECTED"),
      createdLabel: formatRelative(s.createdAt, now),
      createdBy: s.createdBy ? (names.get(s.createdBy) ?? null) : null,
      canRetry: !busyNow || now.getTime() - since > EXTRACT_STALE_MS,
    };
  });

  return (
    <SourcesClient
      rows={rows}
      total={total}
      page={page}
      pageSize={PAGE_SIZE}
      filter={filter}
      kpi={{ pendingDrafts, busy, failed, approved30 }}
      options={{
        fields: options.fields,
        roles: options.roles,
        companies: options.companies,
        provinces: options.provinces,
      }}
      maxChars={cfg.maxRawChars}
      autoPublish={cfg.autoPublish}
      canEditPrompt={can(viewer.admin.role, "ai.config")}
      anyBusy={busy > 0}
      autoOpen={sp.moi === "1"}
    />
  );
}
