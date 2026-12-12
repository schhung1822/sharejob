import Link from "next/link";
import { resumeHref } from "@/lib/resume-path";
import {
  ArrowRight01Icon,
  Briefcase01Icon,
  Calendar03Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  FireIcon,
  Globe02Icon,
  InformationCircleIcon,
  LinkSquare02Icon,
  Location01Icon,
  Mail01Icon,
  Money03Icon,
  SentIcon,
  SparklesIcon,
  StarIcon,
  UserMultipleIcon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon, type IconType } from "@/components/icon";
import { Panel } from "@/components/page";
import { ApplyButton } from "@/components/jobs/apply-button";
import { CompanyAvatar, JobCard, SampleDataNotice } from "@/components/jobs/job-card";
import { formatDate, formatNumber, formatRelative, formatSalaryRange } from "@/lib/format";
import {
  JOB_LEVEL_LABELS,
  JOB_TYPE_LABELS,
  experienceLabel,
  jobLocationLabel,
  jobsHref,
  type Job,
  type JobSummary,
} from "@/lib/jobboard";

function KeyFact({ icon, label, value }: { icon: IconType; label: string; value: React.ReactNode }) {
  return (
    <div className="relative flex min-h-10 min-w-0 flex-col justify-center pl-13">
      <dt className="text-xs text-muted-foreground">
        <span
          aria-hidden
          className="absolute top-1/2 left-0 flex size-10 -translate-y-1/2 items-center justify-center rounded-2xl bg-primary/10 text-primary"
        >
          <Icon icon={icon} size={20} />
        </span>
        {label}
      </dt>
      <dd className="truncate text-[15px] font-semibold">{value}</dd>
    </div>
  );
}

function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2.5 text-[15px] leading-relaxed">
      {items.map((t) => (
        <li key={t} className="flex gap-2.5">
          <Icon icon={CheckmarkCircle02Icon} size={18} className="mt-1 text-success-foreground" />
          {t}
        </li>
      ))}
    </ul>
  );
}

/**
 * Cách nộp hồ sơ do nhà tuyển dụng công bố (email, đường dẫn) và, khi tin nhận hồ sơ qua sharejob.vn, lối nộp ngay trên
 * trang. Với tin không bật nhận hồ sơ trực tuyến, sharejob.vn không nhận hồ sơ thay doanh nghiệp.
 */
