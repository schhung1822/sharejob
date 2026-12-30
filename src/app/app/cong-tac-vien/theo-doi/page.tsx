import Link from "next/link";
import { Briefcase01Icon, InformationCircleIcon, Radar01Icon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { CompanyAvatar } from "@/components/jobs/job-card";
import { EmptyState, PageHeader, Panel, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatDate, formatNumber, formatSalaryRange } from "@/lib/format";
import { MARKET_PARAMS } from "@/lib/headhunt-filter";
import {
  ALERT_CHANNELS,
  ALERT_NEW_DAYS,
  criteriaFromQuery,
  describeCriteria,
  isNewJob,
  type AlertEmailState,
  type AlertJob,
  type JobAlertCriteria,
} from "@/lib/job-alert";
import { ABROAD, jobLocationLabel, resolveProvinces } from "@/lib/jobboard";
import { listAlertJobs, loadJobAlert, loadJobAlertGate } from "@/server/collaborator/job-alert";
import { ResponseLine } from "@/components/jobs/response-badge";
import type { ResponseBadge } from "@/lib/hiring";
import { loadResponseBadges } from "@/server/jobapply/response";
import { getJobCatalog } from "@/server/jobboard";
import { money, requireCollaborator } from "../_components/parts";
import { ClosedAlertActions, JobAlertForm } from "./alert-form";

export const metadata = { title: "Theo dõi việc" };
export const dynamic = "force-dynamic";

const HEADHUNT = "/app/cong-tac-vien/tuyen-ho";
const MARKET = "/app/cong-tac-vien/viec-lam";
/** Số việc hiện trên trang; còn lại xem ở chợ việc của từng kênh */
const SHOWN_MAX = 30;

const EMPTY: JobAlertCriteria = {
  fields: [],
  provinces: [],
  minCommission: 0,
  minSalary: 0,
  headhunt: true,
  affiliate: true,
};

const CLOSED_TEXT = {
  disabled: "Tính năng theo dõi việc đang tắt.",
  program: "Chương trình cộng tác viên đang tạm đóng nên chưa theo dõi việc được.",
  docs: "Theo dõi việc sẽ mở khi sharejob.vn công bố bản Điều khoản và Chính sách bảo mật mới.",
  company: "Theo dõi việc sẽ mở khi sharejob.vn hoàn tất thông tin pháp nhân.",
} as const;

/** Theo dõi việc (đặc tả F-203): đặt tiêu chí một lần, xem việc đang mở khớp tiêu chí, tự bật email báo việc mới. */
export default async function JobAlertPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ viewer, collaborator }, gate, params, catalog] = await Promise.all([
    requireCollaborator(),
    loadJobAlertGate(),
    searchParams,
    getJobCatalog(),
  ]);
  const alert = await loadJobAlert(viewer.id, gate);
  const provinces = [...catalog.provinces, ABROAD];
  // Nút dẫn tới chợ việc của MỘT kênh: ghi đúng tên kênh, không ghi "tất cả việc"
  const browse =
    gate.open && gate.headhunt
      ? { href: HEADHUNT, label: "Xem việc tuyển hộ" }
      : { href: MARKET, label: "Xem việc để chia sẻ" };
  const header = (
    <PageHeader
      title="Theo dõi việc"
      description="Đặt tiêu chí một lần để thấy việc đang mở khớp với người bạn biết."
      action={
        <PrimaryLink href={browse.href} icon={Briefcase01Icon}>
          {browse.label}
        </PrimaryLink>
      }
    />
  );

  if (!gate.open || collaborator.status !== "ACTIVE") {
    return (
      <>
        {header}
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={InformationCircleIcon}
            title={gate.open ? "Tài khoản chưa hoạt động" : "Theo dõi việc chưa mở"}
            description={
              gate.open ? "Bạn đặt tiêu chí được khi tài khoản cộng tác viên đang hoạt động." : CLOSED_TEXT[gate.reason]
            }
            action={
              <Button asChild variant="outline" size="lg">
                <Link href="/app/cong-tac-vien">Về tổng quan</Link>
              </Button>
            }
          />
        </section>
        {alert ? (
          <Panel
            title="Tiêu chí bạn đã lưu"
            description={
              alert.email
                ? gate.open
                  ? "Email báo việc đang bật nhưng không gửi khi tài khoản cộng tác viên chưa hoạt động. Bạn tắt email hoặc xoá tiêu chí bất cứ lúc nào."
                  : "Email báo việc đang bật nhưng không gửi khi tính năng đóng. Bạn tắt email hoặc xoá tiêu chí bất cứ lúc nào."
                : "Bạn xoá tiêu chí bất cứ lúc nào."
            }
          >
            <div className="flex flex-col gap-4">
              <CriteriaList lines={describeCriteria(alert.criteria, { fields: catalog.fields, provinces })} />
              <ClosedAlertActions emailOn={alert.email} />
            </div>
          </Panel>
        ) : null}
      </>
    );
  }

  // Tiêu chí điền sẵn từ bộ lọc vừa xem ở chợ việc ("Theo dõi bộ lọc này"): chỉ là gợi ý cho form, chưa lưu gì
  const prefill = criteriaFromQuery(params);
  const initial: JobAlertCriteria = { ...(alert?.criteria ?? EMPTY), ...(prefill ?? {}) };
  const jobs = alert ? await listAlertJobs(viewer.id, alert.criteria, gate) : [];
  const responses = await loadResponseBadges(jobs.slice(0, SHOWN_MAX).map((j) => j.postingId));
  const now = new Date();
  const fresh = jobs.filter((j) => isNewJob(j, now)).length;
  const emailState = alert?.emailState ?? "off";
  const form = (
    // Đích của liên kết "Sửa tiêu chí" và nơi nhận focus sau khi xoá
    <div id="tieu-chi" tabIndex={-1} className="scroll-mt-24 outline-none">
      <Panel
        title={alert ? "Tiêu chí theo dõi" : "Đặt tiêu chí theo dõi"}
        description={
          prefill
            ? alert
              ? "Đã điền theo bộ lọc bạn vừa xem, thay cho ngành, nơi làm việc và mức đang lưu. Từ khoá và hạn nộp không theo dõi được. Bấm lưu để áp dụng."
              : "Đã điền theo bộ lọc bạn vừa xem. Từ khoá và hạn nộp không theo dõi được. Bạn chỉnh thêm rồi bấm lưu."
            : "Mỗi tài khoản một bộ tiêu chí, dùng chung cho hai kênh. Chỉ bạn thấy tiêu chí này."
        }
      >
        <JobAlertForm
          // Lưu xong hoặc mở từ bộ lọc khác thì dựng lại form theo giá trị mới. Tình trạng email không nằm trong khoá:
          // bấm "Tắt email" không được làm mất các lựa chọn đang sửa dở
          key={JSON.stringify(initial)}
          initial={initial}
          exists={alert !== null}
          emailState={emailState}
          emailOpen={gate.email}
          prefilled={prefill !== null}
          fields={catalog.fields}
          provinces={provinces}
          headhuntOpen={gate.headhunt}
          consent={gate.consent}
        />
      </Panel>
    </div>
  );
  const editLink = (
    <Link
      href="#tieu-chi"
      className="inline-flex min-h-10 items-center self-start text-sm font-medium text-primary underline underline-offset-4"
    >
      Sửa tiêu chí
    </Link>
  );
  const list = alert ? (
    <section aria-labelledby="alert-jobs" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1 px-1">
        <h2 id="alert-jobs" tabIndex={-1} className="scroll-mt-24 text-base font-semibold outline-none">
          Việc khớp tiêu chí · {formatNumber(jobs.length)}
        </h2>
        <p className="text-sm text-muted-foreground">
          {fresh
            ? `${formatNumber(fresh)} việc mở trong ${formatNumber(ALERT_NEW_DAYS)} ngày gần đây. `
            : jobs.length
              ? `Chưa có việc nào mở trong ${formatNumber(ALERT_NEW_DAYS)} ngày gần đây. `
              : ""}
          {EMAIL_LINE[emailState]}
        </p>
        <CriteriaList lines={describeCriteria(alert.criteria, { fields: catalog.fields, provinces })} />
        {prefill ? null : editLink}
      </div>
      {jobs.length ? (
        <>
          <ul className="flex flex-col gap-3">
            {jobs.slice(0, SHOWN_MAX).map((job) => (
              <JobRow
                key={job.postingId}
                job={job}
                fresh={isNewJob(job, now)}
                place={jobLocationLabel(resolveProvinces(job.provinceSlugs, catalog.provinces))}
                response={responses.get(job.postingId)}
              />
            ))}
          </ul>
          {jobs.length > SHOWN_MAX ? (
            <p role="note" className="px-1 text-sm text-muted-foreground">
              Đang hiện {formatNumber(SHOWN_MAX)} việc mở gần đây nhất. Bạn thu hẹp tiêu chí, hoặc xem đủ ở mục Việc
              tuyển hộ và Việc để chia sẻ.
            </p>
          ) : null}
        </>
      ) : (
        <div className="rounded-2xl border bg-card">
          <EmptyState
            icon={Radar01Icon}
            title="Chưa có việc khớp tiêu chí"
            description={
              !gate.headhunt && alert.criteria.headhunt
                ? "Kênh Tuyển hộ đang tạm đóng nên việc của kênh này chưa hiện. Khi có việc mới khớp, việc sẽ hiện ở đây; bạn cũng có thể nới bớt tiêu chí."
                : "Khi có việc mới khớp, việc sẽ hiện ở đây. Bạn cũng có thể nới bớt tiêu chí."
            }
            action={
              <Button asChild variant="outline" size="lg">
                <Link href={browse.href} prefetch={false}>
                  {browse.label}
                </Link>
              </Button>
            }
          />
        </div>
      )}
    </section>
  ) : null;

  return (
    <>
      {header}
      {prefill || !alert ? (
        <>
          {form}
          {list}
        </>
      ) : (
        <>
          {list}
          {form}
        </>
      )}
    </>
  );
}

