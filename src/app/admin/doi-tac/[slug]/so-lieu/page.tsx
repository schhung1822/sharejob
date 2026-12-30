import Link from "next/link";
import { notFound } from "next/navigation";
import { PartnerReportNotes, PartnerReportView } from "@/components/partners/report-view";
import { PageHeader, Panel } from "@/components/page";
import { filterChip } from "@/lib/filter-chip";
import { formatNumber } from "@/lib/format";
import { PARTNERS } from "@/lib/handbook";
import { maskStats, monthStartVn, REPORT_PERIODS, reportPeriod } from "@/lib/partners";
import { requireAdmin } from "@/server/auth/session";
import { loadPartnerReportGate, partnerStats, sinceDays } from "@/server/partners/report";

export const metadata = { title: "Số liệu đối tác" };
export const dynamic = "force-dynamic";

export default async function AdminPartnerStatsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ ky?: string }>;
}) {
  await requireAdmin("content.manage");
  const [{ slug }, { ky }] = await Promise.all([params, searchParams]);
  const partner = PARTNERS.find((p) => p.slug === slug);
  if (!partner) notFound();
  const period = reportPeriod(ky);
  const since = sinceDays(period.days);
  const [counted, all, shared, gate] = await Promise.all([
    partnerStats(partner.slug, { since, consentedOnly: true }),
    partnerStats(partner.slug, { since }),
    partnerStats(partner.slug, { before: monthStartVn(), consentedOnly: true }),
    loadPartnerReportGate(),
  ]);

  return (
    <>
      <PageHeader
        title={`Số liệu · ${partner.name}`}
        description="Người đến từ trang hoặc link của đối tác, tính theo ngày tạo tài khoản."
      />
      <Panel
        title="Người đã đồng ý được tính"
        description={`Số đầy đủ, chỉ quản trị viên thấy. Đăng ký từ trang hoặc link đối tác, gồm cả người chưa đồng ý: ${formatNumber(all.accounts)}.`}
      >
        <div className="flex flex-col gap-3">
          <nav aria-label="Khoảng thời gian" className="flex flex-wrap gap-2">
            {REPORT_PERIODS.map((p) => (
              <Link
                key={p.id}
                href={`/admin/doi-tac/${partner.slug}/so-lieu?ky=${p.id}`}
                prefetch={false}
                aria-current={period.id === p.id ? "page" : undefined}
                className={filterChip(period.id === p.id)}
              >
                {p.label}
              </Link>
            ))}
          </nav>
          <PartnerReportView stats={counted} minGroup={gate.minGroup} />
        </div>
      </Panel>
      <Panel title="Đối tác đang thấy" description="Cộng dồn đến hết tháng trước, đã làm mờ số nhỏ.">
        <div className="flex flex-col gap-3">
          <PartnerReportView partner stats={maskStats(shared, gate.minGroup)} minGroup={gate.minGroup} />
          <PartnerReportNotes minGroup={gate.minGroup} />
        </div>
      </Panel>
    </>
  );
}
