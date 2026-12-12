import { notFound } from "next/navigation";
import type { LegalType } from "@prisma/client";
import { LegalHeader, LegalView } from "@/components/legal/legal-view";
import { getPublishedDoc, LEGAL_META } from "@/server/legal";
import { getSetting, interpolateLegal } from "@/server/settings";
import { formatDate } from "@/lib/format";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";

export async function legalMetadata(type: LegalType) {
  return { title: LEGAL_META[type].title, description: LEGAL_META[type].description };
}

/** Nạp văn bản pháp lý từ DB (văn bản do admin quản lý) rồi giao cho `LegalView` hiển thị. */
export async function LegalPage({
  type,
  version,
  children,
}: {
  type: LegalType;
  version?: string;
  children?: React.ReactNode;
}) {
  // Chế độ xem giao diện (chưa có cơ sở dữ liệu): văn bản chính sách nằm trong DB nên chỉ hiện lời báo
  if (!hasDatabase()) {
    return (
      <>
        <LegalHeader type={type} />
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pt-8 pb-10">
          <p className="rounded-2xl border bg-card p-6 text-[15px] text-muted-foreground">
            Bạn đang xem bản giao diện thử nghiệm. Nội dung văn bản này sẽ hiển thị khi hệ thống kết nối cơ sở dữ liệu.
          </p>
          {children}
        </div>
      </>
    );
  }
  const doc = version
    ? await db.legalDocument.findFirst({ where: { type, version, status: { in: ["PUBLISHED", "ARCHIVED"] } } })
    : await getPublishedDoc(type);
  if (!doc) notFound();
  const [content, history, company] = await Promise.all([
    interpolateLegal(doc.content.replace(/^---[\s\S]*?---\s*/, ""), {
      "doc.version": doc.version,
      "doc.effectiveAt": formatDate(doc.effectiveAt ?? doc.publishedAt),
    }),
    db.legalDocument.findMany({
      where: { type, status: { in: ["PUBLISHED", "ARCHIVED"] } },
      orderBy: { publishedAt: "desc" },
      select: { version: true, publishedAt: true },
    }),
    getSetting("company"),
  ]);
  return (
    <LegalView
      type={type}
      content={content}
      doc={doc}
      history={history}
      contactEmail={type === "PRIVACY" ? company.dpoEmail : company.email}
      viewingOld={Boolean(version)}
    >
      {children}
    </LegalView>
  );
}
