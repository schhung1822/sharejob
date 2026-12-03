import type { Metadata } from "next";
import { JobsListView } from "@/components/jobs/jobs-list-view";
import { describeJobFilters, parseJobFilters, type JobFilters } from "@/lib/jobboard";
import { JOBS_ARE_SAMPLE, getCompanyBySlug, getJobCatalog, searchJobs } from "@/server/jobboard";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function load(filters: JobFilters) {
  const [catalog, company] = await Promise.all([
    getJobCatalog(),
    filters.company ? getCompanyBySlug(filters.company) : null,
  ]);
  return { catalog, company };
}

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const filters = parseJobFilters(await searchParams);
  const { catalog, company } = await load(filters);
  const { title } = describeJobFilters(filters, catalog, company);
  return {
    title,
    description: `${title} - xem mức lương, yêu cầu kinh nghiệm và nơi làm việc.`,
    // Tin minh hoạ không được đưa vào công cụ tìm kiếm
    robots: JOBS_ARE_SAMPLE ? { index: false, follow: false } : undefined,
  };
}

/** Danh sách việc làm: tìm theo từ khoá, tỉnh/thành, ngành; lọc lương, kinh nghiệm, cấp bậc, hình thức. */
export default async function JobsPage({ searchParams }: { searchParams: SearchParams }) {
  const filters = parseJobFilters(await searchParams);
  const [{ catalog, company }, result] = await Promise.all([load(filters), searchJobs(filters)]);
  return (
    <JobsListView filters={filters} catalog={catalog} company={company} result={result} sample={JOBS_ARE_SAMPLE} />
  );
}