function HowToApply({
  job,
  reportEmail,
  applyHref,
}: {
  job: Job;
  reportEmail: string | null;
  /** Đường dẫn nộp hồ sơ qua sharejob.vn; null = tin này không nhận hồ sơ trực tuyến */
  applyHref: string | null;
}) {
  const apply = job.apply ?? { email: null, url: null };
  const company = job.company.name;
  const reportHref = reportEmail
    ? `mailto:${reportEmail}?subject=${encodeURIComponent(`Báo cáo tin tuyển dụng: ${job.slug}`)}`
    : null;
  return (
    <section id="ung-tuyen" className="scroll-mt-24">
      <Panel
        title="Cách ứng tuyển"
        description={
          applyHref
            ? apply.email || apply.url
              ? `Bạn nộp hồ sơ ngay trên sharejob.vn hoặc gửi trực tiếp cho ${company}.`
              : `Bạn nộp hồ sơ ngay trên sharejob.vn, ${company} sẽ nhận hồ sơ của bạn.`
            : `Bạn gửi hồ sơ trực tiếp cho ${company}.`
        }
      >
        <div className="flex flex-col gap-3 text-[15px]">
          {applyHref ? (
            <p className="flex gap-2.5">
              <Icon icon={SentIcon} size={18} className="mt-1 shrink-0 text-muted-foreground" />
              <span className="min-w-0">
                Chọn một CV bạn đã tạo rồi nộp tại{" "}
                <a href={applyHref} className="font-medium text-primary hover:underline">
                  Ứng tuyển qua sharejob.vn
                </a>
                . Bạn đăng nhập, xem rõ thông tin được chia sẻ rồi mới bấm nộp.
              </span>
            </p>
          ) : null}
          {apply.email ? (
            <p className="flex gap-2.5">
              <Icon icon={Mail01Icon} size={18} className="mt-1 shrink-0 text-muted-foreground" />
              <span className="min-w-0">
                Gửi CV tới{" "}
                <a href={`mailto:${apply.email}`} className="font-medium break-all text-primary hover:underline">
                  {apply.email}
                </a>
              </span>
            </p>
          ) : null}
          {apply.url ? (
            <p className="flex gap-2.5">
              <Icon icon={LinkSquare02Icon} size={18} className="mt-1 shrink-0 text-muted-foreground" />
              <span className="min-w-0">
                Nộp tại{" "}
                <a
                  href={apply.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow ugc"
                  className="font-medium break-all text-primary hover:underline"
                >
                  {apply.url}
                </a>
              </span>
            </p>
          ) : null}
          <p role="note" className="flex gap-2.5 rounded-2xl bg-muted/60 p-3 text-sm text-muted-foreground">
            <Icon icon={InformationCircleIcon} size={18} className="mt-0.5 shrink-0" />
            <span>
              Bạn không phải trả bất kỳ khoản phí nào để ứng tuyển. Nếu bị yêu cầu đặt cọc hay đóng tiền, đừng chuyển.
              Tin đã được duyệt nội dung, nhưng bạn vẫn nên tự kiểm tra công ty trước khi gửi hồ sơ.
              {reportHref ? (
                <>
                  {" "}
                  <a href={reportHref} className="font-medium text-primary hover:underline">
                    Báo cáo tin này
                  </a>
                </>
              ) : null}
            </span>
          </p>
        </div>
      </Panel>
    </section>
  );
}

/** Trang chi tiết việc làm - chỉ hiển thị. */
export function JobDetailView({
  job,
  related,
  sample,
  reportEmail = null,
  applyOnline = false,
}: {
  job: Job;
  related: JobSummary[];
  sample: boolean;
  /** Hộp thư nhận báo cáo tin vi phạm. */
  reportEmail?: string | null;
  /** Tin nhận hồ sơ qua sharejob.vn VÀ công tắc tổng jobs.applicationsEnabled đang bật (trang quyết định, không phải tin minh hoạ). */
  applyOnline?: boolean;
}) {
  const expired = new Date(job.deadline).getTime() < Date.now();
  const applyHref = applyOnline && !expired && !sample ? resumeHref(`/app/ung-tuyen/${job.slug}`) : null;
  const hasExternalApply = Boolean(job.apply && (job.apply.email || job.apply.url));

  const info: Array<[string, React.ReactNode]> = [
    ["Cấp bậc", JOB_LEVEL_LABELS[job.level]],
    ["Hình thức", JOB_TYPE_LABELS[job.type]],
    ...(job.headcount > 0
      ? [["Số lượng tuyển", `${formatNumber(job.headcount)} người`] as [string, React.ReactNode]]
      : []),
    ["Ngành", job.field.name],
    ["Ngày đăng", formatDate(job.postedAt)],
    ["Hạn nộp hồ sơ", formatDate(job.deadline)],
  ];

  return (
    <div className="mx-auto flex w-full max-w-page flex-col gap-5 px-3 pt-5 md:px-4 md:pt-8">
      <nav aria-label="Đường dẫn" className="px-1 text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/viec-lam" prefetch={false} className="hover:text-foreground">
              Việc làm
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href={jobsHref({ field: job.field.slug })} prefetch={false} className="hover:text-foreground">
              {job.field.name}
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="max-w-[60vw] truncate text-foreground">
            {job.title}
          </li>
        </ol>
      </nav>

      {sample ? <SampleDataNotice /> : null}

      <header className="flex flex-col gap-5 rounded-3xl border bg-card p-5 md:p-7">
        <div className="flex gap-4">
          <CompanyAvatar
            name={job.company.name}
            logo={job.company.logo}
            mark={job.company.mark}
            size={72}
            className="hidden sm:flex"
          />
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap gap-1.5">
              {job.featured ? (
                <Badge className="bg-brand-blue/10 text-brand-blue-foreground">
                  <Icon icon={StarIcon} /> Nổi bật
                </Badge>
              ) : null}
              {job.urgent ? (
                <Badge className="bg-warning/20 text-warning-foreground">
                  <Icon icon={FireIcon} /> Tuyển gấp
                </Badge>
              ) : null}
              <Badge variant="secondary">{JOB_TYPE_LABELS[job.type]}</Badge>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-balance break-words md:text-[28px]">
              {job.title}
            </h1>
            <p className="text-[15px] text-muted-foreground">
              <Link
                href={jobsHref({ company: job.company.slug })}
                prefetch={false}
                className="font-medium text-foreground hover:text-primary"
              >
                {job.company.name}
              </Link>{" "}
              · Đăng {formatRelative(job.postedAt)}
            </p>
          </div>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KeyFact icon={Money03Icon} label="Mức lương" value={formatSalaryRange(job.salaryMin, job.salaryMax)} />
          <KeyFact icon={Location01Icon} label="Nơi làm việc" value={jobLocationLabel(job.provinces)} />
          <KeyFact icon={Briefcase01Icon} label="Kinh nghiệm" value={experienceLabel(job.experienceYears)} />
          <KeyFact
            icon={Calendar03Icon}
            label="Hạn nộp hồ sơ"
            value={expired ? "Đã hết hạn" : formatDate(job.deadline)}
          />
        </dl>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {applyHref ? (
            <>
              <Button asChild variant="brand" size="lg" className="h-11 px-6 text-base">
                <a href={applyHref}>
                  <Icon icon={SentIcon} /> Ứng tuyển qua sharejob.vn
                </a>
              </Button>
              {hasExternalApply ? (
                <Button asChild variant="outline" size="lg" className="h-11 px-5 text-base">
                  <a href="#ung-tuyen">Cách ứng tuyển khác</a>
                </Button>
              ) : null}
            </>
          ) : hasExternalApply ? (
            <Button asChild variant="brand" size="lg" className="h-11 px-6 text-base">
              <a href="#ung-tuyen">
                <Icon icon={SentIcon} /> Xem cách ứng tuyển
              </a>
            </Button>
          ) : (
            <ApplyButton sample={sample} className="h-11 px-6 text-base" />
          )}
          <Button asChild variant="outline" size="lg" className="h-11 px-5 text-base">
            <a href={resumeHref(`/app/tao-cv?viec=${job.slug}`)}>
              <Icon icon={SparklesIcon} /> Tạo CV theo việc này
            </a>
          </Button>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="reveal-grid flex min-w-0 flex-col gap-5">
          {job.description.length ? (
            <Panel title="Mô tả công việc">
              <BulletList items={job.description} />
            </Panel>
          ) : null}
          {job.requirements.length || job.skills.length ? (
            <Panel title="Yêu cầu ứng viên">
              <div className="flex flex-col gap-4">
                {job.requirements.length ? <BulletList items={job.requirements} /> : null}
                {job.skills.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {job.skills.map((s) => (
                      <Badge key={s} variant="secondary" className="h-6 px-2.5">
                        {s}
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </div>
            </Panel>
          ) : null}
          {job.benefits.length ? (
            <Panel title="Quyền lợi">
              <BulletList items={job.benefits} />
            </Panel>
          ) : null}
          {hasExternalApply || applyHref ? (
            <HowToApply job={job} reportEmail={reportEmail} applyHref={applyHref} />
          ) : null}
          <Panel title="Nơi làm việc và thời gian">
            <ul className="flex flex-col gap-3 text-[15px]">
              <li className="flex gap-2.5">
                <Icon icon={Location01Icon} size={18} className="mt-1 text-muted-foreground" />
                <span>
                  <span className="sr-only">Nơi làm việc: </span>
                  {[job.address, job.provinces.map((p) => p.name).join(", ")].filter(Boolean).join(" · ")}
                </span>
              </li>
              {job.workingTime ? (
                <li className="flex gap-2.5">
                  <Icon icon={Clock01Icon} size={18} className="mt-1 text-muted-foreground" />
                  <span>
                    <span className="sr-only">Thời gian làm việc: </span>
                    {job.workingTime}
                  </span>
                </li>
              ) : null}
            </ul>
          </Panel>
        </div>

        <aside className="reveal-grid flex flex-col gap-5 lg:sticky lg:top-24">
          <Panel title="Thông tin chung">
            <dl className="flex flex-col gap-3 text-sm">
              {info.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel title="Về công ty">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <CompanyAvatar name={job.company.name} logo={job.company.logo} mark={job.company.mark} size={52} />
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold">{job.company.name}</p>
                  <p className="truncate text-sm text-muted-foreground">{job.company.fieldName}</p>
                </div>
              </div>
              {job.company.about ? <p className="text-sm text-muted-foreground">{job.company.about}</p> : null}
              {job.company.size ? (
                <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Icon icon={UserMultipleIcon} size={15} /> {job.company.size}
                </p>
              ) : null}
              {job.company.website ? (
                <a
                  href={job.company.website}
                  target="_blank"
                  rel="noopener noreferrer nofollow ugc"
                  className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground hover:text-primary"
                >
                  <Icon icon={Globe02Icon} size={15} className="shrink-0" />
                  <span className="truncate">{job.company.website.replace(/^https?:\/\/(www\.)?/i, "")}</span>
                </a>
              ) : null}
              <Link
                href={jobsHref({ company: job.company.slug })}
                prefetch={false}
                className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
              >
                Xem việc khác của công ty <Icon icon={ArrowRight01Icon} />
              </Link>
            </div>
          </Panel>
        </aside>
      </div>

      {related.length ? (
        <section aria-labelledby="viec-tuong-tu" className="flex flex-col gap-4 pt-4">
          <h2 id="viec-tuong-tu" className="reveal px-1 text-xl font-semibold tracking-tight">
            Việc làm tương tự
          </h2>
          <div className="reveal-grid grid gap-3 md:grid-cols-2">
            {related.map((j) => (
              <JobCard key={j.id} job={j} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
