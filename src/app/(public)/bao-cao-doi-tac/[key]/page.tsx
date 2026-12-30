import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { PartnerReportNotes, PartnerReportView } from "@/components/partners/report-view";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { partnerHref, partnerReportHref, withPartnerSource } from "@/lib/partners";
import { appBaseUrl } from "@/server/mcp/url";
import { loadSharedReport } from "@/server/partners/shared-report";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Báo cáo đối tác",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function SharedPartnerReport({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const report = await loadSharedReport(key);
  if (!report) notFound();
  const { partner, before, stats, minGroup } = report;
  const base = await appBaseUrl();
  const path = partnerReportHref(key);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-3 py-6 md:py-10">
      <header className="flex flex-col gap-2 px-1">
        <p className="text-sm font-semibold text-primary">sharejob.vn × {partner.name}</p>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Báo cáo số liệu tổng hợp</h1>
        <p className="text-sm text-muted-foreground">
          Số liệu đến hết ngày {formatDate(new Date(before.getTime() - 1))}. Không gửi link này cho người ngoài đơn vị:
          ai có link đều xem được.
        </p>
      </header>

      {stats ? (
        <>
          <PartnerReportView partner stats={stats} minGroup={minGroup} />
          <PartnerReportNotes minGroup={minGroup} />
          <Button asChild variant="outline" size="lg" className="h-11 self-start px-5">
            <a href={`${path}/csv`} download>
              <Icon icon={Download01Icon} /> Tải CSV
            </a>
          </Button>
        </>
      ) : (
        <p role="status" className="rounded-2xl border bg-card p-5 text-sm">
          Báo cáo đang tạm đóng. Bạn liên hệ người phụ trách của sharejob.vn để biết thời điểm mở lại.
        </p>
      )}

      <section className="flex flex-col gap-2 rounded-2xl border bg-card p-5">
        <h2 className="text-base font-semibold">Link để gửi cho sinh viên, thành viên</h2>
        <p className="text-sm text-muted-foreground">
          Người vào sharejob.vn từ một trong hai link này, tạo tài khoản và đồng ý được tính sẽ có trong số liệu.
        </p>
        <dl className="flex flex-col gap-2 text-sm">
          <div className="flex flex-col gap-0.5">
            <dt className="font-medium">Trang đối tác</dt>
            <dd className="font-mono break-all">{`${base}${partnerHref(partner.slug)}`}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="font-medium">Danh sách việc làm</dt>
            <dd className="font-mono break-all">{`${base}${withPartnerSource("/viec-lam", partner.slug)}`}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
