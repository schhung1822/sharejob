import Link from "next/link";
import { Comment01Icon } from "@hugeicons/core-free-icons";
import { db } from "@/lib/db";
import { requireAdmin } from "@/server/auth/session";
import { EmptyState, PageHeader } from "@/components/page";
import { formatDateTime } from "@/lib/format";
import { FEEDBACK_LABELS, FEEDBACK_STATUSES } from "@/server/admin/constants";
import { Pagination, parsePage, ToneBadge } from "../_components/ui";
import { FeedbackStatus } from "./feedback-status";

export const metadata = { title: "Phản hồi nội dung" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;

export default async function FeedbackPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin("feedback.manage");
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const status = FEEDBACK_STATUSES.includes(sp.status as (typeof FEEDBACK_STATUSES)[number]) ? sp.status : undefined;
  const where = status ? { status } : {};
  const [total, rows, counts] = await Promise.all([
    db.contentFeedback.count({ where }),
    db.contentFeedback.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { cvDocument: { select: { id: true, title: true } } },
    }),
    db.contentFeedback.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;

  return (
    <>
      <PageHeader
        title="Phản hồi nội dung"
        description="Báo lỗi nội dung AI từ ứng viên. Xem xét và cải thiện prompt nếu cần."
      />
      <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
        <Link
          href="/admin/phan-hoi"
          className={`rounded-4xl px-4 py-2 text-sm font-semibold ${!status ? "bg-foreground text-background" : "border bg-card"}`}
        >
          Tất cả
        </Link>
        {FEEDBACK_STATUSES.map((s) => (
          <Link
            prefetch={false}
            key={s}
            href={`/admin/phan-hoi?status=${s}`}
            className={`rounded-4xl px-4 py-2 text-sm font-semibold ${status === s ? "bg-foreground text-background" : "border bg-card"}`}
          >
            {FEEDBACK_LABELS[s]} · {countOf(s)}
          </Link>
        ))}
      </nav>
      <section className="rounded-2xl border bg-card">
        {rows.length ? (
          <ul className="divide-y">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start">
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <p className="text-sm whitespace-pre-line">{r.message}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(r.createdAt)}
                    {r.cvDocument ? ` · CV: ${r.cvDocument.title}` : ""}
                    {r.userId ? (
                      <>
                        {" · "}
                        <Link prefetch={false} href={`/admin/nguoi-dung/${r.userId}`} className="text-primary">
                          Xem ứng viên
                        </Link>
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <ToneBadge tone={r.status === "open" ? "warning" : r.status === "resolved" ? "success" : "neutral"}>
                    {FEEDBACK_LABELS[r.status as keyof typeof FEEDBACK_LABELS] ?? r.status}
                  </ToneBadge>
                  <FeedbackStatus id={r.id} status={r.status} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={Comment01Icon}
            title="Chưa có phản hồi"
            description="Khi ứng viên bấm Báo lỗi nội dung trên CV, phản hồi sẽ xuất hiện ở đây."
          />
        )}
      </section>
      <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/phan-hoi" params={sp} />
    </>
  );
}
