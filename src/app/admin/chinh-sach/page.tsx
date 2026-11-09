import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/server/auth/session";
import { LEGAL_META } from "@/server/legal";
import { PageHeader } from "@/components/page";
import { formatDate, formatNumber } from "@/lib/format";
import { ToneBadge } from "../_components/ui";
import { NewDraftButton } from "./legal-client";

export const metadata = { title: "Chính sách" };
export const dynamic = "force-dynamic";

const TYPES = ["TERMS", "PRIVACY", "COOKIE", "AI_NOTICE", "MARKETING"] as const;

export default async function LegalAdminPage() {
  await requireAdmin("legal.manage");
  const docs = await db.legalDocument.findMany({ orderBy: [{ createdAt: "desc" }] });
  const consentCounts = await db.consentRecord.groupBy({
    by: ["type", "documentVersion"],
    where: { granted: true, type: { in: ["TERMS", "PRIVACY"] } },
    _count: { _all: true },
  });

  return (
    <>
      <PageHeader
        title="Chính sách"
        description="Văn bản pháp lý hiển thị trên website. Mỗi lần thay đổi tạo phiên bản mới; thay đổi trọng yếu bắt người dùng đồng ý lại."
      />
      <p className="rounded-2xl bg-warning/15 px-4 py-3 text-sm text-warning-foreground">
        Nội dung mặc định là bản nháp kỹ thuật. Bạn nên nhờ luật sư rà soát trước khi công bố. Biến như{" "}
        {"{{company.name}}"} lấy từ Cài đặt › Thông tin pháp nhân.
      </p>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {TYPES.map((type) => {
          const list = docs.filter((d) => d.type === type);
          const published = list.find((d) => d.status === "PUBLISHED");
          const draft = list.find((d) => d.status === "DRAFT");
          const accepted =
            type === "TERMS" || type === "PRIVACY"
              ? (consentCounts.find((c) => c.type === type && c.documentVersion === published?.version)?._count._all ??
                0)
              : null;
          return (
            <section key={type} className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <h2 className="font-semibold">{LEGAL_META[type].title}</h2>
                  <p className="text-sm text-muted-foreground">
                    {published ? (
                      <>
                        Đang áp dụng phiên bản <span className="font-mono">{published.version}</span> · công bố{" "}
                        {formatDate(published.publishedAt)}
                      </>
                    ) : (
                      "Chưa công bố"
                    )}
                  </p>
                  {accepted !== null && published ? (
                    <p className="text-xs text-muted-foreground">{formatNumber(accepted)} lượt đồng ý phiên bản này</p>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  {published ? (
                    <Link
                      href={LEGAL_META[type].path}
                      target="_blank"
                      className="rounded-4xl border px-3 py-1.5 text-sm font-medium hover:bg-muted"
                    >
                      Xem trang
                    </Link>
                  ) : null}
                  {draft ? (
                    <Link
                      prefetch={false}
                      href={`/admin/chinh-sach/${draft.id}`}
                      className="rounded-4xl bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary"
                    >
                      Sửa bản nháp {draft.version}
                    </Link>
                  ) : (
                    <NewDraftButton type={type} />
                  )}
                </div>
              </div>
              <ul className="flex flex-col divide-y rounded-xl border">
                {list.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <Link prefetch={false} href={`/admin/chinh-sach/${d.id}`} className="font-mono hover:text-primary">
                      {d.version}
                    </Link>
                    <span className="flex items-center gap-2">
                      {d.material ? <ToneBadge tone="brand">Trọng yếu</ToneBadge> : null}
                      <ToneBadge
                        tone={d.status === "PUBLISHED" ? "success" : d.status === "DRAFT" ? "warning" : "neutral"}
                      >
                        {d.status === "PUBLISHED" ? "Đang áp dụng" : d.status === "DRAFT" ? "Bản nháp" : "Lưu trữ"}
                      </ToneBadge>
                      <span className="text-xs text-muted-foreground">{formatDate(d.publishedAt ?? d.createdAt)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