/** Một câu về email báo việc ở đầu danh sách việc khớp. */
const EMAIL_LINE: Record<AlertEmailState, string> = {
  off: "Email báo việc mới đang tắt.",
  on: "Email báo việc mới đang bật.",
  paused: "Email báo việc mới đang tạm ngừng.",
  reconsent: "Email báo việc mới đang tạm ngừng, chờ bạn đồng ý lại ở phần tiêu chí.",
  optout: "Email báo việc mới đang tạm ngừng vì bạn đã huỷ nhận email.",
  blocked: "Email báo việc mới đang ngừng.",
};

function CriteriaList({ lines }: { lines: string[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      {lines.map((line) => (
        <li key={line} className="break-words">
          {line}
        </li>
      ))}
    </ul>
  );
}

function JobRow({
  job,
  fresh,
  place,
  response,
}: {
  job: AlertJob;
  fresh: boolean;
  place: string;
  response?: ResponseBadge;
}) {
  const headhunt = job.channels.includes("headhunt");
  const affiliate = job.channels.includes("affiliate");
  // Tên việc là nội dung tin công khai: dùng làm từ khoá để mở đúng việc ở chợ Chia sẻ link
  const marketHref = `${MARKET}?${new URLSearchParams({ [MARKET_PARAMS.q]: job.title.slice(0, 80) })}`;
  return (
    <li className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
      <div className="flex flex-wrap items-start gap-3">
        <CompanyAvatar name={job.company} />
        <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
          <h3 className="text-base font-semibold break-words">{job.title}</h3>
          <p className="text-sm text-muted-foreground wrap-anywhere">
            {job.company} · {place} · {formatSalaryRange(job.salaryMin, job.salaryMax)}
            {job.deadline ? ` · Hạn ${formatDate(job.deadline)}` : ""}
          </p>
          <ResponseLine badge={response} />
          <div className="flex flex-wrap items-center gap-2">
            {fresh ? <ToneBadge tone="success">Mới</ToneBadge> : null}
            {job.replacement ? <ToneBadge tone="warning">Ưu tiên · cần người thay thế</ToneBadge> : null}
            {ALERT_CHANNELS.filter((ch) => job.channels.includes(ch.key)).map((ch) => (
              <ToneBadge key={ch.key} tone="neutral">
                {ch.label}
              </ToneBadge>
            ))}
            <span className="text-sm text-muted-foreground">Mở từ {formatDate(job.availableAt)}</span>
          </div>
        </div>
        <div className="flex flex-col rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 sm:items-end">
          <span className="text-xs text-muted-foreground">Bạn nhận dự kiến</span>
          <span className="font-mono text-xl font-semibold text-primary tabular">{money(job.commissionVnd)}</span>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button asChild variant="ghost" size="lg">
          <Link href={`/viec-lam/${job.slug}`} prefetch={false} aria-label={`Xem tin ${job.title}`}>
            Xem tin
          </Link>
        </Button>
        {affiliate ? (
          <Button asChild variant="outline" size="lg">
            <Link href={marketHref} prefetch={false} aria-label={`Mở ở Việc để chia sẻ: ${job.title}`}>
              Mở ở Việc để chia sẻ
            </Link>
          </Button>
        ) : null}
        {headhunt ? (
          <Button asChild variant="outline" size="lg">
            <Link href={`${HEADHUNT}/${job.postingId}`} prefetch={false} aria-label={`Mở việc tuyển hộ: ${job.title}`}>
              Mở việc tuyển hộ
            </Link>
          </Button>
        ) : null}
      </div>
    </li>
  );
}
