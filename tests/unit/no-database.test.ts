import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Chạm vào bất kỳ bảng nào là lỗi: chế độ xem giao diện không được gọi cơ sở dữ liệu
vi.mock("@/lib/db", () => ({
  db: new Proxy(
    {},
    {
      get(_target, table) {
        throw new Error(`không được chạm cơ sở dữ liệu (db.${String(table)})`);
      },
    },
  ),
}));

import { hasDatabase } from "@/lib/runtime";
import {
  getCompanyPage,
  getJobCatalog,
  getJobBySlug,
  getJobMap,
  getProvinceStats,
  getSitemapCompanies,
  getSitemapJobs,
  jobsAreSample,
  searchJobs,
} from "@/server/jobboard";
import { getPublishedDoc } from "@/server/legal";
import { getCompanyTeaser, getLiveCompanyProfile, listLiveCompanySlugs } from "@/server/company/public";
import { getHandbookArticle, listHandbookArticles, listHandbookCategories } from "@/server/handbook";
import { HANDBOOK_ARTICLES } from "@/server/handbook/articles";
import { getSetting, settingSchemas } from "@/server/settings";
import { FIELDS } from "../../prisma/seed/catalog";
import { PROVINCES } from "../../prisma/seed/provinces";

describe("chế độ xem giao diện khi chưa cấu hình cơ sở dữ liệu", () => {
  let saved: string | undefined;
  beforeEach(() => {
    saved = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    // Bộ tin nhập sẵn có hạn nộp: cố định ngày để test không đổi kết quả theo thời gian
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-11T12:00:00+07:00"));
  });
  afterEach(() => {
    vi.useRealTimers();
    if (saved === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = saved;
  });

  it("nhận biết theo biến DATABASE_URL: thiếu hoặc chỉ có khoảng trắng là chưa cấu hình", () => {
    expect(hasDatabase()).toBe(false);
    process.env.DATABASE_URL = "   ";
    expect(hasDatabase()).toBe(false);
    process.env.DATABASE_URL = "postgresql://u:p@host:5432/db";
    expect(hasDatabase()).toBe(true);
  });

  it("trang công ty chưa có phần giới thiệu: chỉ còn danh sách tin", async () => {
    await expect(getLiveCompanyProfile("cong-ty-abc")).resolves.toBeNull();
    await expect(getCompanyTeaser("cong-ty-abc")).resolves.toBeNull();
    await expect(listLiveCompanySlugs()).resolves.toEqual([]);
  });

  it("cài đặt trả giá trị mặc định của schema mà không gọi cơ sở dữ liệu", async () => {
    await expect(getSetting("site")).resolves.toEqual(settingSchemas.site.parse({}));
    await expect(getSetting("map")).resolves.toEqual(settingSchemas.map.parse({}));
    const company = await getSetting("company");
    // Thông tin pháp nhân mặc định là chỗ trống dạng "[...]" - chân trang không hiện các giá trị này
    expect(company.name).toMatch(/^\[.*\]$/);
  });

  it("danh mục tỉnh/thành và ngành lấy từ bộ seed, đúng thứ tự seed", async () => {
    const catalog = await getJobCatalog();
    expect(catalog.provinces.map((p) => p.slug)).toEqual(PROVINCES.map((p) => p.slug));
    expect(catalog.fields.map((f) => f.slug)).toEqual(FIELDS.map((f) => f.slug));
    expect(catalog.provinces.filter((p) => p.isRemote)).toHaveLength(1);
    expect(catalog.provinces.every((p) => typeof p.isRemote === "boolean")).toBe(true);
  });

  it("trang việc làm và bản đồ có dữ liệu để hiển thị", async () => {
    const result = await searchJobs({});
    expect(result.total).toBeGreaterThan(0);
    const stats = await getProvinceStats();
    expect(stats.some((s) => s.count > 0)).toBe(true);
    const map = await getJobMap({ field: "it" });
    expect(map.total).toBeGreaterThan(0);
    expect(map.areaJobs.jobs.length).toBeGreaterThan(0);
  });

  it("tin việc làm là bộ tin thật nhập sẵn, không phải dữ liệu minh hoạ", async () => {
    await expect(jobsAreSample()).resolves.toBe(false);
    await expect(getSitemapJobs()).resolves.toHaveLength(14);
  });

  it("trang công ty gom đúng tin của công ty đó, công ty không có tin thì không có trang", async () => {
    const slugs = await getSitemapCompanies();
    expect(slugs.length).toBeGreaterThan(0);
    const pages = await Promise.all(slugs.map((s) => getCompanyPage(s)));
    expect(pages.reduce((n, p) => n + p!.total, 0)).toBe(14);
    for (const [i, p] of pages.entries()) expect(p!.jobs.every((j) => j.company.slug === slugs[i])).toBe(true);
    await expect(getCompanyPage("khong-co-cong-ty-nay")).resolves.toBeNull();
  });

  it("trang cho doanh nghiệp và cộng tác viên có đủ số liệu mặc định", async () => {
    await expect(getSetting("jobs")).resolves.toEqual(settingSchemas.jobs.parse({}));
    // Tin nhập sẵn (iconnex) không bao giờ nhận hồ sơ qua sharejob.vn và không còn email hay đường dẫn nhận hồ sơ riêng
    const first = (await searchJobs({})).items[0]!;
    await expect(getJobBySlug(first.slug)).resolves.toMatchObject({ acceptApplications: false });
    await expect(getSetting("partner")).resolves.toEqual(settingSchemas.partner.parse({}));
  });

  it("văn bản chính sách chưa có (nằm trong cơ sở dữ liệu) thay vì báo lỗi", async () => {
    await expect(getPublishedDoc("TERMS")).resolves.toBeNull();
  });

  it("cẩm nang xin việc dùng bộ bài khởi đầu trong mã", async () => {
    const articles = await listHandbookArticles();
    expect(articles.map((a) => a.slug)).toEqual(HANDBOOK_ARTICLES.map((a) => a.slug));
    expect((await listHandbookCategories()).length).toBeGreaterThan(0);
    await expect(getHandbookArticle(HANDBOOK_ARTICLES[0]!.slug)).resolves.toMatchObject({ aiAssisted: true });
  });
});
