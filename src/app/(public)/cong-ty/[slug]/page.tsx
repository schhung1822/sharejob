import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Briefcase01Icon, Globe02Icon, Location01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { CompanyJobs, CompanyProfileView } from "@/components/company/company-profile-view";
import { CompanyAvatar, SampleDataNotice } from "@/components/jobs/job-card";
import { formatNumber } from "@/lib/format";
import { companyHref } from "@/lib/jobboard";
import { richTextToPlain } from "@/lib/rich-text";
import { isFilled } from "@/lib/setting-filled";
import { getLiveCompanyProfile } from "@/server/company/public";
import { getCompanyPage, jobsAreSample } from "@/server/jobboard";
import type { CompanyPage as CompanyPageData } from "@/server/jobboard/query";
import { appBaseUrl } from "@/server/mcp/url";
import { getSetting } from "@/server/settings";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

/** Tin đang hiển thị và phần giới thiệu đã duyệt của công ty; cả hai đều không có thì trang không tồn tại. */
async function load(slug: string) {
  const [page, profile] = await Promise.all([getCompanyPage(slug), getLiveCompanyProfile(slug)]);
  return page || profile ? { page, profile } : null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) return { title: "Không tìm thấy công ty" };
  const { page, profile } = data;
  const name = profile?.name ?? page?.company.name ?? "";
  const [base, sample] = await Promise.all([appBaseUrl(), jobsAreSample()]);
  const url = `${base}${companyHref({ slug })}`;
  const jobsText = page ? `${formatNumber(page.total)} việc đang tuyển tại ${name}` : "";
  const intro = profile ? profile.tagline || richTextToPlain(profile.about).replace(/\s+/g, " ").slice(0, 150) : "";
  const title = profile ? `${name}: giới thiệu và việc làm` : `Việc làm tại ${name}`;
  const description = profile
    ? [intro, jobsText].filter(Boolean).join(" · ")
    : `${jobsText}: mức lương, yêu cầu và nơi làm việc.`;
  return {
    title,
    description,
    alternates: { canonical: url },
    ...(profile?.cover
      ? { openGraph: { title, description, url, images: [{ url: `${base}${profile.cover}`, alt: name }] } }
      : {}),
    // Trang có phần giới thiệu thật thì vẫn cho lập chỉ mục dù trang việc làm đang chạy dữ liệu minh hoạ
    robots: sample && !profile ? { index: false, follow: false } : undefined,
  };
}

/**
 * Trang công ty. Doanh nghiệp đã soạn phần giới thiệu và được duyệt thì hiện đầy đủ (văn hoá, phúc lợi, hình ảnh, quy
 * trình) và trang còn cả khi tạm hết tin. Chưa có thì chỉ gom các tin ĐANG hiển thị, không tự thêm thông tin nào về công ty.
 */
export default async function CompanyPage({ params }: { params: Params }) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) notFound();
  const { page, profile } = data;
  const name = profile?.name ?? page?.company.name ?? "";
  const [sample, site] = await Promise.all([jobsAreSample(), getSetting("site")]);
  return (
    <div className="mx-auto flex w-full max-w-page flex-col gap-5 px-3 pt-5 md:px-4 md:pt-8">
      <nav aria-label="Đường dẫn" className="px-1 text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link
              href="/viec-lam"
              prefetch={false}
              className="inline-flex min-h-10 items-center hover:text-foreground md:min-h-0"
            >
              Việc làm
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="max-w-[60vw] truncate text-foreground">
            {name}
          </li>
        </ol>
      </nav>
      {sample && page ? <SampleDataNotice /> : null}
      {profile ? (
        <CompanyProfileView
          company={{ ...profile, logo: profile.logo ?? page?.company.logo ?? null }}
          jobs={page?.jobs ?? []}
          total={page?.total ?? 0}
          shareUrl={`${await appBaseUrl()}${companyHref({ slug })}`}
          reportEmail={isFilled(site.supportEmail) ? site.supportEmail : undefined}
        />
      ) : page ? (
        <JobsOnly page={page} />
      ) : null}
    </div>
  );
}

function JobsOnly({ page }: { page: CompanyPageData }) {
  const { company, jobs, total, provinceNames, fieldNames } = page;
  return (
    <>
      <header className="flex flex-col gap-4 rounded-3xl border bg-card p-5 sm:flex-row sm:items-center md:p-7">
        <CompanyAvatar name={company.name} logo={company.logo} mark={company.mark} size={88} />
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-balance break-words md:text-[28px]">
            {company.name}
          </h1>
          <ul className="flex flex-col gap-1.5 text-[15px] text-muted-foreground">
            <li className="flex items-start gap-2">
              <Icon icon={Briefcase01Icon} size={17} className="mt-1 shrink-0" />
              <span className="min-w-0">
                {formatNumber(total)} việc đang tuyển · {fieldNames.join(", ")}
              </span>
            </li>
            {provinceNames.length ? (
              <li className="flex items-start gap-2">
                <Icon icon={Location01Icon} size={17} className="mt-1 shrink-0" />
                <span className="min-w-0">{provinceNames.join(", ")}</span>
              </li>
            ) : null}
            {company.website ? (
              <li className="flex items-start gap-2">
                <Icon icon={Globe02Icon} size={17} className="mt-1 shrink-0" />
                <a
                  href={company.website}
                  target="_blank"
                  rel="noopener noreferrer nofollow ugc"
                  className="-my-2 inline-flex min-h-10 min-w-0 items-center underline-offset-4 md:my-0 md:min-h-0 wrap-anywhere hover:text-primary hover:underline"
                >
                  {company.website.replace(/^https?:\/\/(www\.)?/i, "")}
                </a>
              </li>
            ) : null}
          </ul>
        </div>
      </header>

      <section aria-labelledby="viec-dang-tuyen" className="flex flex-col gap-3">
        <h2 id="viec-dang-tuyen" className="px-1 text-xl font-semibold tracking-tight">
          Việc đang tuyển
        </h2>
        <CompanyJobs slug={company.slug} jobs={jobs} total={total} />
        <p className="px-1 text-sm text-muted-foreground">
          Thông tin tổng hợp từ các tin đang hiển thị trên sharejob.vn, đây không phải trang chính thức của công ty. Bạn
          không phải trả phí để ứng tuyển.
        </p>
      </section>
    </>
  );
}
