import Link from "next/link";
import {
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  Location01Icon,
  SparklesIcon,
  UserMultipleIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/page";
import { fieldIcon } from "@/components/jobs/field-icon";
import { FeaturedJobs } from "@/components/jobs/featured-jobs";
import { HomeHandbook } from "@/components/handbook/home-handbook";
import { HomeNumbers } from "@/components/jobs/home-numbers";
import { HomeTop } from "@/components/jobs/home-top";
import { LogoMarquee } from "@/components/jobs/logo-marquee";
import { MarketPanel } from "@/components/jobs/market-panel";
import type { MapTiles } from "@/components/jobs/job-street-map";
import { CompanyAvatar, JobCard, SampleDataNotice } from "@/components/jobs/job-card";
import { formatNumber } from "@/lib/format";
import type { HandbookSummary } from "@/lib/handbook";
import {
  jobsHref,
  type FieldOption,
  type JobCompany,
  type JobSummary,
  type MapJobsResult,
  type MarketToday,
  type ProvinceStat,
} from "@/lib/jobboard";

function SectionHeading({
  id,
  title,
  description,
  href,
  linkLabel,
}: {
  id: string;
  title: string;
  description: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 px-1">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-2xl font-semibold tracking-tight">
          {title}
        </h2>
        <p className="text-[15px] text-muted-foreground">{description}</p>
      </div>
      {href && linkLabel ? (
        <Link
          href={href}
          prefetch={false}
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          {linkLabel} <Icon icon={ArrowRight01Icon} />
        </Link>
      ) : null}
    </div>
  );
}

/** Nội dung trang chủ tuyển dụng - chỉ hiển thị, dữ liệu do trang truyền vào. */
export function HomeView({
  stats,
  fields,
  totals,
  jobs,
  fieldStats,
  companies,
  market,
  articles,
  initialMap,
  tiles,
  askBeforeLoad,
  sample,
}: {
  stats: ProvinceStat[];
  /** Ngành cho ô tìm kiếm */
  fields: FieldOption[];
  totals: { jobs: number; companies: number; provinces: number };
  jobs: { featured: JobSummary[]; latest: JobSummary[] };
  fieldStats: Array<FieldOption & { count: number }>;
  companies: Array<JobCompany & { jobCount: number; provinceNames: string[] }>;
  market: MarketToday;
  /** Bài cẩm nang cho khối ở trang chủ (bài đầu hiện lớn) */
  articles: HandbookSummary[];
  /** Chấm việc làm của tỉnh mở sẵn trên bản đồ đường phố */
  initialMap: MapJobsResult;
  tiles: MapTiles;
  /** Cài đặt map.askBeforeLoad */
  askBeforeLoad: boolean;
  /** true = đang dùng dữ liệu minh hoạ → hiện ghi chú */
  sample: boolean;
}) {
  const activeFields = fieldStats.filter((f) => f.count > 0).slice(0, 10);

  return (
    <>
      <HomeTop
        stats={stats}
        fields={fields}
        fieldStats={fieldStats}
        totals={totals}
        initialMap={initialMap}
        tiles={tiles}
        askBeforeLoad={askBeforeLoad}
      />
      <div className="mx-auto flex w-full max-w-page flex-col gap-12 px-3 pt-4 md:gap-16 md:px-4">
        <div className="flex flex-col gap-4">
          {sample ? <SampleDataNotice /> : null}
          <LogoMarquee companies={companies} />
        </div>

        {totals.jobs === 0 ? (
          <section className="rounded-2xl border bg-card">
            <EmptyState
              title="Chưa có tin tuyển dụng"
              description="Tin mới sẽ xuất hiện ở đây ngay khi nhà tuyển dụng đăng. Trong lúc chờ, bạn chuẩn bị CV trước nhé."
              action={
                <Button asChild size="lg">
                  <Link href="/cv-ai">Tạo CV bằng AI</Link>
                </Button>
              }
            />
          </section>
        ) : null}

        {jobs.featured.length ? <FeaturedJobs jobs={jobs.featured} /> : null}

        {activeFields.length ? (
          <section aria-labelledby="nganh-nghe" className="reveal flex flex-col gap-5">
            <SectionHeading
              id="nganh-nghe"
              title="Ngành đang tuyển nhiều"
              description="Chọn ngành để xem ngay các vị trí đang mở."
            />
            <ul className="reveal-grid grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
              {activeFields.map((f) => (
                <li key={f.slug}>
                  <Link
                    href={jobsHref({ field: f.slug })}
                    prefetch={false}
                    className="group lift flex h-full flex-col gap-3 rounded-2xl border bg-card p-4 outline-none transition-colors hover:border-primary/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <span className="flex size-10 items-center justify-center rounded-2xl bg-primary/10 text-primary transition-transform duration-300 motion-safe:group-hover:scale-110">
                      <Icon icon={fieldIcon(f.slug)} size={20} />
                    </span>
                    <span className="text-sm leading-snug font-semibold group-hover:text-primary">{f.name}</span>
                    <span className="mt-auto text-sm text-muted-foreground">
                      <span className="tabular font-medium text-foreground">{formatNumber(f.count)}</span> việc làm
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {jobs.latest.length ? (
          <section aria-labelledby="viec-moi" className="reveal flex flex-col gap-5">
            <SectionHeading
              id="viec-moi"
              title="Việc làm mới đăng"
              description="Cập nhật theo thời gian đăng tin, mới nhất ở trên."
              href={jobsHref({})}
              linkLabel="Xem thêm việc mới"
            />
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {jobs.latest.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
            </div>
          </section>
        ) : null}

        {totals.jobs > 0 ? <MarketPanel market={market} /> : null}

        {companies.length ? (
          <section aria-labelledby="cong-ty" className="reveal flex flex-col gap-5">
            <SectionHeading
              id="cong-ty"
              title="Công ty đang tuyển nhiều"
              description="Xem các vị trí đang mở của từng công ty."
            />
            <ul className="reveal-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {companies.slice(0, 8).map((c) => (
                <li key={c.slug}>
                  <Link
                    href={jobsHref({ company: c.slug })}
                    prefetch={false}
                    className="group lift flex h-full flex-col gap-3 rounded-2xl border bg-card p-4 outline-none transition-colors hover:border-primary/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <span className="flex items-center gap-3">
                      <CompanyAvatar name={c.name} logo={c.logo} mark={c.mark} size={52} />
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold group-hover:text-primary">
                          {c.name}
                        </span>
                        <span className="block truncate text-sm text-muted-foreground">{c.fieldName}</span>
                      </span>
                    </span>
                    <span className="flex flex-col gap-1 text-sm text-muted-foreground">
                      {c.size ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Icon icon={UserMultipleIcon} size={15} /> {c.size}
                        </span>
                      ) : null}
                      <span className="inline-flex items-center gap-1.5">
                        <Icon icon={Location01Icon} size={15} />
                        <span className="truncate">{c.provinceNames.join(", ")}</span>
                      </span>
                    </span>
                    <span className="mt-auto text-sm font-semibold text-primary">
                      <span className="tabular">{formatNumber(c.jobCount)}</span> việc đang tuyển
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <HomeHandbook articles={articles} />
      </div>

      {/* Khối con số trải hết chiều rộng màn hình nên nằm ngoài khung max-w-page */}
      {totals.jobs > 0 ? (
        <HomeNumbers totals={totals} fieldCount={fieldStats.filter((f) => f.count > 0).length} sample={sample} />
      ) : null}

      <div className="mx-auto mt-12 w-full max-w-page px-3 md:mt-16 md:px-4">
        <section
          aria-labelledby="cv-ai"
          className="reveal bg-brand-gradient grid items-center gap-6 rounded-3xl p-6 text-white md:grid-cols-[1.3fr_1fr] md:p-10"
        >
          <div className="flex flex-col gap-4">
            <p className="inline-flex w-fit items-center gap-2 rounded-4xl bg-black/15 px-3 py-1 text-sm font-medium">
              <Icon icon={SparklesIcon} /> Tạo CV bằng AI
            </p>
            <h2 id="cv-ai" className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">
              Thấy việc ưng ý? Tạo CV khớp đúng vị trí đó trong vài phút
            </h2>
            <p className="max-w-xl text-[15px] text-white/90">
              Dán mô tả công việc, chọn mẫu - hệ thống sắp xếp kinh nghiệm thật của bạn cho khớp tiêu chí tuyển dụng.
              Không bịa thêm bất cứ điều gì.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                asChild
                size="lg"
                className="h-11 bg-white px-5 text-base text-(--brand-from) hover:bg-white/90 focus-visible:ring-white/70"
              >
                <Link href="/cv-ai">
                  Xem cách tạo CV <Icon icon={ArrowRight01Icon} />
                </Link>
              </Button>
            </div>
          </div>
          <ul className="flex flex-col gap-3 text-[15px]">
            {[
              "AI chỉ đọc mô tả công việc - không nhận dữ liệu cá nhân của bạn.",
              "Mọi dữ kiện trong CV lấy từ hồ sơ bạn nhập.",
              "Tải PDF chuẩn ATS, sửa lại bất cứ lúc nào.",
            ].map((t) => (
              <li key={t} className="flex gap-3">
                <Icon icon={CheckmarkCircle02Icon} size={20} className="mt-0.5" />
                {t}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
