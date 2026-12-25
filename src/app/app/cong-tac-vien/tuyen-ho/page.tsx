import Link from "next/link";
import { Briefcase01Icon, InformationCircleIcon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { CompanyAvatar } from "@/components/jobs/job-card";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { TIER_LABELS } from "@/lib/collaborator";
import { filterMarket, parseMarketFilter } from "@/lib/headhunt-filter";
import { formatDate, formatDateTime, formatNumber, formatSalaryRange } from "@/lib/format";
import { jobLocationLabel, resolveProvinces } from "@/lib/jobboard";
import {
  listHeadhuntJobs,
  listStoppedJobs,
  listStoppedSaves,
  type HeadhuntJob,
} from "@/server/collaborator/headhunt-data";
import { loadHeadhuntGate } from "@/server/collaborator/headhunt-gate";
import { getJobCatalog } from "@/server/jobboard";
import { ClaimButton, SaveHeadhuntButton } from "../_components/headhunt-client";
import { MarketFilterForm } from "../_components/market-filter";
import { payoutLine } from "../_components/headhunt-parts";
import { money, REPLACEMENT_NOTE, requireCollaborator } from "../_components/parts";

export const metadata = { title: "Việc tuyển hộ" };
export const dynamic = "force-dynamic";

const BASE = "/app/cong-tac-vien/tuyen-ho";

/** Chợ việc tuyển hộ: mỗi việc nhiều cộng tác viên cùng nhận, mở dần theo hạng, không ai giữ độc quyền. */
export default async function HeadhuntJobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ viewer, collaborator }, gate, params] = await Promise.all([
    requireCollaborator(),
    loadHeadhuntGate(),
    searchParams,
  ]);
  const header = (
    <PageHeader
      title="Việc tuyển hộ"
      description="Nhận tuyển, mời đúng người bạn biết là hợp, rồi theo dõi họ qua từng vòng."
      action={
        <PrimaryLink href="/app/cong-tac-vien/ung-vien" icon={UserMultipleIcon}>
          Xem ứng viên của tôi
        </PrimaryLink>
      }
    />
  );
  if (!gate.open || collaborator.status !== "ACTIVE") {
    // Kênh đóng vẫn xem và bỏ lưu được: danh sách này là dữ liệu của người dùng
    const kept = await listStoppedSaves(viewer.id, []);
    return (
      <>
        {header}
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={InformationCircleIcon}
            title={gate.open ? "Tài khoản chưa hoạt động" : "Tuyển hộ đang tạm đóng"}
            description={
              gate.open
                ? "Bạn chọn được việc khi tài khoản cộng tác viên đang hoạt động."
                : "Chưa nhận tuyển và chưa tạo lời mời mới được. Ứng viên bạn đã giới thiệu vẫn theo dõi được."
            }
            action={
              <Button asChild variant="outline" size="lg">
                <Link href="/app/cong-tac-vien">Về tổng quan</Link>
              </Button>
            }
          />
        </section>
        <StoppedSaves rows={kept} title="Việc bạn đã lưu" />
      </>
    );
  }

  const [{ rank, cfg, jobs }, catalog] = await Promise.all([listHeadhuntJobs(viewer.id), getJobCatalog()]);
  const { xem } = params;
  const mine = xem === "da-nhan";
  const saved = xem === "da-luu";
  const claimed = jobs.filter((j) => j.claimed);
  const savedJobs = jobs.filter((j) => j.saved);
  const filter = parseMarketFilter(params);
  const stopped = mine
    ? await listStoppedJobs(
        viewer.id,
        jobs.map((j) => j.postingId),
      )
    : [];
  const stoppedSaves = saved
    ? await listStoppedSaves(
        viewer.id,
        jobs.map((j) => j.postingId),
      )
    : [];
  const inTab = mine ? claimed : saved ? savedJobs : jobs;
  // Việc đã mở cho hạng của người xem đứng trước, giữ nguyên thứ tự đã chọn trong mỗi nhóm
  const shown = filterMarket(inTab, filter).sort((a, b) => Number(b.open) - Number(a.open));
  const empty = inTab.length
    ? { title: "Không có việc khớp bộ lọc", description: "Bạn thử bỏ bớt điều kiện lọc.", back: "Bỏ lọc" }
    : mine
      ? {
          title: "Bạn chưa nhận tuyển việc nào",
          description: "Mở danh sách đang tuyển, chọn việc hợp với người bạn biết.",
          back: "Xem việc đang tuyển",
        }
      : saved
        ? {
            title: stoppedSaves.length ? "Việc bạn lưu không còn nhận tuyển" : "Bạn chưa lưu việc nào",
            description: "Bấm biểu tượng dấu trang ở một việc để xem lại sau.",
            back: "Xem việc đang tuyển",
          }
        : null;
  return (
    <>
      {header}
      <p role="note" className="rounded-2xl border bg-card px-4 py-3 text-sm">
        Hạng {TIER_LABELS[rank.tier]} · hoa hồng {formatNumber(rank.ratePct, 1)}% phí ·{" "}
        {rank.gap
          ? "Hạng cao hơn thấy việc cấp chuyên viên và quản lý sớm hơn và mời được nhiều người hơn cùng lúc."
          : "Bạn thấy việc mới sớm nhất."}{" "}
        Lời mời có hạn {formatNumber(cfg.inviteHours)} giờ.
      </p>
      <nav aria-label="Nhóm việc" className="flex flex-wrap gap-2">
        {[
          { href: BASE, label: `Đang tuyển · ${formatNumber(jobs.length)}`, on: !mine && !saved },
          { href: `${BASE}?xem=da-nhan`, label: `Tôi đã nhận · ${formatNumber(claimed.length)}`, on: mine },
          { href: `${BASE}?xem=da-luu`, label: `Đã lưu · ${formatNumber(savedJobs.length)}`, on: saved },
        ].map((t) => (
          <Link
            key={t.href}
            href={t.href}
            prefetch={false}
            aria-current={t.on ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-4xl px-4 py-2 text-sm font-semibold ${t.on ? "bg-foreground text-background" : "border bg-card"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {inTab.length ? (
        <MarketFilterForm
          base={BASE}
          tab={mine ? "da-nhan" : saved ? "da-luu" : undefined}
          filter={filter}
          fields={catalog.fields}
          provinces={catalog.provinces}
          shown={shown.length}
          total={inTab.length}
        />
      ) : null}
      {!shown.length ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={Briefcase01Icon}
            title={empty?.title ?? "Chưa có việc tuyển hộ"}
            description={empty?.description ?? "Khi doanh nghiệp đăng ký tuyển hộ và được duyệt, việc sẽ hiện ở đây."}
            action={
              empty ? (
                <Button asChild variant="outline" size="lg">
                  <Link href={inTab.length && xem ? `${BASE}?xem=${mine ? "da-nhan" : "da-luu"}` : BASE}>
                    {empty.back}
                  </Link>
                </Button>
              ) : (
                <Button asChild variant="outline" size="lg">
                  <Link href="/app/cong-tac-vien/viec-lam">Xem việc để chia sẻ link</Link>
                </Button>
              )
            }
          />
        </section>
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((job) => (
            <JobRow
              key={job.postingId}
              job={job}
              place={jobLocationLabel(resolveProvinces(job.provinceSlugs, catalog.provinces))}
            />
          ))}
        </ul>
      )}
      <StoppedSaves rows={stoppedSaves} title="Đã lưu, không còn nhận tuyển" />
      {stopped.length ? (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-base font-semibold">Việc đã dừng</h2>
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
            {stopped.map((j) => (
              <li key={j.id}>
                <Link
                  href={`${BASE}/${j.id}`}
                  prefetch={false}
                  className="flex min-h-12 flex-col px-4 py-3 text-sm hover:bg-muted/50"
                >
                  <span className="font-medium break-words">{j.title}</span>
                  <span className="text-muted-foreground">{j.company} · Xem lời mời và ứng viên cũ</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

/** Việc đã lưu không còn nhận tuyển: chỉ còn tên để người dùng bỏ lưu. */
function StoppedSaves({ rows, title }: { rows: { id: string; title: string; company: string }[]; title: string }) {
  if (!rows.length) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-base font-semibold">{title}</h2>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {rows.map((j) => (
          <li key={j.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
            <span className="flex min-w-0 flex-col">
              <span className="font-medium break-words">{j.title}</span>
              <span className="text-muted-foreground wrap-anywhere">{j.company}</span>
            </span>
            <SaveHeadhuntButton postingId={j.id} title={j.title} saved />
          </li>
        ))}
      </ul>
    </section>
  );
}

function JobRow({ job, place }: { job: HeadhuntJob; place: string }) {
  const linkLabel =
    job.open && job.claimed ? "Mời ứng viên" : job.open || job.myReferrals > 0 ? "Xem chi tiết" : "Xem tin";
  return (
    <li className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
      <div className="flex flex-wrap items-start gap-3">
        <CompanyAvatar name={job.company} />
        <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
          <h2 className="text-base font-semibold break-words">{job.title}</h2>
          <p className="text-sm text-muted-foreground wrap-anywhere">
            {job.company} · {place} · {formatSalaryRange(job.salaryMin, job.salaryMax)} · Tuyển{" "}
            {formatNumber(job.headcount)} người
            {job.deadline ? ` · Hạn ${formatDate(job.deadline)}` : ""}
          </p>
          <p className="text-sm text-muted-foreground">
            {formatNumber(job.collaborators)} cộng tác viên đang nhận · {formatNumber(job.submitted)} hồ sơ ·{" "}
            {formatNumber(job.qualified)} hồ sơ đạt
          </p>
        </div>
        <div className="flex flex-col rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 sm:items-end">
          <span className="text-xs text-muted-foreground">Bạn nhận dự kiến</span>
          <span className="font-mono text-xl font-semibold text-primary tabular">{money(job.commissionVnd)}</span>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {job.planLabel}: {payoutLine(job.payouts)}. Chỉ chi sau khi doanh nghiệp đã trả phí của mốc đó.
        {job.replacement ? ` ${REPLACEMENT_NOTE}` : ""}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {job.replacement ? <ToneBadge tone="warning">Ưu tiên · cần người thay thế</ToneBadge> : null}
          {job.invited ? <ToneBadge tone="success">Bạn được mời</ToneBadge> : null}
          {job.claimed ? (
            <>
              <ToneBadge tone="info">Đã nhận</ToneBadge>
              <span className="text-muted-foreground">
                Đang chờ {formatNumber(job.load)}/{formatNumber(job.cap)} · đã giới thiệu{" "}
                {formatNumber(job.myReferrals)}
              </span>
            </>
          ) : null}
          {job.open ? null : (
            <ToneBadge tone="warning">Mở cho hạng của bạn lúc {formatDateTime(job.opensAt)}</ToneBadge>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <SaveHeadhuntButton postingId={job.postingId} title={job.title} saved={job.saved} />
          {job.open && !job.claimed ? <ClaimButton postingId={job.postingId} title={job.title} /> : null}
          <Button asChild variant={job.claimed ? "outline" : "ghost"} size="lg">
            <Link
              href={job.open || job.myReferrals > 0 ? `${BASE}/${job.postingId}` : `/viec-lam/${job.slug}`}
              prefetch={false}
              aria-label={`${linkLabel}: ${job.title}`}
            >
              {linkLabel}
            </Link>
          </Button>
        </div>
      </div>
    </li>
  );
}
