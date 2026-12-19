import Link from "next/link";
import { Briefcase01Icon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import { CompanyAvatar } from "@/components/jobs/job-card";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { TIER_LABELS } from "@/lib/collaborator";
import { formatDate, formatNumber, formatSalaryRange } from "@/lib/format";
import { listMarket } from "@/server/collaborator/data";
import { CreateLinkForm, LinkActions } from "../_components/client";
import { money } from "../_components/parts";

/** Chợ việc tuyển hộ: chỉ tin doanh nghiệp đã đồng ý trả phí; hoa hồng ước tính theo hạng hiện tại của người xem. */
export async function Market({ userId }: { userId: string }) {
  const { rank, jobs } = await listMarket(userId);
  return (
    <>
      <PageHeader
        title="Việc đang nhận giới thiệu"
        description={`Hạng ${TIER_LABELS[rank.tier]} · hoa hồng ${formatNumber(rank.ratePct, 1)}% phí. Chỉ gửi link cho người bạn biết, không gửi hàng loạt.`}
        action={
          <PrimaryLink href="/app/cong-tac-vien/gioi-thieu" icon={UserMultipleIcon}>
            Người đã giới thiệu
          </PrimaryLink>
        }
      />
      {!jobs.length ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={Briefcase01Icon}
            title="Chưa có việc nhận giới thiệu"
            description="Khi doanh nghiệp đồng ý tuyển hộ, việc sẽ hiện ở đây."
            action={
              <Button asChild variant="outline" size="lg">
                <Link href="/viec-lam" prefetch={false}>
                  Xem việc làm
                </Link>
              </Button>
            }
          />
        </section>
      ) : (
        <ul className="flex flex-col gap-3">
          {jobs.map((job) => (
            <li key={job.postingId} className="flex flex-col gap-4 rounded-2xl border bg-card p-4 md:p-5">
              <div className="flex flex-wrap items-start gap-3">
                <CompanyAvatar name={job.company} />
                <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                  <h2 className="text-base font-semibold break-words">{job.title}</h2>
                  <p className="text-sm text-muted-foreground wrap-anywhere">
                    {job.company} · {formatSalaryRange(job.salaryMin, job.salaryMax)} · Tuyển{" "}
                    {formatNumber(job.headcount)} người
                    {job.deadline ? ` · Hạn ${formatDate(job.deadline)}` : ""}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {formatNumber(job.collaborators)} cộng tác viên đã tạo link · {formatNumber(job.referrals)} hồ sơ
                    được giới thiệu
                  </p>
                </div>
                <div className="flex flex-col rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 sm:items-end">
                  <span className="text-xs text-muted-foreground">Bạn nhận dự kiến</span>
                  <span className="font-mono text-xl font-semibold text-primary tabular">
                    {money(job.commissionVnd)}
                  </span>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                {job.payouts
                  .map((p) => `${money(p.payoutVnd)} ${p.day === 0 ? "khi đi làm" : `ngày thứ ${p.day}`}`)
                  .join(" · ")}
                . Chỉ chi sau khi doanh nghiệp đã trả phí của mốc đó.
              </p>
              {job.links.length ? (
                <ul className="flex flex-col gap-2">
                  {job.links.map((l) => (
                    <li key={l.id} className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-sm">
                      <span className="flex min-w-0 flex-1 basis-48 flex-col">
                        <span className="font-medium break-words">
                          {l.label} · {formatNumber(l.clicks)} lượt bấm
                        </span>
                        <span className="font-mono text-xs break-all text-muted-foreground select-all">{l.url}</span>
                      </span>
                      <LinkActions id={l.id} url={l.url} label={l.label} posts={l.posts} />
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="flex flex-wrap items-end justify-between gap-3">
                <CreateLinkForm postingId={job.postingId} jobTitle={job.title} />
                <Button asChild variant="ghost" size="lg">
                  <Link href={`/viec-lam/${job.slug}`} prefetch={false} aria-label={`Xem tin ${job.title}`}>
                    Xem tin
                  </Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
