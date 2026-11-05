import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/server/auth/session";
import { LEGAL_META } from "@/server/legal";
import { interpolateLegal } from "@/server/settings";
import { formatDate } from "@/lib/format";
import { PageHeader, Panel } from "@/components/page";
import { Markdown } from "@/components/markdown";
import { ToneBadge } from "../../_components/ui";
import { LegalEditor } from "../legal-client";

export const metadata = { title: "Sửa chính sách" };
export const dynamic = "force-dynamic";

export default async function LegalDocPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("legal.manage");
  const { id } = await params;
  const doc = await db.legalDocument.findUnique({ where: { id } });
  if (!doc) notFound();
  const meta = LEGAL_META[doc.type];

  if (doc.status !== "DRAFT") {
    const content = await interpolateLegal(doc.content, {
      "doc.version": doc.version,
      "doc.effectiveAt": formatDate(doc.effectiveAt ?? doc.publishedAt),
    });
    return (
      <>
        <PageHeader
          title={`${meta.title} · ${doc.version}`}
          description={`Công bố ${formatDate(doc.publishedAt)}. Bản đã công bố không sửa được - tạo bản nháp mới để thay đổi.`}
        >
          <div className="flex gap-2 pt-1">
            <ToneBadge tone={doc.status === "PUBLISHED" ? "success" : "neutral"}>
              {doc.status === "PUBLISHED" ? "Đang áp dụng" : "Lưu trữ"}
            </ToneBadge>
            {doc.material ? <ToneBadge tone="brand">Trọng yếu</ToneBadge> : null}
            <span className="font-mono text-xs text-muted-foreground">SHA-256 {doc.contentHash.slice(0, 16)}…</span>
          </div>
        </PageHeader>
        {doc.summary ? (
          <p className="rounded-2xl border bg-card px-5 py-3 text-sm">Tóm tắt thay đổi: {doc.summary}</p>
        ) : null}
        <Panel>
          <Markdown content={content} />
        </Panel>
      </>
    );
  }

  return (
    <LegalEditor
      doc={{
        id: doc.id,
        type: doc.type,
        typeTitle: meta.title,
        version: doc.version,
        title: doc.title,
        content: doc.content,
        summary: doc.summary ?? "",
        material: doc.material,
        effectiveAt: doc.effectiveAt ? doc.effectiveAt.toISOString().slice(0, 10) : "",
      }}
    />
  );
}
