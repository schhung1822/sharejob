import Link from "next/link";
import { ArrowRight01Icon, Briefcase01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { ClearResume } from "@/components/clear-resume";
import { Icon } from "@/components/icon";
import { EmptyState, KpiCard, PageHeader, Panel, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { summarizePostings } from "@/lib/job-posting";
import { requireUser } from "@/server/auth/session";
import { applicationCountsByPosting } from "@/server/jobapply/employer";
import { listOwnEmployers, listOwnPostings } from "@/server/jobposting/repo";
import { getSetting } from "@/server/settings";

export const metadata = { title: "Tổng quan doanh nghiệp" };
export const dynamic = "force-dynamic";

export default async function EmployerHome() {
  const viewer = await requireUser();
  const [postings, appCounts, employers, cfg] = await Promise.all([
    listOwnPostings(viewer.id),
    applicationCountsByPosting(viewer.id),
    listOwnEmployers(viewer.id),
    getSetting("jobs"),
  ]);
  const s = summarizePostings(postings, appCounts, new Date());
  const showApplications = cfg.applicationsEnabled || s.applications > 0;

  return (
    <>
      <ClearResume />
      <PageHeader
        title="Tổng quan doanh nghiệp"
        description="Tin tuyển dụng và tình trạng xác minh của bạn."
        action={
          cfg.postingEnabled ? (
            <PrimaryLink href="/app/tin-tuyen-dung/moi" icon={PlusSignIcon}>
              Đăng tin mới
            </PrimaryLink>
          ) : null
        }
      />

      {cfg.postingEnabled ? null : (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Đăng tin mới đang tạm tắt. Bạn quay lại sau nhé.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <KpiCard label="Đang hiển thị" value={formatNumber(s.live)} />
        <KpiCard label="Chờ duyệt" value={formatNumber(s.pending)} />
        <KpiCard
          label="Bị từ chối"
          value={formatNumber(s.rejected)}
          hint={s.rejected ? "Sửa rồi gửi lại được" : undefined}
          tone={s.rejected ? "warning" : "default"}
        />
        {showApplications ? (
          <KpiCard
            label="Hồ sơ nhận được"
            value={formatNumber(s.applications)}
            hint={s.fresh ? `${formatNumber(s.fresh)} hồ sơ mới` : undefined}
          />
        ) : (
          <KpiCard label="Đã đóng hoặc hết hạn" value={formatNumber(s.ended)} />
        )}
      </div>

      <Panel
        title="Doanh nghiệp của bạn"
        description="Tên doanh nghiệp và tình trạng xác minh."
        actions={
          postings.length ? (
            <Button asChild variant="ghost" size="sm" className="max-md:h-10">
              <Link href="/app/tin-tuyen-dung">
                Xem tin đăng <Icon icon={ArrowRight01Icon} />
              </Link>
            </Button>
          ) : null
        }
      >
        {employers.length ? (
          <ul className="flex flex-col divide-y">
            {employers.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate font-semibold">{e.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {formatNumber(e._count.postings)} tin
                    {e.taxCode ? (
                      <>
                        {" "}
                        · Mã số thuế <span className="font-mono">{e.taxCode}</span>
                      </>
                    ) : null}
                  </span>
                </div>
                <ToneBadge tone={e.verifiedAt ? "success" : e.taxCode ? "warning" : "neutral"}>
                  {e.verifiedAt ? "Đã xác minh" : e.taxCode ? "Chờ xác minh" : "Chưa khai mã số thuế"}
                </ToneBadge>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={Briefcase01Icon}
            title="Chưa có doanh nghiệp nào"
            description="Đăng tin đầu tiên để thêm doanh nghiệp của bạn."
            action={
              cfg.postingEnabled ? (
                <Button asChild size="lg" variant="outline">
                  <Link href="/app/tin-tuyen-dung/moi">Đăng tin đầu tiên</Link>
                </Button>
              ) : undefined
            }
          />
        )}
      </Panel>
    </>
  );
}
