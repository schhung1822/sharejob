import Link from "next/link";
import {
  ArrowRight01Icon,
  BookOpen01Icon,
  Location01Icon,
  MapsLocation01Icon,
  SecurityCheckIcon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { HomeHandbook } from "@/components/handbook/home-handbook";
import { Icon, type IconType } from "@/components/icon";
import { JobCard, SampleDataNotice } from "@/components/jobs/job-card";
import { JobSearchForm } from "@/components/jobs/job-search-form";
import { fieldIcon } from "@/components/jobs/field-icon";
import { AudienceCards } from "@/components/landing/audience-cards";
import { CandidateJourney, CompanyShowcase, CRITERIA_DEMOS, PrivacyFlow } from "@/components/landing/candidate";
import { CvCriteria } from "@/components/landing/cv-criteria";
import { CvFolderShowcase } from "@/components/landing/cv-folder";
import { order, ScrollProgress } from "@/components/landing/effects";
import { HeroTiles } from "@/components/landing/hero-backgrounds";
import { HeroMotion } from "@/components/landing/hero-motion";
import { CtaBand, Eyebrow, Faq, Section, SectionHeading, type FaqItem } from "@/components/landing/parts";
import { EmptyState } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import type { HandbookSummary } from "@/lib/handbook";
import { applyFaqAnswer } from "@/lib/job-application";
import { jobsHref, type FieldOption, type JobSummary, type ProvinceStat } from "@/lib/jobboard";
import { resumeHref } from "@/lib/resume-path";
import { cn } from "@/lib/utils";
import type { CompanyStat } from "@/server/jobboard/query";

const TEXT_LINK =
  "rounded-sm font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50";

const faqItems = (cvReview: boolean, applicationsEnabled: boolean): FaqItem[] => [
  {
    q: "Người tìm việc có phải trả phí không?",
    a: `Không. ${cvReview ? "Tìm việc, tạo CV và chấm CV" : "Tìm việc và tạo CV"} đều miễn phí. Nếu một tin đòi bạn đặt cọc hay đóng tiền để được nhận, đừng chuyển.`,
  },
  {
    q: "Tôi ứng tuyển bằng cách nào?",
    a: applyFaqAnswer(applicationsEnabled),
  },
  {
    q: "AI có đọc thông tin cá nhân của tôi không?",
    a: "Không. AI chỉ đọc mô tả công việc. Họ tên, số điện thoại và kinh nghiệm của bạn được ghép vào CV trên máy chủ, sau khi AI trả kết quả.",
  },
  {
    q: "CV do AI tạo có thêm thông tin không đúng không?",
    a: "Mọi dữ kiện trong CV lấy từ hồ sơ bạn nhập, AI không được tự thêm công ty, số năm hay thành tích. Bạn vẫn nên đọc lại trước khi gửi.",
  },
  {
    q: "Tôi muốn xoá dữ liệu của mình thì làm thế nào?",
    a: (
      <>
        Đăng nhập rồi mở{" "}
        <Link href="/app/quyen-du-lieu" prefetch={false} className={cn(TEXT_LINK, "underline")}>
          Quyền dữ liệu của tôi
        </Link>{" "}
        để tải về, sửa hoặc yêu cầu xoá tài khoản.
      </>
    ),
  },
];

function ToolCard({ icon, title, text, href }: { icon: IconType; title: string; text: string; href: string }) {
  return (
    <li>
      <Link
        href={href}
        prefetch={false}
        className="glow-card lift group flex h-full flex-col gap-3 rounded-3xl border bg-card p-6 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary motion-safe:transition-transform motion-safe:group-hover:scale-110">
          <Icon icon={icon} size={20} />
        </span>
        <h3 className="text-lg font-semibold group-hover:text-primary">{title}</h3>
        <p className="text-[15px] text-muted-foreground">{text}</p>
      </Link>
    </li>
  );
}

/**
 * Trang chủ = khu ứng viên: tìm việc, việc mới, công ty đang tuyển, ngành và khu vực, các bước xin việc,
 * chấm CV, cách giữ dữ liệu, ba bên của nền tảng, cẩm nang, hỏi đáp. Chỉ hiển thị, dữ liệu do trang truyền vào; mọi con số đếm từ tin đang hiển thị.
 */
export function HomeView({
  stats,
  fields,
  totals,
  jobs,
  companies,
  fieldStats,
  articles,
  sample,
  cvReview,
  postingEnabled,
  applicationsEnabled,
}: {
  stats: ProvinceStat[];
  /** Ngành cho ô tìm kiếm */
  fields: FieldOption[];
  totals: { jobs: number; companies: number; provinces: number };
  /** Tin đưa lên trang chủ: nổi bật trước, rồi tới tin mới */
  jobs: JobSummary[];
  /** Công ty đang có tin, nhiều việc nhất trước */
  companies: CompanyStat[];
  fieldStats: Array<FieldOption & { count: number }>;
  articles: HandbookSummary[];
  /** true = đang dùng dữ liệu minh hoạ → hiện ghi chú */
  sample: boolean;
  /** Cài đặt cvReview.enabled */
  cvReview: boolean;
  /** Cài đặt jobs.postingEnabled */
  postingEnabled: boolean;
  /** Cài đặt jobs.applicationsEnabled: quyết định câu trả lời "Tôi ứng tuyển bằng cách nào?" */
  applicationsEnabled: boolean;
}) {
  const activeFields = fieldStats.filter((f) => f.count > 0).slice(0, 11);
  const topProvinces = stats
    .filter((p) => !p.isRemote && p.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "vi"))
    .slice(0, 8);

  return (
    <div className="flex flex-col gap-16 md:gap-24">
      <ScrollProgress />
      <section aria-labelledby="hero-title" className="relative isolate">
        <HeroMotion>
          <HeroTiles />
          <div className="mx-auto grid w-full max-w-page items-center gap-10 px-4 pt-8 pb-14 md:px-6 md:pt-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col items-start gap-5">
              <div className="rise">
                <Eyebrow dot>
                  {totals.jobs > 0 ? (
                    <span>
                      <span className="tabular">{formatNumber(totals.jobs)}</span> việc{" "}
                      {sample ? "minh hoạ" : "đang tuyển"} ·{" "}
                      <span className="tabular whitespace-nowrap">{formatNumber(totals.provinces)} tỉnh/thành</span>
                    </span>
                  ) : (
                    "Dành cho người tìm việc"
                  )}
                </Eyebrow>
              </div>
              <h1
                id="hero-title"
                className="rise text-4xl font-bold tracking-tight text-balance md:text-5xl xl:text-6xl"
                style={order(1)}
              >
                Tìm việc làm hợp ý, <br />
                tạo CV <span className="text-brand-gradient">đúng vị trí đó.</span>
              </h1>
              <p className="rise max-w-xl text-base text-pretty text-muted-foreground md:text-lg" style={order(2)}>
                Lọc việc theo tỉnh/thành, ngành nghề và mức lương. Chọn được việc, bạn tạo ngay một CV khớp tin đó. Miễn
                phí cho người tìm việc.
              </p>
              <div className="rise w-full" style={order(3)}>
                <JobSearchForm provinces={stats} fields={fields} className="bg-card shadow-card-hover" />
              </div>
              {activeFields.length ? (
                <div className="rise flex flex-wrap items-center gap-2 text-sm" style={order(4)}>
                  <span className="text-muted-foreground">Đang tuyển nhiều:</span>
                  {activeFields.slice(0, 4).map((f) => (
                    <Link
                      key={f.slug}
                      href={jobsHref({ field: f.slug })}
                      prefetch={false}
                      className="rounded-4xl border bg-card px-3 py-1.5 font-medium outline-none transition-colors hover:border-primary/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                      {f.name}
                    </Link>
                  ))}
                </div>
              ) : null}
              <p className="rise text-sm text-muted-foreground" style={order(5)}>
                Bạn đang cần tuyển người?{" "}
                <Link href="/nha-tuyen-dung" prefetch={false} className={TEXT_LINK}>
                  {postingEnabled ? "Đăng tin miễn phí" : "Xem khu doanh nghiệp"}
                </Link>
              </p>
            </div>
            <div className="rise min-w-0" style={order(3)}>
              <CvFolderShowcase />
            </div>
          </div>
        </HeroMotion>
      </section>

      <Section labelledBy="viec-dang-tuyen">
        <SectionHeading
          id="viec-dang-tuyen"
          eyebrow="Nổi bật và mới nhất"
          title="Việc làm đang tuyển"
          description="Xem chi tiết từng tin không cần tài khoản."
          action={
            <Button asChild variant="outline" size="lg" className="w-fit">
              <Link href={jobsHref({})} prefetch={false}>
                Xem tất cả việc làm <Icon icon={ArrowRight01Icon} />
              </Link>
            </Button>
          }
        />
        {sample ? <SampleDataNotice /> : null}
        {jobs.length ? (
          <div className="reveal-grid grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </div>
        ) : (
          <div className="rounded-3xl border bg-card">
            <EmptyState
              title="Chưa có tin tuyển dụng"
              description="Tin mới xuất hiện ở đây sau khi được duyệt. Trong lúc chờ, bạn chuẩn bị CV trước nhé."
              action={
                <Button asChild size="lg">
                  <Link href="/cv-ai">Tạo CV bằng AI</Link>
                </Button>
              }
            />
          </div>
        )}
      </Section>

      {companies.length ? (
        <Section labelledBy="cong-ty">
          <SectionHeading
            center
            id="cong-ty"
            eyebrow="Công ty đang tuyển"
            title="Chọn công ty bạn muốn về"
            description="Bấm vào một công ty để xem các vị trí đang mở."
          />
          <CompanyShowcase companies={companies} />
        </Section>
      ) : null}

      {activeFields.length ? (
        <Section labelledBy="nganh-nghe">
          <SectionHeading
            id="nganh-nghe"
            eyebrow="Theo ngành và khu vực"
            title="Bạn muốn làm việc gì, ở đâu?"
            description="Chọn ngành hoặc tỉnh/thành để xem ngay các vị trí đang mở."
          />
          <ul className="reveal-grid grid grid-cols-2 gap-3 lg:grid-cols-4">
            {activeFields.map((f) => (
              <li key={f.slug}>
                <Link
                  href={jobsHref({ field: f.slug })}
                  prefetch={false}
                  className="glow-card lift group flex h-full items-center gap-3 rounded-2xl border bg-card p-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-4"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary motion-safe:transition-transform motion-safe:group-hover:scale-110">
                    <Icon icon={fieldIcon(f.slug)} size={20} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm leading-snug font-semibold group-hover:text-primary">{f.name}</span>
                    <span className="block text-sm text-muted-foreground">
                      <span className="tabular">{formatNumber(f.count)}</span> việc làm
                    </span>
                  </span>
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/ban-do-viec-lam"
                prefetch={false}
                className="bg-market lift flex h-full items-center gap-3 rounded-2xl p-3 text-white outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-4"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-white/15">
                  <Icon icon={MapsLocation01Icon} size={20} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm leading-snug font-semibold">Xem trên bản đồ</span>
                  <span className="block text-sm text-white/80">Nơi nào đang tuyển</span>
                </span>
              </Link>
            </li>
          </ul>
          {topProvinces.length ? (
            <ul aria-label="Việc làm theo tỉnh/thành" className="flex flex-wrap gap-2 px-1 text-sm">
              {topProvinces.map((p) => (
                <li key={p.slug}>
                  <Link
                    href={jobsHref({ province: p.slug })}
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-4xl border bg-card px-3 py-1.5 font-medium outline-none transition-colors hover:border-primary/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <Icon icon={Location01Icon} size={15} className="text-primary" />
                    {p.name}
                    <span className="tabular text-muted-foreground">{formatNumber(p.count)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </Section>
      ) : null}

      <Section labelledBy="cac-buoc">
        <SectionHeading
          center
          id="cac-buoc"
          eyebrow="Từ tìm việc đến gửi hồ sơ"
          title="Xin việc gọn trong vài bước"
          description="Mỗi bước có sẵn công cụ, bạn dùng bước nào cũng được."
        />
        <CandidateJourney cvReview={cvReview} />
      </Section>

      <Section labelledBy="cong-cu">
        <SectionHeading
          id="cong-cu"
          eyebrow="Hơn cả tin tuyển dụng"
          title="Chuẩn bị hồ sơ thật kỹ trước khi gửi"
          description="Công cụ miễn phí, làm việc trên thông tin thật của bạn."
        />
        {cvReview ? (
          <div className="bg-market flex flex-col gap-6 rounded-3xl p-5 text-white md:p-8">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="flex flex-col items-start gap-2">
                <p className="rounded-4xl bg-white/15 px-3 py-1 text-xs font-semibold">Miễn phí · không dùng AI</p>
                <h3 className="text-2xl font-bold tracking-tight text-balance md:text-3xl">Chấm CV theo 6 tiêu chí</h3>
                <p className="max-w-xl text-[15px] text-white/85">
                  Bấm từng tiêu chí để xem hệ thống soi điều gì và nên sửa ra sao.
                </p>
              </div>
              <Button
                asChild
                size="lg"
                className="shine h-12 w-fit bg-white px-6 text-base text-(--market-from) hover:bg-white/90 focus-visible:ring-white/60"
              >
                <a href={resumeHref("/app/cham-cv")}>
                  Chấm CV của tôi <Icon icon={ArrowRight01Icon} />
                </a>
              </Button>
            </div>
            <CvCriteria items={CRITERIA_DEMOS} />
          </div>
        ) : null}
        <ul className="reveal-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <ToolCard
            icon={SparklesIcon}
            title="Tạo CV bằng AI"
            text="Dán mô tả công việc, hệ thống sắp xếp kinh nghiệm của bạn cho khớp vị trí đó."
            href="/cv-ai"
          />
          <ToolCard
            icon={MapsLocation01Icon}
            title="Bản đồ việc làm"
            text="Xem việc đang tuyển theo từng khu vực, lọc theo ngành và mức lương."
            href="/ban-do-viec-lam"
          />
          <ToolCard
            icon={BookOpen01Icon}
            title="Cẩm nang xin việc"
            text="Hướng dẫn viết CV, trả lời phỏng vấn và thương lượng lương."
            href="/cam-nang"
          />
          <ToolCard
            icon={SecurityCheckIcon}
            title="Dữ liệu là của bạn"
            text="Xem, tải về hoặc yêu cầu xoá dữ liệu bất cứ lúc nào."
            href="/bao-mat"
          />
        </ul>
      </Section>

      <Section labelledBy="du-lieu">
        <SectionHeading
          center
          id="du-lieu"
          eyebrow="Quyền riêng tư"
          title="AI giúp viết CV, nhưng không biết bạn là ai"
          description="AI chỉ đọc yêu cầu của công việc. Thông tin của bạn được ghép vào sau, ngay trên máy chủ."
        />
        <PrivacyFlow />
      </Section>

      <Section labelledBy="ba-ben">
        <SectionHeading
          center
          id="ba-ben"
          eyebrow="Một nền tảng, ba bên"
          title="Người tìm việc, doanh nghiệp và cộng tác viên"
          description="Mỗi bên có một khu riêng. Chọn khu của bạn."
        />
        <AudienceCards />
      </Section>

      {articles.length ? (
        <div className="mx-auto w-full max-w-page px-3 md:px-4">
          <HomeHandbook articles={articles} />
        </div>
      ) : null}

      <Faq items={faqItems(cvReview, applicationsEnabled)} />

      <CtaBand
        id="bat-dau-ngay"
        title="Sẵn sàng cho công việc tiếp theo?"
        description="Tìm vị trí hợp với bạn, rồi tạo CV khớp đúng vị trí đó."
      >
        <Button asChild variant="brand" size="lg" className="shine h-12 px-6 text-base">
          <Link href="/viec-lam" prefetch={false}>
            Tìm việc làm
          </Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="h-12 bg-card px-6 text-base">
          <a href={resumeHref("/app/tao-cv")}>Tạo CV miễn phí</a>
        </Button>
      </CtaBand>
    </div>
  );
}
