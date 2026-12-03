import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JobDetailView } from "@/components/jobs/job-detail-view";
import { formatSalaryRange } from "@/lib/format";
import { jobLocationLabel } from "@/lib/jobboard";
import { JOBS_ARE_SAMPLE, getJobBySlug, getRelatedJobs } from "@/server/jobboard";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const job = await getJobBySlug((await params).slug);
  if (!job) return { title: "Không tìm thấy việc làm" };
  return {
    title: `${job.title} - ${job.company.name}`,
    description: `${job.title} tại ${job.company.name} · ${jobLocationLabel(job.provinces)} · ${formatSalaryRange(job.salaryMin, job.salaryMax)}.`,
    // Tin minh hoạ không được đưa vào công cụ tìm kiếm
    robots: JOBS_ARE_SAMPLE ? { index: false, follow: false } : undefined,
  };
}

export default async function JobDetailPage({ params }: { params: Params }) {
  const job = await getJobBySlug((await params).slug);
  if (!job) notFound();
  const related = await getRelatedJobs(job, 4);
  return <JobDetailView job={job} related={related} sample={JOBS_ARE_SAMPLE} />;
}
