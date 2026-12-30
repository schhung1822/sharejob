import type { MetadataRoute } from "next";
import { companyHref, jobsHref } from "@/lib/jobboard";
import { listLiveCompanySlugs } from "@/server/company/public";
import { getFieldStats, getProvinceStats, getSitemapCompanies, getSitemapJobs, jobsAreSample } from "@/server/jobboard";
import { listHandbookArticles } from "@/server/handbook";
import { PARTNERS } from "@/lib/handbook";
import { partnerHref } from "@/lib/partners";
import { appBaseUrl } from "@/server/mcp/url";

export const dynamic = "force-dynamic";

/** Sơ đồ trang cho công cụ tìm kiếm. Tin tuyển dụng chỉ vào sơ đồ khi là tin thật. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [base, jobs, hiring, introduced, sample, articles, fields, provinces] = await Promise.all([
    appBaseUrl(),
    getSitemapJobs(),
    getSitemapCompanies(),
    listLiveCompanySlugs(),
    jobsAreSample(),
    listHandbookArticles(),
    getFieldStats(),
    getProvinceStats(),
  ]);
  // Công ty đang có tin, cộng công ty đã có trang giới thiệu (kể cả khi tạm hết tin)
  const companies = [...new Set([...hiring, ...introduced])];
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
    ...PARTNERS.map((p) => ({ url: `${base}${partnerHref(p.slug)}` })),
    ...companies.map((slug) => ({ url: `${base}${companyHref({ slug })}` })),
    ...jobs.map((j) => ({ url: `${base}/viec-lam/${j.slug}`, lastModified: j.postedAt })),
  ];
}
