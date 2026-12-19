import type { Metadata } from "next";
import { JobsListView } from "@/components/jobs/jobs-list-view";
import { describeJobFilters, jobsHref, parseJobFilters, type JobFilters } from "@/lib/jobboard";
import { getCompanyBySlug, getJobCatalog, jobsAreSample, searchJobs } from "@/server/jobboard";
import { appBaseUrl } from "@/server/mcp/url";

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
  const { title, province, field } = describeJobFilters(filters, catalog, company);
  const [sample, { total }, base] = await Promise.all([jobsAreSample(), searchJobs(filters), appBaseUrl()]);
  // Địa chỉ chính của trang ngành / khu vực: các bộ lọc phụ (lương, sắp xếp...) không tạo thành trang riêng
  const canonical = jobsHref({ province: province?.slug, field: field?.slug, page: filters.page });
  return {
    title,
    description: `${title} - xem mức lương, yêu cầu kinh nghiệm và nơi làm việc.`,
    alternates: { canonical: `${base}${canonical}` },
    // Tin minh hoạ không được đưa vào công cụ tìm kiếm; trang ngành / khu vực chưa có việc nào cũng vậy
    robots: sample
      ? { index: false, follow: false }
      : total === 0 && (province || field)
        ? { index: false, follow: true }
        : undefined,
  };
}

/** Danh sách việc làm: tìm theo từ khoá, tỉnh/thành, ngành; lọc lương, kinh nghiệm, cấp bậc, hình thức. */
export default async function JobsPage({ searchParams }: { searchParams: SearchParams }) {
  const filters = parseJobFilters(await searchParams);
  const [{ catalog, company }, result, sample] = await Promise.all([
    load(filters),
    searchJobs(filters),
    jobsAreSample(),
  ]);
  return <JobsListView filters={filters} catalog={catalog} company={company} result={result} sample={sample} />;
}
