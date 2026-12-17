import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight01Icon, PlusSignIcon, ShieldUserIcon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { ClearResume } from "@/components/clear-resume";
import { Icon } from "@/components/icon";
import { SurveyReminder } from "@/components/survey/survey-reminder";
import { EmptyState, KpiCard, PageHeader, Panel, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { EMPLOYER_STATUS_LABELS, EMPLOYER_STATUS_TONES } from "@/lib/employer-verify";
import { formatNumber } from "@/lib/format";
import { summarizePostings } from "@/lib/job-posting";
import { extendPostingCheck } from "@/lib/posting-lifecycle";
import { requireUser } from "@/server/auth/session";
import { listOwnEmployerCards } from "@/server/employer/repo";
import { applicationCountsByPosting } from "@/server/jobapply/employer";
import { listOwnPostings } from "@/server/jobposting/repo";
import { getSetting } from "@/server/settings";

export const metadata = { title: "Tổng quan doanh nghiệp" };
export const dynamic = "force-dynamic";

export default async function EmployerHome() {
  const viewer = await requireUser();
  const [postings, appCounts, employers, cfg] = await Promise.all([
    listOwnPostings(viewer.id),
    applicationCountsByPosting(viewer.id),
    listOwnEmployerCards(viewer.id),
    getSetting("jobs"),
  ]);
  const now = new Date();
  const s = summarizePostings(postings, appCounts, now);
  // Tin đang hiển thị sắp hết hạn và gia hạn được (cùng điều kiện với nút Gia hạn ở danh sách tin)
  const expiring = postings.filter(
    (p) =>
      p.deadline !== null &&
      p.deadline > now &&
      extendPostingCheck(
        { status: p.status, deadline: p.deadline, employerVerified: p.employer.verifiedAt !== null },
        now,
        cfg,
      ).ok,
  ).length;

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

      <Suspense fallback={null}>
        <SurveyReminder userId={viewer.id} role="EMPLOYER" hasRole={viewer.roles.includes("EMPLOYER")} />
      </Suspense>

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
        <KpiCard
          label="Hồ sơ nhận được"
          value={formatNumber(s.applications)}
          hint={s.fresh ? `${formatNumber(s.fresh)} hồ sơ mới` : undefined}
        />
      </div>

      {expiring > 0 ? (
        <section
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm"
        >
          <p>
            <span className="font-semibold">{formatNumber(expiring)} tin sắp hết hạn hiển thị.</span> Bạn gia hạn để tin
            không bị ẩn, không cần duyệt lại.
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href="/app/tin-tuyen-dung">Xem tin tuyển dụng</Link>
          </Button>
        </section>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/app/doanh-nghiep/ho-so"
          className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-4 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <span className="flex flex-col gap-0.5">
            <span className="font-semibold">Hồ sơ ứng tuyển</span>
            <span className="text-sm text-muted-foreground">Hồ sơ nộp vào mọi tin của bạn, ở một nơi.</span>
          </span>
          <Icon icon={ArrowRight01Icon} />
        </Link>
        <Link
          href="/app/doanh-nghiep/thong-ke"
          className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-4 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <span className="flex flex-col gap-0.5">
            <span className="font-semibold">Thống kê</span>
            <span className="text-sm text-muted-foreground">Lượt xem, hồ sơ và tỉ lệ nộp của từng tin.</span>
          </span>
          <Icon icon={ArrowRight01Icon} />
        </Link>
      </div>

      <Panel
        title="Doanh nghiệp của bạn"
        description={
          cfg.requireVerifiedEmployer
            ? "Doanh nghiệp được xác minh thì tin của bạn mới được duyệt."
            : "Hồ sơ xác minh của các doanh nghiệp bạn đăng tin."
        }
        actions={
          <Button asChild variant="ghost" size="sm" className="max-md:h-10">
            <Link href="/app/doanh-nghiep/xac-minh">
              Quản lý hồ sơ <Icon icon={ArrowRight01Icon} />
            </Link>
          </Button>
        }
      >
        {employers.length ? (
          <ul className="flex flex-col divide-y">
            {employers.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <Link
                  href={`/app/doanh-nghiep/xac-minh/${e.id}`}
                  prefetch={false}
                  className="flex min-w-0 flex-col gap-0.5 rounded-lg outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span className="truncate font-semibold">{e.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {formatNumber(e.postings)} tin
                    {e.taxCode ? (
                      <>
                        {" "}
                        · Mã số thuế <span className="font-mono">{e.taxCode}</span>
                      </>
                    ) : null}
                  </span>
                </Link>
                <ToneBadge tone={EMPLOYER_STATUS_TONES[e.status]}>{EMPLOYER_STATUS_LABELS[e.status]}</ToneBadge>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={ShieldUserIcon}
            title="Chưa có doanh nghiệp nào"
            description={
              cfg.requireVerifiedEmployer
                ? "Thêm doanh nghiệp và gửi xác minh để tin của bạn được duyệt."
                : "Thêm doanh nghiệp và gửi xác minh để nhận hồ sơ ứng viên qua sharejob.vn."
            }
            action={
              <Button asChild size="lg" variant="outline">
                <Link href="/app/doanh-nghiep/xac-minh">Xác minh doanh nghiệp</Link>
              </Button>
            }
          />
        )}
      </Panel>
    </>
  );
}
