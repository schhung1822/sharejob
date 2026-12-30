import Link from "next/link";
import { Briefcase01Icon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { CompanyAvatar } from "@/components/jobs/job-card";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { TIER_LABELS } from "@/lib/collaborator";
import { formatDate, formatNumber, formatSalaryRange } from "@/lib/format";
import { filterMarket, type MarketFilter } from "@/lib/headhunt-filter";
import { filterChip } from "@/lib/filter-chip";
import { listMarket } from "@/server/collaborator/data";
import { listStoppedSaves } from "@/server/collaborator/headhunt-data";
import { loadHeadhuntGate } from "@/server/collaborator/headhunt-gate";
import { ALERT_PATH, loadJobAlertGate } from "@/server/collaborator/job-alert";
import { getJobCatalog } from "@/server/jobboard";
import { CreateLinkForm, LinkActions } from "../_components/client";
import { SaveHeadhuntButton } from "../_components/headhunt-client";
import { MarketFilterForm } from "../_components/market-filter";
import { StoppedSaves } from "../_components/stopped-saves";
import { ResponseLine } from "@/components/jobs/response-badge";
import { loadResponseBadges } from "@/server/jobapply/response";
import { money, REPLACEMENT_NOTE } from "../_components/parts";

const BASE = "/app/cong-tac-vien/viec-lam";

/** Chợ việc tuyển hộ: chỉ tin doanh nghiệp đã đồng ý trả phí; hoa hồng ước tính theo hạng hiện tại của người xem. */
export async function Market({
  userId,
  filter,
  saved,
}: {
  userId: string;
  filter: MarketFilter;
  /** Đang xem mục "Đã lưu" (`?xem=da-luu`) */
  saved: boolean;
}) {
  const [{ rank, jobs: open }, catalog, alertGate, headhunt] = await Promise.all([
    listMarket(userId),
    getJobCatalog(),
    loadJobAlertGate(),
    loadHeadhuntGate(),
  ]);
  const headhuntOpen = headhunt.open;
  const savedJobs = open.filter((j) => j.saved);
  const all = saved ? savedJobs : open;
  const jobs = filterMarket(all, filter);
  // Thời gian phản hồi của nhà tuyển dụng (số tổng hợp, chỉ khi Admin bật và đủ hồ sơ): giúp chọn việc đáng chia sẻ
  const responses = await loadResponseBadges(jobs.map((j) => j.postingId));
  // Việc đã lưu không còn ở kênh này; việc vẫn mở ở kênh Tuyển hộ thì nằm ở mục Đã lưu bên đó
  const stoppedSaves = saved
    ? await listStoppedSaves(
        userId,
        open.map((j) => j.postingId),
        "headhunt",
      )
    : [];
  const empty = all.length
    ? { title: "Không có việc khớp bộ lọc", description: "Bạn thử bỏ bớt điều kiện lọc.", back: "Bỏ lọc" }
    : saved
      ? {
          title: stoppedSaves.length ? "Việc bạn lưu không còn nhận giới thiệu" : "Bạn chưa lưu việc nào",
          description: "Bấm biểu tượng dấu trang ở một việc để xem lại sau.",
          back: "Xem việc đang mở",
        }
      : {
          title: "Chưa có việc để chia sẻ",
          description: "Khi có việc mở kênh Chia sẻ link, việc sẽ hiện ở đây.",
          back: "Xem việc làm",
        };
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
      <nav aria-label="Nhóm việc" className="flex flex-wrap gap-2">
        {[
          { href: BASE, label: `Đang mở · ${formatNumber(open.length)}`, on: !saved },
          { href: `${BASE}?xem=da-luu`, label: `Đã lưu · ${formatNumber(savedJobs.length)}`, on: saved },
        ].map((t) => (
          <Link
            key={t.href}
            href={t.href}
            prefetch={false}
            aria-current={t.on ? "page" : undefined}
            className={filterChip(t.on)}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {saved && headhuntOpen ? (
        <p role="note" className="px-1 text-sm text-muted-foreground">
          Mục này gồm việc đã lưu đang mở ở kênh Chia sẻ link. Việc đã lưu của kênh Tuyển hộ nằm ở{" "}
          <Link
            href="/app/cong-tac-vien/tuyen-ho?xem=da-luu"
            prefetch={false}
            className="font-medium text-primary underline underline-offset-4"
          >
            Đã lưu của Việc tuyển hộ
          </Link>
          .
        </p>
      ) : null}
      {all.length ? (
        <MarketFilterForm
          base={BASE}
          tab={saved ? "da-luu" : undefined}
          filter={filter}
          fields={catalog.fields}
          provinces={catalog.provinces}
          shown={jobs.length}
          total={all.length}
          followHref={alertGate.open ? ALERT_PATH : undefined}
        />
      ) : null}
      {!jobs.length ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={Briefcase01Icon}
            title={empty.title}
            description={empty.description}
            action={
              <Button asChild variant="outline" size="lg">
                <Link
                  href={all.length ? (saved ? `${BASE}?xem=da-luu` : BASE) : saved ? BASE : "/viec-lam"}
                  prefetch={false}
                >
                  {empty.back}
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
                  <ResponseLine badge={responses.get(job.postingId)} />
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
                <div className="flex items-center gap-2">
                  <SaveHeadhuntButton
                    postingId={job.postingId}
                    title={job.title}
                    saved={job.saved}
                    channel="affiliate"
                  />
                  <Button asChild variant="ghost" size="lg">
                    <Link href={`/viec-lam/${job.slug}`} prefetch={false} aria-label={`Xem tin ${job.title}`}>
                      Xem tin
                    </Link>
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <StoppedSaves rows={stoppedSaves} title="Đã lưu, không còn nhận giới thiệu" channel="affiliate" />
    </>
  );
}
