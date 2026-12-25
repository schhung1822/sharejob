import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";
import { toDateInputValue } from "@/lib/format";
import type {
  FieldOption,
  Job,
  JobCompany,
  JobFilters,
  JobPreferences,
  JobSummary,
  MapJobsResult,
  MarketToday,
  ProvinceOption,
  ProvinceStat,
} from "@/lib/jobboard";
import {
  fieldStats,
  homeJobs,
  jobMapIn,
  jobTotals,
  mapJobsIn,
  marketToday,
  provinceStats,
  recommendIn,
  relatedTo,
  searchIn,
  suggestFor,
  topCompanies,
  companyPage,
  type SuggestInput,
  type CompanyPage,
  type CompanyStat,
  type JobMapData,
  type JobSearchResult,
} from "./query";
import { importedJobs } from "./imported";
import { buildSampleJobs } from "./sample";
import { clientTiles } from "./tiles";
import { loadPublishedJobs } from "@/server/jobposting/repo";
import { getSetting } from "@/server/settings";
import { hasProvinceGeo } from "@/lib/vn-geo";
import { FIELDS as SEED_FIELDS } from "../../../prisma/seed/catalog";
import { PROVINCES as SEED_PROVINCES } from "../../../prisma/seed/provinces";

/**
 * Lớp đọc dữ liệu của trang việc làm. Giao diện chỉ gọi các hàm ở đây.
 * Nguồn tin: tin doanh nghiệp đăng đã được duyệt (src/server/jobposting). Khi chưa cấu hình cơ sở dữ liệu thì
 * dùng bộ tin nhập sẵn (./imported.ts). Dữ liệu minh hoạ (./sample.ts) chỉ hiện khi quản trị viên bật
 * `jobs.sampleWhenEmpty` mà chưa có tin thật, hoặc khi kiểm thử (biến JOBS_SAMPLE=1); không bao giờ trộn với tin thật.
 * Tỉnh/thành lấy từ danh mục thật (Admin quản lý). **Ngành là danh mục cố định** (chủ dịch vụ chốt 17/12/2026): đúng
 * 16 ngành trong `prisma/seed/catalog` theo thứ tự cố định, không phụ thuộc bảng `FieldCategory` - Admin thêm, sửa,
 * ẩn ngành ở đó chỉ ảnh hưởng hồ sơ ứng viên và kho tri thức, không đổi bộ lọc, thẻ việc hay form đăng tin.
 */

/** Danh mục ngành của trang việc làm: cố định, đọc từ hằng số, không truy vấn cơ sở dữ liệu. */
export const JOB_FIELDS: FieldOption[] = SEED_FIELDS.map((f) => ({ slug: f.slug, name: f.name }));

export const getJobCatalog = cache(async (): Promise<{ provinces: ProvinceOption[]; fields: FieldOption[] }> => {
  // Chưa cấu hình cơ sở dữ liệu (chế độ xem giao diện): dùng đúng danh mục mà lệnh seed sẽ nạp
  if (!hasDatabase()) {
    return {
      provinces: SEED_PROVINCES.map((p) => ({
        slug: p.slug,
        name: p.name,
        region: p.region,
        isRemote: p.isRemote ?? false,
      })),
      fields: JOB_FIELDS,
    };
  }
  const provinces = await db.province.findMany({
    where: { isActive: true },
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: { slug: true, name: true, region: true, isRemote: true },
  });
  return { provinces, fields: JOB_FIELDS };
});

let memo: { key: string; jobs: Job[] } | null = null;

/** Dữ liệu minh hoạ được sinh lại mỗi ngày hoặc khi danh mục đổi. */
function sampleJobs(catalog: { provinces: ProvinceOption[]; fields: FieldOption[] }): Job[] {
  const now = new Date();
  const key = [
    toDateInputValue(now),
    catalog.provinces.map((p) => `${p.slug}:${p.name}`).join(","),
    catalog.fields.map((f) => `${f.slug}:${f.name}`).join(","),
  ].join("|");
  if (memo?.key !== key) memo = { key, jobs: buildSampleJobs(catalog, now) };
  return memo.jobs;
}

/** Tin đang tuyển (mới nhất trước) và cho biết đó có phải dữ liệu minh hoạ không - đọc 1 lần mỗi yêu cầu. */
const loadSource = cache(async (): Promise<{ jobs: Job[]; sample: boolean }> => {
  const catalog = await getJobCatalog();
  // Kiểm thử giao diện cần bộ tin ổn định, đủ ngành và tỉnh/thành, không hết hạn theo ngày
  if (process.env.JOBS_SAMPLE === "1") return { jobs: sampleJobs(catalog), sample: true };
  if (!hasDatabase()) return { jobs: importedJobs(catalog, new Date()), sample: false };
  const jobs = await loadPublishedJobs(catalog);
  if (jobs.length || !(await getSetting("jobs")).sampleWhenEmpty) return { jobs, sample: false };
  return { jobs: sampleJobs(catalog), sample: true };
});

const loadJobs = async (): Promise<Job[]> => (await loadSource()).jobs;

