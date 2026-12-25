import * as React from "react";
import Link from "next/link";
import {
  ArrowRight01Icon,
  Briefcase01Icon,
  Building03Icon,
  Clock01Icon,
  Facebook01Icon,
  Globe02Icon,
  Linkedin01Icon,
  Location01Icon,
  TiktokIcon,
  YoutubeIcon,
} from "@hugeicons/core-free-icons";
import { Icon, type IconType } from "@/components/icon";
import { CompanyAvatar, JobCard } from "@/components/jobs/job-card";
import { RichBlocks } from "@/components/jobs/rich-blocks";
import { EmptyState } from "@/components/page";
import { ShareButtons } from "@/components/share-buttons";
import { Button } from "@/components/ui/button";
import type { SocialKey } from "@/lib/company-page";
import { formatNumber } from "@/lib/format";
import { jobsHref, type JobSummary } from "@/lib/jobboard";
import { parseRichText } from "@/lib/rich-text";
import { cn } from "@/lib/utils";
import type { CompanyProfileData } from "@/server/company/public";
import { PERK_ICONS } from "./perk-icons";
import { PhotoWall } from "./photo-wall";

const SOCIAL_ICONS: Record<SocialKey, IconType> = {
  facebook: Facebook01Icon,
  linkedin: Linkedin01Icon,
  youtube: YoutubeIcon,
  tiktok: TiktokIcon,
};

function Heading({ id, children, className }: { id: string; children: React.ReactNode; className?: string }) {
  return (
    <h2
      id={id}
      className={cn("scroll-mt-28 text-3xl leading-tight font-bold tracking-tight text-balance md:text-4xl", className)}
    >
      {children}
    </h2>
  );
}

function Place({ icon, label, children }: { icon: IconType; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon icon={icon} size={20} className="mt-0.5 shrink-0 text-primary" />
      <div className="min-w-0">
        <dt className="text-sm text-muted-foreground">{label}</dt>
        <dd className="font-medium break-words">{children}</dd>
      </div>
    </div>
  );
}

const HERO_MAIN =
  "h-12 bg-(--market-accent) px-6 text-base font-bold text-[#0b2a1b] hover:bg-(--market-accent)/90 focus-visible:ring-white";
const HERO_SECOND =
  "h-12 border-white/40 bg-black/25 px-5 text-base text-white hover:bg-black/45 hover:text-white focus-visible:ring-white dark:border-white/40 dark:bg-black/25 dark:hover:bg-black/45";

