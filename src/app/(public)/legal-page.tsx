import Link from "next/link";
import { notFound } from "next/navigation";
import type { LegalType } from "@prisma/client";
import { Markdown } from "@/components/markdown";
import { getPublishedDoc, LEGAL_META } from "@/server/legal";
import { interpolateLegal } from "@/server/settings";
import { formatDate } from "@/lib/format";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";

export async function legalMetadata(type: LegalType) {
  return { title: LEGAL_META[type].title };
}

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
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-5 pt-10">
        <article className="flex flex-col gap-3 rounded-2xl border bg-card p-6 md:p-10">
          <h1 className="text-2xl font-semibold tracking-tight">{LEGAL_META[type].title}</h1>
          <p className="text-[15px] text-muted-foreground">
            Bạn đang xem bản giao diện thử nghiệm. Nội dung văn bản này sẽ hiển thị khi hệ thống kết nối cơ sở dữ liệu.
          </p>
        </article>
        {children}
      </div>
    );
  }
  const doc = version
    ? await db.legalDocument.findFirst({ where: { type, version, status: { in: ["PUBLISHED", "ARCHIVED"] } } })
    : await getPublishedDoc(type);
  if (!doc) notFound();
  const content = await interpolateLegal(doc.content.replace(/^---[\s\S]*?---\s*/, ""), {
    "doc.version": doc.version,
    "doc.effectiveAt": formatDate(doc.effectiveAt ?? doc.publishedAt),
  });
  const history = await db.legalDocument.findMany({
    where: { type, status: { in: ["PUBLISHED", "ARCHIVED"] } },
    orderBy: { publishedAt: "desc" },
    select: { version: true, publishedAt: true, status: true },
  });
  const meta = LEGAL_META[type];
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-5 pt-10">
      {version ? (
        <p className="rounded-2xl bg-warning/15 px-4 py-3 text-sm text-warning-foreground">
          Bạn đang xem phiên bản cũ {doc.version}.{" "}
          <Link href={meta.path} className="font-semibold underline">
            Xem phiên bản hiện hành
          </Link>
        </p>
      ) : null}
      <article className="rounded-2xl border bg-card p-6 md:p-10">
        <Markdown content={content} />
      </article>
      {children}
      {history.length > 1 ? (
        <section className="rounded-2xl border bg-card p-5 text-sm">
          <p className="mb-2 font-semibold">Lịch sử phiên bản</p>
          <ul className="flex flex-col gap-1">
            {history.map((h) => (
              <li key={h.version}>
                <Link href={`${meta.path}?phien-ban=${encodeURIComponent(h.version)}`} className="text-primary">
                  Phiên bản {h.version}
                </Link>{" "}
                <span className="text-muted-foreground">· công bố {formatDate(h.publishedAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
