import Link from "next/link";
import { Building03Icon } from "@hugeicons/core-free-icons";
import type { Prisma } from "@prisma/client";
import { EmptyState, PageHeader } from "@/components/page";
import { COMPANY_PAGE_STATUS_LABELS, COMPANY_PAGE_STATUS_TONES, companyImageUrl, readCompanyContent } from "@/lib/company-page";
import { db } from "@/lib/db";
import { formatDateTime, formatNumber } from "@/lib/format";
import { CompanyAvatar } from "@/components/jobs/job-card";
import { requireAdmin } from "@/server/auth/session";
import { Pagination, ToneBadge, parsePage } from "../_components/ui";

export const metadata = { title: "Trang công ty" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;
const ACTIVE = { employer: { owner: { status: "ACTIVE" } } } as const;
/** Bản nháp chưa gửi không có tab: người đăng chưa nhờ ai xem. */
const TABS = {
  "cho-duyet": { label: "Chờ duyệt", where: { status: "PENDING" }, empty: "Không có trang nào chờ duyệt" },
  "da-duyet": { label: "Đã duyệt", where: { liveAt: { not: null } }, empty: "Chưa có trang nào được duyệt" },
  "tra-ve": { label: "Đã trả về", where: { status: "REJECTED" }, empty: "Không có trang nào bị trả về" },
} as const satisfies Record<string, { label: string; where: Prisma.CompanyProfileWhereInput; empty: string }>;
type Tab = keyof typeof TABS;

/** Trang giới thiệu công ty do doanh nghiệp soạn: bấm một trang để đọc bản đầy đủ rồi duyệt, trả về hoặc gỡ. */
export default async function AdminCompanyPagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin("jobs.view");
  const sp = await searchParams;
  const tab: Tab = sp.muc && Object.hasOwn(TABS, sp.muc) ? (sp.muc as Tab) : "cho-duyet";
  const page = parsePage(sp.page);
  const where = { ...TABS[tab].where, ...ACTIVE };
  const [rows, ...counts] = await Promise.all([
    db.companyProfile.findMany({
      where,
      // Hàng chờ: trang gửi lâu nhất lên trước
      orderBy: tab === "cho-duyet" ? { submittedAt: "asc" } : { savedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        employerId: true,
        status: true,
        draft: true,
        live: true,
        submittedAt: true,
        liveAt: true,
        employer: { select: { name: true, verifiedAt: true } },
      },
    }),
    ...(Object.keys(TABS) as Tab[]).map((t) => db.companyProfile.count({ where: { ...TABS[t].where, ...ACTIVE } })),
  ]);
  const countOf = (t: Tab) => counts[(Object.keys(TABS) as Tab[]).indexOf(t)] ?? 0;

  return (
    <>
      <PageHeader
        title="Trang công ty"
        description="Đọc phần giới thiệu doanh nghiệp tự soạn trước khi hiển thị công khai."
      />
      <nav aria-label="Lọc theo tình trạng" className="flex flex-wrap gap-2">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <Link
            key={t}
            prefetch={false}
            href={`/admin/trang-cong-ty?muc=${t}`}
            aria-current={tab === t ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-4xl px-4 py-2 text-sm font-semibold ${tab === t ? "bg-foreground text-background" : "border bg-card"}`}
          >
            {TABS[t].label} · {formatNumber(countOf(t))}
          </Link>
        ))}
      </nav>
      <section className="overflow-hidden rounded-2xl border bg-card">
        {rows.length ? (
          <ul className="divide-y">
            {rows.map((r) => {
              const content = readCompanyContent(tab === "da-duyet" ? r.live : r.draft);
              return (
                <li key={r.employerId}>
                  <Link
                    href={`/admin/trang-cong-ty/${r.employerId}${tab === "da-duyet" ? "?ban=hien-thi" : ""}`}
                    prefetch={false}
                    className="flex items-center gap-3.5 p-4 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
                  >
                    <CompanyAvatar
                      name={r.employer.name}
                      logo={content?.logoId ? companyImageUrl(content.logoId) : null}
                      size={44}
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-semibold">{r.employer.name}</span>
                      <span className="line-clamp-1 text-sm text-muted-foreground">
                        {content?.tagline || "Chưa có câu giới thiệu ngắn"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {tab === "da-duyet"
                          ? r.liveAt && `Duyệt ${formatDateTime(r.liveAt)}`
                          : r.submittedAt && `Gửi ${formatDateTime(r.submittedAt)}`}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center">
                      {r.employer.verifiedAt ? null : <ToneBadge tone="warning">Chưa xác minh</ToneBadge>}
                      {tab === "da-duyet" && r.status !== "PUBLISHED" ? (
                        <ToneBadge tone={COMPANY_PAGE_STATUS_TONES[r.status]}>
                          Bản mới: {COMPANY_PAGE_STATUS_LABELS[r.status].toLowerCase()}
                        </ToneBadge>
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon={Building03Icon}
            title={TABS[tab].empty}
            description="Trang xuất hiện ở đây sau khi doanh nghiệp bấm Gửi duyệt."
          />
        )}
      </section>
      <Pagination page={page} pageSize={PAGE_SIZE} total={countOf(tab)} basePath="/admin/trang-cong-ty" params={sp} />
    </>
  );
}
