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
  relatedTo,
  searchIn,
  topCompanies,
  type CompanyStat,
  type JobMapData,
  type JobSearchResult,
} from "./query";
import { buildSampleJobs } from "./sample";
import { clientTiles } from "./tiles";
import { getSetting } from "@/server/settings";
import { hasProvinceGeo } from "@/lib/vn-geo";
import { FIELDS as SEED_FIELDS } from "../../../prisma/seed/catalog";
import { PROVINCES as SEED_PROVINCES } from "../../../prisma/seed/provinces";

/**
 * Lớp đọc dữ liệu của trang việc làm. Giao diện chỉ gọi các hàm ở đây.
 * HIỆN TẠI: tin tuyển dụng là dữ liệu minh hoạ (xem ./sample.ts); tỉnh/thành và ngành lấy từ danh mục thật.
 * Khi có bảng tin tuyển dụng thật: thay `loadJobs()` bằng truy vấn Prisma, đặt JOBS_ARE_SAMPLE = false.
 */
export const JOBS_ARE_SAMPLE = true;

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
      fields: SEED_FIELDS.map((f) => ({ slug: f.slug, name: f.name })),
    };
  }
  const [provinces, fields] = await Promise.all([
    db.province.findMany({
      where: { isActive: true },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { slug: true, name: true, region: true, isRemote: true },
    }),
    db.fieldCategory.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { slug: true, name: true },
    }),
  ]);
  return { provinces, fields };
});

let memo: { key: string; jobs: Job[] } | null = null;

/** Tin đang tuyển, mới nhất trước. Dữ liệu minh hoạ được sinh lại mỗi ngày hoặc khi danh mục đổi. */
const loadJobs = cache(async (): Promise<Job[]> => {
  const catalog = await getJobCatalog();
  const now = new Date();
  const key = [
    toDateInputValue(now),
    catalog.provinces.map((p) => `${p.slug}:${p.name}`).join(","),
    catalog.fields.map((f) => `${f.slug}:${f.name}`).join(","),
  ].join("|");
  if (memo?.key !== key) memo = { key, jobs: buildSampleJobs(catalog, now) };
  return memo.jobs;
});

export async function searchJobs(filters: JobFilters): Promise<JobSearchResult> {
  return searchIn(await loadJobs(), filters);
}

export async function getJobBySlug(slug: string): Promise<Job | null> {
  return (await loadJobs()).find((j) => j.slug === slug) ?? null;
}

export async function getRelatedJobs(job: Job, limit = 4): Promise<JobSummary[]> {
  return relatedTo(await loadJobs(), job, limit);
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

export async function getJobTotals(): Promise<{ jobs: number; companies: number; provinces: number }> {
  return jobTotals(await loadJobs());
}
