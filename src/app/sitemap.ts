import type { MetadataRoute } from "next";
import { getSitemapJobs, jobsAreSample } from "@/server/jobboard";
import { listHandbookArticles } from "@/server/handbook";
import { appBaseUrl } from "@/server/mcp/url";

export const dynamic = "force-dynamic";

/** Sơ đồ trang cho công cụ tìm kiếm. Tin tuyển dụng chỉ vào sơ đồ khi là tin thật. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [base, jobs, sample, articles] = await Promise.all([
    appBaseUrl(),
    getSitemapJobs(),
    jobsAreSample(),
    listHandbookArticles(),
  ]);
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
    ...pages.map((path) => ({ url: `${base}${path}` })),
    ...articles.map((a) => ({ url: `${base}/cam-nang/${a.slug}` })),
    ...jobs.map((j) => ({ url: `${base}/viec-lam/${j.slug}`, lastModified: j.postedAt })),
  ];
}
