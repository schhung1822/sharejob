import type { MetadataRoute } from "next";
import { jobsHref } from "@/lib/jobboard";
import { getFieldStats, getProvinceStats, getSitemapJobs, jobsAreSample } from "@/server/jobboard";
import { listHandbookArticles } from "@/server/handbook";
import { appBaseUrl } from "@/server/mcp/url";

export const dynamic = "force-dynamic";

/** Sơ đồ trang cho công cụ tìm kiếm. Tin tuyển dụng chỉ vào sơ đồ khi là tin thật. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [base, jobs, sample, articles, fields, provinces] = await Promise.all([
    appBaseUrl(),
    getSitemapJobs(),
    jobsAreSample(),
    listHandbookArticles(),
    getFieldStats(),
    getProvinceStats(),
  ]);
  // Trang theo ngành và theo khu vực: chỉ những nơi đang có ít nhất một tin thật
  const areas = sample
    ? []
    : [
        ...fields.filter((f) => f.count > 0).map((f) => jobsHref({ field: f.slug })),
        ...provinces.filter((p) => p.count > 0).map((p) => jobsHref({ province: p.slug })),
      ];
  const pages = [
    "/",
    "/cv-ai",
    "/cam-nang",
    "/gioi-thieu",
    "/nha-tuyen-dung",
    "/cong-tac-vien",
    // Trang việc làm đang đặt noindex khi dùng dữ liệu minh hoạ
    ...(sample ? [] : ["/viec-lam", "/ban-do-viec-lam"]),
  ];
  return [
    ...[...pages, ...areas].map((path) => ({ url: `${base}${path}` })),
    ...articles.map((a) => ({ url: `${base}/cam-nang/${a.slug}` })),
    ...jobs.map((j) => ({ url: `${base}/viec-lam/${j.slug}`, lastModified: j.postedAt })),
  ];
}
