import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JobDetailView } from "@/components/jobs/job-detail-view";
import { formatSalaryRange } from "@/lib/format";
import { jobLocationLabel } from "@/lib/jobboard";
import { jobPostingJsonLd, jsonForScript } from "@/lib/job-export";
import { loadApplicationDocs } from "@/server/jobapply/docs";
import { getJobBySlug, getRelatedJobs, jobsAreSample } from "@/server/jobboard";
import { getSetting } from "@/server/settings";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const job = await getJobBySlug((await params).slug);
  if (!job) return { title: "Không tìm thấy việc làm" };
  return {
    title: `${job.title} - ${job.company.name}`,
    description: `${job.title} tại ${job.company.name} · ${jobLocationLabel(job.provinces)} · ${formatSalaryRange(job.salaryMin, job.salaryMax)}.`,
    // Tin minh hoạ không được đưa vào công cụ tìm kiếm
    robots: (await jobsAreSample()) ? { index: false, follow: false } : undefined,
  };
}

export default async function JobDetailPage({ params }: { params: Params }) {
  const job = await getJobBySlug((await params).slug);
  if (!job) notFound();
  const [related, sample, site] = await Promise.all([getRelatedJobs(job, 4), jobsAreSample(), getSetting("site")]);
  // Chỉ tin nhận hồ sơ mới cần tra văn bản pháp lý; chưa công bố đủ phiên bản thì ẩn nút (trang nộp hồ sơ cũng chặn)
  const applyOnline = job.acceptApplications && (await loadApplicationDocs()).ok;
  return (
    <>
      {sample ? null : (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonForScript(jobPostingJsonLd(job)) }} />
      )}
      <JobDetailView
        job={job}
        related={related}
        sample={sample}
        reportEmail={site.supportEmail.trim() || null}
        applyOnline={applyOnline}
      />
    </>
  );
}
