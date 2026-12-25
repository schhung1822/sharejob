import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JobDetailView } from "@/components/jobs/job-detail-view";
import { formatSalaryRange } from "@/lib/format";
import { jobLocationLabel } from "@/lib/jobboard";
import { jobPostingHasValidLocation, jobPostingJsonLd, jsonForScript } from "@/lib/job-export";
import { loadApplicationDocs } from "@/server/jobapply/docs";
import { loadRecruitingGate } from "@/server/recruiting/gate";
import { appBaseUrl } from "@/server/mcp/url";
import { getJobBySlug, getRelatedJobs, jobsAreSample } from "@/server/jobboard";
import { loadResponseBadge } from "@/server/jobapply/response";
import { getViewer } from "@/server/auth/session";
import { getCompanyTeaser } from "@/server/company/public";
import { resolveReferrer } from "@/server/collaborator/referral";
import { hasDatabase } from "@/lib/runtime";
import { getSetting } from "@/server/settings";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const job = await getJobBySlug((await params).slug);
  if (!job) return { title: "Không tìm thấy việc làm" };
  const title = `${job.title} - ${job.company.name}`;
  const description = `${job.title} tại ${job.company.name} · ${jobLocationLabel(job.provinces)} · ${formatSalaryRange(job.salaryMin, job.salaryMax)}.`;
  // Tin minh hoạ không được đưa vào công cụ tìm kiếm, cũng không có ảnh chia sẻ riêng
  if (await jobsAreSample()) return { title, description, robots: { index: false, follow: false } };
  const base = await appBaseUrl();
  // Mỗi lần duyệt lại (đổi nội dung) là một địa chỉ ảnh mới
  const image = `${base}/api/viec-lam/anh-chia-se/${job.slug}?v=${new Date(job.postedAt).getTime()}`;
  return {
    title,
    description,
    openGraph: {
      type: "website",
      locale: "vi_VN",
      url: `${base}/viec-lam/${job.slug}`,
      title,
      description,
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function JobDetailPage({ params }: { params: Params }) {
  const job = await getJobBySlug((await params).slug);
  if (!job) notFound();
  const [related, sample, site, company] = await Promise.all([
    getRelatedJobs(job, 4),
    jobsAreSample(),
    getSetting("site"),
    getCompanyTeaser(job.company.slug),
  ]);
  // Chỉ tin nhận hồ sơ mới cần tra văn bản pháp lý; chưa công bố đủ phiên bản thì ẩn nút (trang nộp hồ sơ cũng chặn)
  const applyOnline =
    job.acceptApplications &&
    (await loadApplicationDocs()).ok &&
    (!job.receivedByPlatform || (await loadRecruitingGate()).onBehalfOpen);
  // Tỉ lệ phản hồi của nhà tuyển dụng: chỉ khi Admin bật và đủ số hồ sơ
  const response = applyOnline ? await loadResponseBadge(job.slug) : null;
  const expired = new Date(job.deadline).getTime() < Date.now();
  // Đến từ link giới thiệu (/gt/...): nói rõ ai gửi; việc ghi nhận chỉ xảy ra nếu ứng viên đồng ý lúc nộp
  const referrer =
    applyOnline && hasDatabase()
      ? await resolveReferrer({ slug: job.slug, applicantId: (await getViewer())?.id })
      : null;
  // Tin minh hoạ không chia sẻ được: đó không phải việc có thật
  const shareUrl = sample ? null : `${await appBaseUrl()}/viec-lam/${job.slug}`;
  // Dữ liệu có cấu trúc cho Google for Jobs: chỉ tin thật và có địa điểm hợp lệ (xem jobPostingHasValidLocation)
  const jsonLd =
    sample || !jobPostingHasValidLocation(job)
      ? null
      : jobPostingJsonLd(job, { baseUrl: await appBaseUrl(), directApply: applyOnline && !expired });
  return (
    <>
      {jsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonForScript(jsonLd) }} />
      ) : null}
      {referrer ? (
        <p role="note" className="mx-auto w-full max-w-page px-3 pt-5 md:px-4">
          <span className="block rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
            Bạn mở tin này từ link giới thiệu của cộng tác viên{" "}
            <strong className="font-semibold">{referrer.name}</strong>. Khi nộp hồ sơ, bạn tự chọn có cho họ theo dõi
            trạng thái hay không. Bạn không phải trả phí cho ai.
          </span>
        </p>
      ) : null}
      <JobDetailView
        job={job}
        related={related}
        sample={sample}
        reportEmail={site.supportEmail.trim() || null}
        applyOnline={applyOnline}
        response={response}
        shareUrl={shareUrl}
        companyTagline={company?.tagline}
      />
    </>
  );
}
