import Link from "next/link";
import { resumeHref } from "@/lib/resume-path";
import {
  ArrowRight01Icon,
  Briefcase01Icon,
  Calendar03Icon,
  ArrowDown01Icon,
  Clock01Icon,
  FireIcon,
  Globe02Icon,
  InformationCircleIcon,
  Location01Icon,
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
import { ReportJobDialog } from "@/components/jobs/report-job";
import { SaveJobButton } from "@/components/jobs/saved-jobs";
import { ShareButtons } from "@/components/share-buttons";
import { RichBlocks } from "@/components/jobs/rich-blocks";
import { formatDate, formatNumber, formatSalaryRange } from "@/lib/format";
import {
  RESPONSE_PROMPT_DAYS,
  RESPONSE_WINDOW_DAYS,
  responseBadgeLabel,
  responseRateText,
  responseTotalText,
  type ResponseBadge,
} from "@/lib/hiring";
import { cn } from "@/lib/utils";
import { StickyApply } from "./sticky-apply";
import {
  JOB_LEVEL_LABELS,
  JOB_TYPE_LABELS,
  companyHref,
  experienceLabel,
  jobLocationLabel,
  jobsHref,
  type Job,
  type JobSummary,
} from "@/lib/jobboard";

function KeyFact({
  icon,
  label,
  value,
  note,
}: {
  icon: IconType;
  label: string;
  value: React.ReactNode;
  /** Dòng giải thích nhỏ dưới giá trị (vd mức lương thoả thuận) */
  note?: string;
}) {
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
      {note ? <dd className="text-xs text-muted-foreground">{note}</dd> : null}
    </div>
  );
}

/**
 * Cách ứng tuyển: sharejob.vn là cách duy nhất (không còn email hay đường dẫn nhận hồ sơ riêng của doanh nghiệp).
 * Tin chưa nhận hồ sơ (tin cũ chưa cập nhật, tin đã hết hạn) vẫn hiện khung này để người xem biết lý do.
 */
