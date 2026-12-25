import Link from "next/link";
import { Briefcase01Icon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { CompanyAvatar } from "@/components/jobs/job-card";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { TIER_LABELS } from "@/lib/collaborator";
import { formatDate, formatNumber, formatSalaryRange } from "@/lib/format";
import { filterMarket, type MarketFilter } from "@/lib/headhunt-filter";
import { listMarket } from "@/server/collaborator/data";
import { getJobCatalog } from "@/server/jobboard";
import { CreateLinkForm, LinkActions } from "../_components/client";
import { MarketFilterForm } from "../_components/market-filter";
import { money, REPLACEMENT_NOTE } from "../_components/parts";

const BASE = "/app/cong-tac-vien/viec-lam";

/** Chợ việc tuyển hộ: chỉ tin doanh nghiệp đã đồng ý trả phí; hoa hồng ước tính theo hạng hiện tại của người xem. */
export async function Market({ userId, filter }: { userId: string; filter: MarketFilter }) {
  const [{ rank, jobs: all }, catalog] = await Promise.all([listMarket(userId), getJobCatalog()]);
  const jobs = filterMarket(all, filter);
  return (
    <>
      <PageHeader
        title="Việc để chia sẻ"
        description={`Hạng ${TIER_LABELS[rank.tier]} · hoa hồng ${formatNumber(rank.ratePct, 1)}% phí. Tạo link riêng cho từng kênh, không gửi hàng loạt.`}
        action={
          <PrimaryLink href="/app/cong-tac-vien/gioi-thieu" icon={UserMultipleIcon}>
            Xem ứng viên từ link
          </PrimaryLink>
        }
      />
      {all.length ? (
        <MarketFilterForm
          base={BASE}
          filter={filter}
          fields={catalog.fields}
          provinces={catalog.provinces}
          shown={jobs.length}
          total={all.length}
        />
      ) : null}
      {!jobs.length ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={Briefcase01Icon}
            title={all.length ? "Không có việc khớp bộ lọc" : "Chưa có việc để chia sẻ"}
            description={
              all.length ? "Bạn thử bỏ bớt điều kiện lọc." : "Khi có việc mở kênh Chia sẻ link, việc sẽ hiện ở đây."
            }
            action={
              <Button asChild variant="outline" size="lg">
                <Link href={all.length ? BASE : "/viec-lam"} prefetch={false}>
                  {all.length ? "Bỏ lọc" : "Xem việc làm"}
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
                  {job.replacement ? (
                    <ToneBadge tone="warning" className="self-start">
                      Ưu tiên · cần người thay thế
                    </ToneBadge>
                  ) : null}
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
                {job.replacement ? ` ${REPLACEMENT_NOTE}` : ""}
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