/** true = đang hiển thị dữ liệu minh hoạ: trang phải ghi chú, đặt noindex, không gắn dữ liệu có cấu trúc. */
export async function jobsAreSample(): Promise<boolean> {
  return (await loadSource()).sample;
}

export async function searchJobs(filters: JobFilters): Promise<JobSearchResult> {
  return searchIn(await loadJobs(), filters);
}

export async function getJobBySlug(slug: string): Promise<Job | null> {
  return (await loadJobs()).find((j) => j.slug === slug) ?? null;
}

export async function getRelatedJobs(job: Job, limit = 4): Promise<JobSummary[]> {
  return relatedTo(await loadJobs(), job, limit);
}

/** Việc phù hợp với khảo sát của ứng viên (xem recommendIn). */
export async function getRecommendedJobs(
  prefs: JobPreferences,
  limit = 12,
): Promise<{ items: JobSummary[]; total: number }> {
  return recommendIn(await loadJobs(), prefs, limit);
}

/** Việc gần với một CV (xem suggestFor). Tin minh hoạ không được gợi ý như việc thật. */
export async function getSuggestedJobs(input: SuggestInput, limit: number, excludeSlugs: string[] = []) {
  const { jobs, sample } = await loadSource();
  if (sample) return [];
  const skip = new Set(excludeSlugs);
  return suggestFor(
    jobs.filter((j) => !skip.has(j.slug)),
    input,
    limit,
  );
}

export async function getProvinceStats(): Promise<ProvinceStat[]> {
  const [{ provinces }, jobs] = await Promise.all([getJobCatalog(), loadJobs()]);
  return provinceStats(jobs, provinces);
}

export async function getMapJobs(provinceSlug: string): Promise<MapJobsResult> {
  return mapJobsIn(await loadJobs(), provinceSlug);
}

/** Dữ liệu trang bản đồ việc làm theo bộ lọc trên URL. */
export async function getJobMap(filters: JobFilters): Promise<JobMapData> {
  const [{ provinces }, jobs, cfg] = await Promise.all([getJobCatalog(), loadJobs(), getSetting("map")]);
  return jobMapIn(jobs, provinces, filters, cfg.defaultProvince);
}

/** Mẫu địa chỉ ảnh nền cho trình duyệt (qua máy chủ của mình hoặc thẳng tới nhà cung cấp) và dòng ghi nguồn. */
export async function getMapTiles(): Promise<ReturnType<typeof clientTiles> & { askBeforeLoad: boolean }> {
  const cfg = await getSetting("map");
  return { ...clientTiles(cfg), askBeforeLoad: cfg.askBeforeLoad };
}

/** Tỉnh/thành mở sẵn trên bản đồ đường phố: theo cài đặt, nếu trống thì tỉnh có toạ độ đang nhiều việc nhất. */
export async function getDefaultMapArea(stats: ProvinceStat[]): Promise<string> {
  const { defaultProvince } = await getSetting("map");
  const usable = stats.filter((s) => !s.isRemote && hasProvinceGeo(s.slug));
  if (usable.some((s) => s.slug === defaultProvince)) return defaultProvince;
  return [...usable].sort((a, b) => b.count - a.count)[0]?.slug ?? "ha-noi";
}

export async function getFieldStats(): Promise<Array<FieldOption & { count: number }>> {
  const [{ fields }, jobs] = await Promise.all([getJobCatalog(), loadJobs()]);
  return fieldStats(jobs, fields);
}

export async function getHomeJobs(limit = 9): Promise<{ featured: JobSummary[]; latest: JobSummary[] }> {
  return homeJobs(await loadJobs(), limit);
}

export async function getTopCompanies(limit = 8): Promise<CompanyStat[]> {
  return topCompanies(await loadJobs(), limit);
}

/** Số liệu khối "Thị trường việc làm hôm nay": tin mới 24 giờ, 7 ngày gần nhất, nhu cầu theo ngành và tỉnh/thành. */
export async function getMarketToday(): Promise<MarketToday> {
  return marketToday(await loadJobs(), new Date());
}

export async function getCompanyBySlug(slug: string): Promise<JobCompany | null> {
  return (await loadJobs()).find((j) => j.company.slug === slug)?.company ?? null;
}

export async function getCompanyPage(slug: string): Promise<CompanyPage | null> {
  return companyPage(await loadJobs(), slug);
}

/** Trang công ty đưa vào sitemap: chỉ công ty có tin thật đang hiển thị. */
export async function getSitemapCompanies(): Promise<string[]> {
  const { jobs, sample } = await loadSource();
  return sample ? [] : [...new Set(jobs.map((j) => j.company.slug))];
}

export async function getJobTotals(): Promise<{ jobs: number; companies: number; provinces: number }> {
  return jobTotals(await loadJobs());
}

/** Tin đưa vào sitemap: chỉ tin thật. */
export async function getSitemapJobs(): Promise<Array<Pick<Job, "slug" | "postedAt">>> {
  const { jobs, sample } = await loadSource();
  return sample ? [] : jobs.map(({ slug, postedAt }) => ({ slug, postedAt }));
}