function HowToApply({
  job,
  reportEmail,
  applyHref,
  response,
}: {
  job: Job;
  response: ResponseBadge | null;
  reportEmail: string | null;
  /** Đường dẫn nộp hồ sơ qua sharejob.vn; null = tin này không nhận hồ sơ (tin cũ chưa cập nhật, hết hạn) */
  applyHref: string | null;
}) {
  const company = job.company.name;
  return (
    <section id="cach-ung-tuyen" className="scroll-mt-24">
      <Panel
        title={applyHref ? "Cách ứng tuyển" : "Lưu ý khi tìm việc"}
        description={applyHref ? `Bạn nộp hồ sơ ngay trên sharejob.vn, ${company} sẽ nhận hồ sơ của bạn.` : undefined}
      >
        <div className="flex flex-col gap-3 text-[15px]">
          {applyHref ? (
            <p className="flex gap-2.5">
              <Icon icon={SentIcon} size={18} className="mt-1 shrink-0 text-muted-foreground" />
              <span className="min-w-0">
                Chọn CV của bạn rồi nộp ở{" "}
                <a href={applyHref} className="font-medium text-primary hover:underline">
                  trang ứng tuyển
                </a>
                . Bạn đăng nhập, xem rõ thông tin được chia sẻ rồi mới bấm nộp. sharejob.vn chuyển hồ sơ tới {company},
                bạn theo dõi trạng thái ở mục “Việc đã ứng tuyển”.
              </span>
            </p>
          ) : null}
          {/* Trang công khai chỉ nêu số liệu khi đủ để nói "thường"; tỉ lệ thấp không đưa lên trang được lập chỉ mục */}
          {applyHref && response && response.days !== null ? (
            <p className="flex gap-2.5">
              <Icon icon={Clock01Icon} size={18} className="mt-1 shrink-0 text-muted-foreground" />
              <span className="min-w-0">
                Trong {RESPONSE_WINDOW_DAYS} ngày qua, {company} đã phản hồi trên sharejob.vn{" "}
                <strong className="font-semibold">{responseRateText(response)}</strong> hồ sơ, thường trong{" "}
                {formatNumber(response.days)} ngày. Số liệu tính trên {responseTotalText(response)}. Phản hồi nghĩa là
                nhà tuyển dụng đưa hồ sơ vào danh sách rút gọn, mời phỏng vấn, đề nghị, nhận việc hoặc báo chưa phù hợp
                trên sharejob.vn; liên hệ ngoài sharejob.vn không được tính. Đây không phải cam kết cho hồ sơ của bạn.
              </span>
            </p>
          ) : null}
          <p role="note" className="flex gap-2.5 rounded-2xl bg-muted/60 p-3 text-sm text-muted-foreground">
            <Icon icon={InformationCircleIcon} size={18} className="mt-0.5 shrink-0" />
            <span>
              Bạn không phải trả bất kỳ khoản phí nào để ứng tuyển. Nếu bị yêu cầu đặt cọc hay đóng tiền, đừng chuyển.
              Tin đã được duyệt nội dung, nhưng bạn vẫn nên tự kiểm tra công ty trước khi gửi hồ sơ.
              {reportEmail ? (
                <>
                  {" "}
                  <ReportJobDialog slug={job.slug} title={job.title} email={reportEmail} variant="link" />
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
  response = null,
  shareUrl = null,
  companyTagline = "",
}: {
  job: Job;
  related: JobSummary[];
  sample: boolean;
  /** Tỉ lệ phản hồi hồ sơ của nhà tuyển dụng (Admin bật mới có). */
  response?: ResponseBadge | null;
  /** Hộp thư nhận báo cáo tin vi phạm. */
  reportEmail?: string | null;
  /** Tin nhận hồ sơ qua sharejob.vn (cách ứng tuyển duy nhất; tin minh hoạ, tin nhập sẵn và tin cũ chưa cập nhật thì không). */
  applyOnline?: boolean;
  /** Địa chỉ đầy đủ của tin để chia sẻ; null = không hiện nút (tin minh hoạ). */
  shareUrl?: string | null;
  /** Câu giới thiệu ngắn công ty tự viết ở trang công ty (đã duyệt); rỗng = chưa có. */
  companyTagline?: string;
}) {
  const expired = new Date(job.deadline).getTime() < Date.now();
  const applyHref = applyOnline && !expired && !sample ? resumeHref(`/app/ung-tuyen/${job.slug}`) : null;

  const negotiable = job.salaryMin === null && job.salaryMax === null;
  const salaryNote = negotiable ? "Trao đổi trực tiếp với nhà tuyển dụng" : "Triệu đồng/tháng";

  const responseLabel = responseBadgeLabel(response);
  const responsePrompt = !!response && response.days !== null && response.days <= RESPONSE_PROMPT_DAYS;
  const info: Array<[string, React.ReactNode]> = [
    ["Mức lương", formatSalaryRange(job.salaryMin, job.salaryMax)],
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

      {/* Màn rộng: cột nút chia sẻ đứng bên trái và trượt theo khi đọc; màn hẹp: hàng ngang ở đầu tin */}
      <div className={shareUrl ? "xl:grid xl:grid-cols-[auto_minmax(0,1fr)] xl:gap-4" : undefined}>
        {shareUrl ? (
          <div className="sticky top-24 hidden self-start xl:block">
            <ShareButtons url={shareUrl} title={job.title} vertical />
          </div>
        ) : null}
        <div className="flex min-w-0 flex-col gap-5">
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
                  {applyHref && responseLabel ? (
                    <Badge
                      asChild
                      variant="secondary"
                      className={cn(
                        "h-6 px-2.5",
                        // Chỉ tô màu "tốt" khi thật sự nhanh; chậm hơn thì để trung tính, không khen
                        responsePrompt && "bg-success/15 text-success-foreground [a]:hover:bg-success/25",
                      )}
                    >
                      {/* Cách tính và tỉ lệ nằm ở mục Cách ứng tuyển bên dưới */}
                      <a href="#cach-ung-tuyen" aria-label={`${responseLabel}. Xem cách tính`}>
                        <Icon icon={Clock01Icon} /> {responseLabel} <Icon icon={ArrowDown01Icon} />
                      </a>
                    </Badge>
                  ) : null}
                </div>
                <h1 className="text-2xl font-semibold tracking-tight text-balance break-words md:text-[28px]">
                  {job.title}
                </h1>
                <p className="text-[15px] text-muted-foreground">
                  <Link
                    href={companyHref(job.company)}
                    prefetch={false}
                    className="font-medium text-foreground hover:text-primary"
                  >
                    {job.company.name}
                  </Link>{" "}
                  · Đăng ngày {formatDate(job.postedAt)}
                </p>
              </div>
            </div>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KeyFact
                icon={Money03Icon}
                label="Mức lương"
                value={formatSalaryRange(job.salaryMin, job.salaryMax)}
                note={salaryNote}
              />
              <KeyFact icon={Location01Icon} label="Nơi làm việc" value={jobLocationLabel(job.provinces)} />
              <KeyFact icon={Briefcase01Icon} label="Kinh nghiệm" value={experienceLabel(job.experienceYears)} />
              <KeyFact
                icon={Calendar03Icon}
                label="Hạn nộp hồ sơ"
                value={expired ? "Đã hết hạn" : formatDate(job.deadline)}
              />
            </dl>
            {job.receivedByPlatform ? (
              <p role="note" className="rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
                sharejob.vn đăng tin này theo đề nghị của {job.company.name} và nhận hồ sơ thay. Hồ sơ của bạn được
                sharejob.vn xem rồi gửi cho {job.company.name}.
              </p>
            ) : null}
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {applyHref ? (
                <Button asChild variant="brand" size="lg" className="h-11 px-6 text-base">
                  <a id="nut-ung-tuyen" href={applyHref}>
                    <Icon icon={SentIcon} /> Ứng tuyển qua sharejob.vn
                  </a>
                </Button>
              ) : sample ? (
                <ApplyButton className="h-11 px-6 text-base" />
              ) : (
                <p
                  role="note"
                  className="flex items-start gap-2 rounded-2xl border border-dashed bg-card/60 px-4 py-3 text-sm text-muted-foreground"
                >
                  <Icon icon={InformationCircleIcon} size={18} className="mt-0.5 shrink-0" />
                  <span>
                    {expired
                      ? "Tin đã hết hạn nộp hồ sơ."
                      : "Tin này chưa nhận hồ sơ trên sharejob.vn. Bạn xem thêm các việc khác nhé."}
                  </span>
                </p>
              )}
              <Button asChild variant="outline" size="lg" className="h-11 px-5 text-base">
                <a href={resumeHref(`/app/tao-cv?viec=${job.slug}`)}>
                  <Icon icon={SparklesIcon} /> Tạo CV theo việc này
                </a>
              </Button>
              <SaveJobButton jobId={job.id} slug={job.slug} title={job.title} variant="full" />
            </div>
            {shareUrl ? (
              <div className="flex items-center gap-3 xl:hidden">
                <span className="text-sm text-muted-foreground">Chia sẻ</span>
                <ShareButtons url={shareUrl} title={job.title} />
              </div>
            ) : null}
          </header>

          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="reveal-grid flex min-w-0 flex-col gap-5">
              {job.description.length ? (
                <Panel title="Mô tả công việc">
                  <RichBlocks blocks={job.description} />
                </Panel>
              ) : null}
              {job.requirements.length || job.skills.length ? (
                <Panel title="Yêu cầu ứng viên">
                  <div className="flex flex-col gap-4">
                    {job.requirements.length ? <RichBlocks blocks={job.requirements} /> : null}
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
                  <RichBlocks blocks={job.benefits} />
                </Panel>
              ) : null}
              {job.aiAssisted ? (
                <p className="-mt-2 text-xs text-muted-foreground">
                  Nội dung được hỗ trợ bởi AI · người đăng tin đã đọc lại và chịu trách nhiệm về nội dung.
                </p>
              ) : null}
              {sample ? null : (
                <HowToApply job={job} reportEmail={reportEmail} applyHref={applyHref} response={response} />
              )}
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
              {sample || !reportEmail ? null : (
                <Panel
                  title="Tin này có vấn đề?"
                  description="Thu phí, thông tin sai lệch, giả mạo hay dấu hiệu lừa đảo."
                >
                  <ReportJobDialog slug={job.slug} title={job.title} email={reportEmail} />
                </Panel>
              )}
              <Panel title="Về công ty">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <CompanyAvatar name={job.company.name} logo={job.company.logo} mark={job.company.mark} size={52} />
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-semibold">{job.company.name}</p>
                      <p className="truncate text-sm text-muted-foreground">{job.company.fieldName}</p>
                    </div>
                  </div>
                  {companyTagline || job.company.about ? (
                    <p className="text-sm text-muted-foreground">{companyTagline || job.company.about}</p>
                  ) : null}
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
                    href={companyHref(job.company)}
                    prefetch={false}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                  >
                    Xem trang công ty <Icon icon={ArrowRight01Icon} />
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
      </div>

      {/* Màn hẹp: nút ứng tuyển luôn trong tầm tay khi đọc tin (màn rộng đã có ở đầu trang) */}
      {applyHref ? (
        <StickyApply watchId="nut-ung-tuyen">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold">
            {formatSalaryRange(job.salaryMin, job.salaryMax)}
          </p>
          <Button asChild variant="brand" size="lg" className="h-11 px-6 text-base">
            <a href={applyHref}>
              <Icon icon={SentIcon} /> Ứng tuyển ngay
            </a>
          </Button>
        </StickyApply>
      ) : null}
    </div>
  );
}