/** Đầu trang: ảnh bìa tràn khung; chưa có ảnh bìa thì nền tối của trang với tên công ty cỡ rất lớn chìm phía sau. */
function Hero({ company, total, level }: { company: CompanyProfileData; total: number; level: 1 | 2 }) {
  const Title = level === 1 ? "h1" : "h2";
  return (
    <header className="relative isolate flex min-h-104 flex-col justify-end overflow-hidden rounded-3xl bg-market text-white md:min-h-136 md:rounded-4xl">
      {company.cover ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- ảnh đã thu nhỏ khi tải lên, phục vụ từ route riêng */}
          <img
            src={company.cover}
            alt=""
            fetchPriority="high"
            className="absolute inset-0 -z-10 size-full object-cover"
          />
          <span aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-black/90 via-black/55 to-black/5" />
        </>
      ) : (
        <span
          aria-hidden
          className="absolute -top-6 -left-3 -z-10 w-[140%] text-[9rem] leading-[0.85] font-black tracking-tighter break-words text-white/[0.07] select-none md:text-[17rem]"
        >
          {company.name}
        </span>
      )}
      <div className="relative flex flex-col gap-5 p-5 pt-28 md:p-10 md:pt-40">
        {/* Lớp tối cao theo khối chữ: tên dài đẩy chữ lên vùng ảnh sáng vẫn đọc rõ */}
        {company.cover ? (
          <span
            aria-hidden
            className="absolute inset-0 -z-10 bg-linear-to-t from-black/60 via-black/45 to-transparent"
          />
        ) : null}
        <CompanyAvatar name={company.name} logo={company.logo} size={104} className="rounded-3xl border-0 shadow-2xl" />
        <div className="flex max-w-4xl flex-col gap-3">
          <Title className="text-4xl leading-[1.05] font-bold tracking-tight text-balance break-words md:text-6xl">
            {company.name}
          </Title>
          {company.tagline ? (
            <p className="max-w-3xl text-lg leading-snug text-pretty text-white/90 md:text-2xl">{company.tagline}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2.5">
          {total ? (
            <Button asChild size="lg" className={HERO_MAIN}>
              <a href="#viec-dang-tuyen">
                <Icon icon={Briefcase01Icon} /> Xem {formatNumber(total)} việc đang tuyển
              </a>
            </Button>
          ) : null}
          {company.website ? (
            <Button
              asChild
              size="lg"
              variant={total ? "outline" : "default"}
              className={total ? HERO_SECOND : HERO_MAIN}
            >
              <a href={company.website} target="_blank" rel="noopener noreferrer nofollow ugc">
                <Icon icon={Globe02Icon} /> Website
              </a>
            </Button>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function Facts({ facts }: { facts: CompanyProfileData["facts"] }) {
  const list = [
    { label: "Quy mô", value: facts.size },
    { label: "Thành lập", value: facts.founded },
    { label: "Lĩnh vực", value: facts.field },
    { label: "Cách làm việc", value: facts.model },
  ].filter((f) => f.value);
  if (!list.length) return null;
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-6 px-1 md:flex md:flex-wrap md:gap-x-14">
      {list.map((f) => (
        <div key={f.label} className="flex min-w-0 flex-col-reverse justify-end gap-0.5">
          <dt className="text-sm text-muted-foreground">{f.label}</dt>
          <dd className="text-xl leading-snug font-bold tracking-tight break-words md:text-2xl">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Trang giới thiệu công ty. Dùng chung cho trang công khai, bản xem trước của người đăng và của người duyệt. */
export function CompanyProfileView({
  company,
  jobs,
  total,
  shareUrl,
  headingLevel = 1,
  reportEmail,
}: {
  company: CompanyProfileData;
  jobs: JobSummary[];
  total: number;
  /** null = không có nút chia sẻ (bản xem trước) */
  shareUrl: string | null;
  headingLevel?: 1 | 2;
  /** Hộp thư nhận báo cáo và yêu cầu gỡ ảnh; bỏ trống thì không hiện dòng này (bản xem trước) */
  reportEmail?: string;
}) {
  const { facts, values, perks, steps, photos } = company;
  const hasWhere = facts.office || facts.provinces.length > 0 || facts.time;
  const hasAside = hasWhere || company.socials.length > 0;
  // Tin chưa có logo riêng thì lấy logo đã duyệt của trang, để thẻ việc không hiện ô chữ cái ngay dưới logo thật
  const jobsWithLogo = company.logo
    ? jobs.map((j) => (j.company.logo ? j : { ...j, company: { ...j.company, logo: company.logo } }))
    : jobs;
  const share = shareUrl ? (
    <div className={cn("flex flex-wrap items-center gap-3", hasAside && "border-t pt-4")}>
      <span className="text-sm text-muted-foreground">Chia sẻ trang này</span>
      <ShareButtons url={shareUrl} title={company.name} />
    </div>
  ) : null;
  return (
    <div className="flex flex-col gap-14 md:gap-20">
      <div className="flex flex-col gap-7 md:gap-9">
        <Hero company={company} total={total} level={headingLevel} />
        <Facts facts={facts} />
      </div>

      {company.about || hasAside ? (
        <section
          aria-labelledby="gioi-thieu"
          className={cn(
            "grid gap-8 px-1",
            hasAside && "lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-14 xl:grid-cols-[minmax(0,1fr)_24rem]",
          )}
        >
          <div className="flex min-w-0 flex-col gap-5">
            <Heading id="gioi-thieu">Về {company.name}</Heading>
            <div className="max-w-3xl md:[&>div]:text-[17px]">
              <RichBlocks blocks={parseRichText(company.about)} />
            </div>
            {hasAside ? null : share}
          </div>
          {hasAside ? (
            <aside className="flex flex-col gap-5 self-start rounded-3xl border bg-card p-5 md:p-6">
              {hasWhere ? (
                <dl className="flex flex-col gap-4 text-[15px]">
                  {facts.office ? (
                    <Place icon={Building03Icon} label="Văn phòng">
                      {facts.office}
                    </Place>
                  ) : null}
                  {facts.provinces.length ? (
                    <Place icon={Location01Icon} label="Nơi làm việc">
                      {facts.provinces.join(", ")}
                    </Place>
                  ) : null}
                  {facts.time ? (
                    <Place icon={Clock01Icon} label="Thời gian làm việc">
                      {facts.time}
                    </Place>
                  ) : null}
                </dl>
              ) : null}
              {company.socials.length ? (
                <ul className="flex flex-wrap gap-2">
                  {company.socials.map((s) => (
                    <li key={s.key}>
                      <Button asChild variant="outline" size="lg">
                        <a href={s.href} target="_blank" rel="noopener noreferrer nofollow ugc">
                          <Icon icon={SOCIAL_ICONS[s.key]} /> {s.label}
                        </a>
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {share}
            </aside>
          ) : null}
        </section>
      ) : null}

      {photos.length ? (
        <section aria-labelledby="hinh-anh" className="flex flex-col gap-5">
          <Heading id="hinh-anh" className="px-1">
            Một ngày ở đây
          </Heading>
          <PhotoWall photos={photos} company={company.name} />
        </section>
      ) : null}

      {company.culture || values.length ? (
        <section
          aria-labelledby="van-hoa"
          className={cn(
            "overflow-hidden rounded-3xl md:rounded-4xl",
            values.length ? "bg-market text-white" : "border bg-card",
          )}
        >
          <div className="grid gap-10 p-5 py-9 md:p-10 md:py-14 lg:grid-cols-2 lg:gap-16">
            <div className={cn("flex min-w-0 flex-col gap-5", !values.length && "lg:col-span-2")}>
              <Heading id="van-hoa">Văn hoá làm việc</Heading>
              {company.culture ? (
                <div
                  className={cn(
                    "max-w-3xl",
                    // Chữ trên nền tối: phần đậm, tiêu đề nhỏ và dấu tích theo màu của nền
                    values.length &&
                      "text-white/90 [&_h3]:text-white [&_ol_li>span:first-child]:bg-white/15 [&_ol_li>span:first-child]:text-white [&_strong]:text-white [&_svg]:text-(--market-accent)",
                  )}
                >
                  <RichBlocks blocks={parseRichText(company.culture)} />
                </div>
              ) : null}
            </div>
            {values.length ? (
              <ul className="flex min-w-0 flex-col">
                {values.map((v, i) => (
                  <li
                    key={i}
                    className="flex flex-col gap-1.5 border-t border-white/20 py-5 first:border-t-0 first:pt-0 last:pb-0"
                  >
                    <h3 className="text-2xl leading-tight font-bold tracking-tight break-words text-(--market-accent) md:text-3xl">
                      {v.title}
                    </h3>
                    {v.text ? <p className="text-white/85 break-words">{v.text}</p> : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </section>
      ) : null}

      {perks.length ? (
        <section aria-labelledby="phuc-loi" className="flex flex-col gap-6 px-1">
          <Heading id="phuc-loi">Bạn nhận được gì</Heading>
          <ul className="grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
            {perks.map((p, i) => (
              <li key={i} className="flex gap-4">
                <span className="flex size-13 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                  <Icon icon={PERK_ICONS[p.type]} size={26} />
                </span>
                <div className="min-w-0 self-center">
                  <h3 className="text-lg leading-snug font-semibold">{p.label}</h3>
                  {p.text ? <p className="mt-0.5 text-[15px] break-words text-muted-foreground">{p.text}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {steps.length ? (
        <section aria-labelledby="quy-trinh" className="flex flex-col gap-6 px-1">
          <Heading id="quy-trinh">Quy trình tuyển dụng</Heading>
          <ol className="grid gap-5 md:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
            {steps.map((s, i) => (
              <li key={i} className="flex gap-4 md:flex-col md:gap-3 md:border-t-4 md:border-primary md:pt-4">
                <span className="text-4xl leading-none font-bold text-primary tabular-nums md:text-5xl">{i + 1}</span>
                <div className="min-w-0">
                  <h3 className="text-lg leading-snug font-semibold break-words">{s.title}</h3>
                  {s.text ? <p className="mt-0.5 text-[15px] break-words text-muted-foreground">{s.text}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section aria-labelledby="viec-dang-tuyen" className="flex flex-col gap-5">
        <Heading id="viec-dang-tuyen" className="px-1">
          {total ? `${formatNumber(total)} việc đang tuyển` : "Việc đang tuyển"}
        </Heading>
        <CompanyJobs slug={company.slug} jobs={jobsWithLogo} total={total} />
        <p className="px-1 text-sm text-muted-foreground">
          Nội dung và hình ảnh trên trang do {company.name} cung cấp. Bạn không phải trả phí để ứng tuyển.
          {reportEmail ? (
            <>
              {" "}
              Trang có nội dung sai, hoặc có ảnh bạn mà bạn không đồng ý?{" "}
              <a
                href={`mailto:${reportEmail}?subject=${encodeURIComponent(`Báo cáo trang công ty: ${company.name}`)}&body=${encodeURIComponent(`Trang: ${shareUrl ?? company.slug}\n\nNội dung cần gỡ hoặc sửa: `)}`}
                className="font-medium text-primary underline underline-offset-4"
              >
                Viết cho sharejob.vn
              </a>
            </>
          ) : null}
        </p>
      </section>
    </div>
  );
}

/** Lưới việc đang tuyển của một công ty, dùng cho cả công ty chưa có trang giới thiệu. */
export function CompanyJobs({ slug, jobs, total }: { slug: string; jobs: JobSummary[]; total: number }) {
  if (!jobs.length)
    return (
      <div className="rounded-3xl border bg-card">
        <EmptyState
          icon={Briefcase01Icon}
          title="Công ty chưa có tin đang tuyển"
          description="Bạn xem các việc khác đang mở nhé."
          action={
            <Button asChild variant="outline" size="lg">
              <Link href="/viec-lam" prefetch={false}>
                Xem việc đang tuyển
              </Link>
            </Button>
          }
        />
      </div>
    );
  return (
    <>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {jobs.map((job) => (
          <li key={job.id} className="min-w-0">
            <JobCard job={job} className="h-full" />
          </li>
        ))}
      </ul>
      {total > jobs.length ? (
        <Button asChild variant="outline" size="lg" className="self-center">
          <Link href={jobsHref({ company: slug })} prefetch={false}>
            Xem tất cả {formatNumber(total)} việc <Icon icon={ArrowRight01Icon} />
          </Link>
        </Button>
      ) : null}
    </>
  );
}
