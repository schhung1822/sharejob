import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { niceTicks } from "@/components/jobs/chart-scale";
import { COMPANY_GLYPH_KEYS } from "@/components/jobs/company-mark";
import { computeMapBreaks, mapClass, mapLegendLabels, pickSpacedLabels } from "@/components/jobs/map-scale";
import { VN_MAP_ISLANDS, VN_MAP_SHAPES, VN_MAP_SIZE } from "@/components/jobs/vn-map-data";
import { formatSalaryRange } from "@/lib/format";
import {
  JOBS_PER_PAGE,
  JOB_GROUPS,
  describeJobFilters,
  jobGroupColor,
  jobGroupOf,
  jobLocationLabel,
  jobMapHref,
  jobsHref,
  mapJobsResultSchema,
  parseJobFilters,
  toJobMapFilters,
} from "@/lib/jobboard";
import { PROVINCE_GEO, hasProvinceGeo } from "@/lib/vn-geo";
import {
  TILE_MAX_ZOOM,
  TILE_MIN_ZOOM,
  buildTileUrl,
  clientTiles,
  isTileCoord,
  isTileInServiceArea,
  isTileTemplate,
  parseAttribution,
  parseTileY,
} from "@/server/jobboard/tiles";
import {
  fieldStats,
  filterIn,
  homeJobs,
  jobMapIn,
  jobTotals,
  mapJobsIn,
  marketToday,
  pickMapArea,
  provinceStats,
  relatedTo,
  searchIn,
  topCompanies,
} from "@/server/jobboard/query";
import { SAMPLE_JOB_COUNT, buildSampleJobs } from "@/server/jobboard/sample";
import { FIELDS } from "../../prisma/seed/catalog";
import { PROVINCES } from "../../prisma/seed/provinces";

const catalog = {
  provinces: PROVINCES.map((p) => ({ slug: p.slug, name: p.name, region: p.region, isRemote: p.isRemote ?? false })),
  fields: FIELDS.map((f) => ({ slug: f.slug, name: f.name })),
};
const NOW = new Date("2026-12-02T03:00:00.000Z");
const jobs = buildSampleJobs(catalog, NOW);

describe("bản đồ việc làm - hình 34 tỉnh/thành", () => {
  it("có đúng một hình cho mỗi tỉnh/thành trong danh mục (trừ Làm việc từ xa)", () => {
    const mapped = catalog.provinces.filter((p) => !p.isRemote).map((p) => p.slug);
    expect(VN_MAP_SHAPES.map((s) => s.slug).sort()).toEqual([...mapped].sort());
    expect(mapped).toHaveLength(34);
  });

  it("hình và điểm đặt nhãn nằm trong khung bản đồ", () => {
    for (const s of VN_MAP_SHAPES) {
      expect(s.d.startsWith("M")).toBe(true);
      expect(s.cx).toBeGreaterThan(0);
      expect(s.cx).toBeLessThan(VN_MAP_SIZE.width);
      expect(s.cy).toBeGreaterThan(0);
      expect(s.cy).toBeLessThan(VN_MAP_SIZE.height);
    }
  });

  it("luôn có Hoàng Sa (Đà Nẵng) và Trường Sa (Khánh Hòa)", () => {
    expect(VN_MAP_ISLANDS.map((g) => [g.key, g.province])).toEqual([
      ["hoang-sa", "da-nang"],
      ["truong-sa", "khanh-hoa"],
    ]);
    for (const g of VN_MAP_ISLANDS) expect(g.dots.length).toBeGreaterThan(3);
  });
});

describe("bản đồ việc làm - thang màu", () => {
  it("ngưỡng tăng dần và làm tròn về số dễ đọc", () => {
    expect(computeMapBreaks(178)).toEqual([2, 10, 20, 50]);
    expect(computeMapBreaks(5)).toEqual([1, 2, 3, 4]);
    expect(computeMapBreaks(0)).toEqual([1, 2, 3, 4]);
    for (const max of [6, 9, 37, 240, 1800, 52000]) {
      const b = computeMapBreaks(max);
      expect(b).toHaveLength(4);
      for (let i = 1; i < b.length; i++) expect(b[i]!).toBeGreaterThan(b[i - 1]!);
    }
  });

  it("xếp lớp: 0 việc là lớp 0, vượt ngưỡng cuối là lớp 5", () => {
    const b = [2, 10, 20, 50];
    expect([0, 1, 2, 3, 10, 11, 20, 21, 50, 51, 9999].map((n) => mapClass(n, b))).toEqual([
      0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5,
    ]);
    expect(mapClass(Number.NaN, b)).toBe(0);
  });

  it("nhãn chú giải khớp ngưỡng", () => {
    expect(mapLegendLabels([2, 10, 20, 50])).toEqual(["1 - 2", "3 - 10", "11 - 20", "21 - 50", "Trên 50"]);
    expect(mapLegendLabels([1, 2, 3, 4])).toEqual(["1", "2", "3", "4", "Trên 4"]);
  });

  it("chỉ gắn nhãn cho điểm lớn nhất, không đè lên nhau, bỏ điểm không có việc", () => {
    const picked = pickSpacedLabels(
      [
        { id: "a", x: 0, y: 0, value: 100 },
        { id: "b", x: 5, y: 0, value: 90 },
        { id: "c", x: 100, y: 0, value: 10 },
        { id: "d", x: 300, y: 0, value: 0 },
      ],
      40,
      5,
    );
    expect(picked.map((p) => p.id)).toEqual(["a", "c"]);
  });
});

describe("bộ lọc việc làm trên URL", () => {
  it("đọc tham số tiếng Việt, bỏ giá trị lạ", () => {
    expect(
      parseJobFilters({ q: "  kế toán ", tinh: "ha-noi", nganh: "finance", luong: "15-25", trang: "3", loai: "x" }),
    ).toEqual({ q: "kế toán", province: "ha-noi", field: "finance", salary: "15-25", page: 3 });
    expect(parseJobFilters({ luong: "1000", "kinh-nghiem": "abc", "sap-xep": "hack", trang: "-4" })).toEqual({});
    expect(parseJobFilters({ q: ["a", "b"], trang: "khong-phai-so" })).toEqual({ q: "a" });
    expect(parseJobFilters({ q: "x".repeat(200) }).q).toBeUndefined();
  });

  it("tạo link gọn: bỏ tham số rỗng, trang 1 và sắp xếp mặc định; đổi bộ lọc thì về trang 1", () => {
    expect(jobsHref({})).toBe("/viec-lam");
    expect(jobsHref({ province: "ha-noi", page: 1, sort: "moi-nhat" })).toBe("/viec-lam?tinh=ha-noi");
    expect(jobsHref({ province: "ha-noi", page: 4 }, { salary: "15-25" })).toBe("/viec-lam?tinh=ha-noi&luong=15-25");
    expect(jobsHref({ province: "ha-noi", salary: "15-25" }, { salary: undefined, page: 2 })).toBe(
      "/viec-lam?tinh=ha-noi&trang=2",
    );
    expect(jobsHref({ q: "kế toán & thuế" })).toBe("/viec-lam?q=k%E1%BA%BF+to%C3%A1n+%26+thu%E1%BA%BF");
  });

  it("tiêu đề trang theo bộ lọc", () => {
    expect(describeJobFilters({}, catalog).title).toBe("Tất cả việc làm");
    expect(describeJobFilters({ province: "ha-noi", field: "it" }, catalog).title).toBe(
      "Việc làm IT - Phần mềm ở Hà Nội",
    );
    expect(describeJobFilters({ province: "lam-viec-tu-xa" }, catalog).title).toBe("Việc làm - Làm việc từ xa");
    expect(describeJobFilters({ province: "khong-co" }, catalog).province).toBeUndefined();
  });
});

describe("định dạng việc làm", () => {
  it("mức lương theo triệu đồng", () => {
    expect(formatSalaryRange(15, 25)).toBe("15 - 25 triệu");
    expect(formatSalaryRange(20, null)).toBe("Từ 20 triệu");
    expect(formatSalaryRange(null, 12)).toBe("Đến 12 triệu");
    expect(formatSalaryRange(12.5, 12.5)).toBe("12,5 triệu");
    expect(formatSalaryRange(null, null)).toBe("Thoả thuận");
    expect(formatSalaryRange(undefined, Number.NaN)).toBe("Thoả thuận");
  });

  it("nơi làm việc", () => {
    expect(jobLocationLabel([])).toBe("Toàn quốc");
    expect(jobLocationLabel([{ name: "Hà Nội" }, { name: "Đà Nẵng" }])).toBe("Hà Nội, Đà Nẵng");
    expect(jobLocationLabel([{ name: "Hà Nội" }, { name: "Đà Nẵng" }, { name: "Huế" }])).toBe("Hà Nội và 2 nơi khác");
  });
});

describe("dữ liệu minh hoạ", () => {
  it("cố định theo seed và chỉ dùng tỉnh/thành, ngành có trong danh mục", () => {
    expect(jobs).toHaveLength(SAMPLE_JOB_COUNT);
    expect(buildSampleJobs(catalog, NOW)).toEqual(jobs);
    const provinceSlugs = new Set(catalog.provinces.map((p) => p.slug));
    const fieldSlugs = new Set(catalog.fields.map((f) => f.slug));
    for (const job of jobs) {
      expect(fieldSlugs.has(job.field.slug)).toBe(true);
      expect(job.provinces.length).toBeGreaterThan(0);
      for (const p of job.provinces) expect(provinceSlugs.has(p.slug)).toBe(true);
      if (job.salaryMin !== null && job.salaryMax !== null) expect(job.salaryMax).toBeGreaterThan(job.salaryMin);
      expect(new Date(job.postedAt).getTime()).toBeLessThanOrEqual(NOW.getTime());
      expect(new Date(job.deadline).getTime()).toBeGreaterThan(new Date(job.postedAt).getTime());
    }
    expect(new Set(jobs.map((j) => j.slug)).size).toBe(jobs.length);
  });

  it("không sinh việc khi danh mục trống hoặc ngành/tỉnh đã bị gỡ", () => {
    expect(buildSampleJobs({ provinces: [], fields: catalog.fields }, NOW)).toEqual([]);
    expect(buildSampleJobs({ provinces: catalog.provinces, fields: [] }, NOW)).toEqual([]);
    const onlyIt = buildSampleJobs({ provinces: catalog.provinces, fields: [{ slug: "it", name: "IT" }] }, NOW);
    expect(onlyIt.length).toBeGreaterThan(0);
    expect(new Set(onlyIt.map((j) => j.field.slug))).toEqual(new Set(["it"]));
  });
});

describe("tìm và thống kê việc làm", () => {
  it("lọc theo tỉnh/thành, ngành, lương, kinh nghiệm và phân trang", () => {
    const all = searchIn(jobs, {});
    expect(all.total).toBe(jobs.length);
    expect(all.items).toHaveLength(JOBS_PER_PAGE);
    expect(all.pageCount).toBe(Math.ceil(jobs.length / JOBS_PER_PAGE));

    const hn = searchIn(jobs, { province: "ha-noi", salary: "15-25", experience: "1-2" });
    expect(hn.total).toBeGreaterThan(0);
    for (const j of hn.items) {
      expect(j.provinces.some((p) => p.slug === "ha-noi")).toBe(true);
      expect(j.experienceYears).toBeGreaterThanOrEqual(1);
      expect(j.experienceYears).toBeLessThanOrEqual(2);
      expect(j.salaryMin ?? 0).toBeLessThan(25);
      expect(j.salaryMax ?? j.salaryMin ?? 0).toBeGreaterThanOrEqual(15);
    }

    const negotiable = searchIn(jobs, { salary: "thoa-thuan" });
    expect(negotiable.total).toBeGreaterThan(0);
    for (const j of negotiable.items) expect([j.salaryMin, j.salaryMax]).toEqual([null, null]);

    expect(searchIn(jobs, { page: 9999 }).page).toBe(all.pageCount);
    expect(searchIn(jobs, { province: "khong-co" }).total).toBe(0);
  });

  it("từ khoá không phân biệt dấu, khớp mọi từ", () => {
    const a = searchIn(jobs, { q: "ke toan" });
    const b = searchIn(jobs, { q: "Kế  Toán" });
    expect(a.total).toBeGreaterThan(0);
    expect(a.total).toBe(b.total);
    expect(searchIn(jobs, { q: "ke toan flutter" }).total).toBe(0);
  });

  it("sắp xếp lương cao nhất, việc thoả thuận xuống cuối", () => {
    const top = searchIn(jobs, { sort: "luong-cao" }).items.map((j) => j.salaryMax ?? j.salaryMin ?? -1);
    expect([...top].sort((x, y) => y - x)).toEqual(top);
  });

  it("thống kê theo tỉnh/thành khớp tổng số việc và có đủ mọi tỉnh trong danh mục", () => {
    const stats = provinceStats(jobs, catalog.provinces);
    expect(stats).toHaveLength(catalog.provinces.length);
    const assignments = jobs.reduce((n, j) => n + j.provinces.length, 0);
    expect(stats.reduce((n, s) => n + s.count, 0)).toBe(assignments);
    const hcm = stats.find((s) => s.slug === "ho-chi-minh")!;
    expect(hcm.count).toBe(searchIn(jobs, { province: "ho-chi-minh" }).total);
    expect(hcm.topFields.length).toBeLessThanOrEqual(3);
    expect(stats.find((s) => s.slug === "lai-chau")!.count).toBe(0);
  });

  it("thống kê ngành, công ty, tổng số và việc tương tự", () => {
    expect(fieldStats(jobs, catalog.fields).reduce((n, f) => n + f.count, 0)).toBe(jobs.length);
    const companies = topCompanies(jobs, 5);
    expect(companies).toHaveLength(5);
    expect(companies[0]!.jobCount).toBeGreaterThanOrEqual(companies[4]!.jobCount);
    const totals = jobTotals(jobs);
    expect(totals.jobs).toBe(jobs.length);
    expect(totals.provinces).toBeLessThanOrEqual(34);

    const home = homeJobs(jobs, 6);
    expect(home.featured.every((j) => j.featured)).toBe(true);
    const featuredIds = new Set(home.featured.map((j) => j.id));
    expect(home.latest.some((j) => featuredIds.has(j.id))).toBe(false);

    const related = relatedTo(jobs, jobs[0]!, 4);
    expect(related.every((j) => j.id !== jobs[0]!.id && j.field.slug === jobs[0]!.field.slug)).toBe(true);
    expect(related[0]).not.toHaveProperty("description");
  });
});

describe("bản đồ đường phố - dữ liệu chấm việc làm", () => {
  it("mỗi tỉnh/thành trên bản đồ cả nước đều có toạ độ trung tâm trong lãnh thổ Việt Nam", () => {
    for (const shape of VN_MAP_SHAPES) {
      expect(hasProvinceGeo(shape.slug), shape.slug).toBe(true);
      const { center, zoom, hubs } = PROVINCE_GEO[shape.slug]!;
      for (const [lat, lng] of [center, ...(hubs ?? []).map((h) => h.at)]) {
        expect(lat).toBeGreaterThan(8.3);
        expect(lat).toBeLessThan(23.5);
        expect(lng).toBeGreaterThan(102);
        expect(lng).toBeLessThan(109.6);
      }
      expect(zoom).toBeGreaterThanOrEqual(10);
    }
    expect(hasProvinceGeo("lam-viec-tu-xa")).toBe(false);
    expect(hasProvinceGeo("toString")).toBe(false);
  });

  it("việc minh hoạ có toạ độ gần trung tâm tỉnh; việc từ xa không có toạ độ", () => {
    for (const job of jobs) {
      const first = job.provinces[0]!;
      if (first.isRemote) {
        expect(job.location).toBeNull();
        continue;
      }
      expect(job.location).not.toBeNull();
      const geo = PROVINCE_GEO[first.slug]!;
      const anchors = [geo.center, ...(geo.hubs ?? []).map((h) => h.at)];
      const near = anchors.some(
        ([lat, lng]) => Math.abs(lat - job.location!.lat) <= 0.04 && Math.abs(lng - job.location!.lng) <= 0.04,
      );
      expect(near, `${job.id} ${first.slug}`).toBe(true);
    }
  });

  it("gom nhóm ngành cho màu chấm: tối đa 5 nhóm, ngành lạ vào nhóm khác", () => {
    expect(JOB_GROUPS).toHaveLength(5);
    expect(jobGroupOf("it")).toBe("tech");
    expect(jobGroupOf("sales")).toBe("sales");
    expect(jobGroupOf("nganh-moi-admin-them")).toBe("other");
    expect(jobGroupColor("sales")).toBe("var(--chart-1)");
    expect(jobGroupColor("education")).toBe("var(--chart-5)");
    expect(jobGroupColor("other")).toBe("var(--muted-foreground)");
    const all = JOB_GROUPS.flatMap((g) => [...g.fields]);
    expect(new Set(all).size).toBe(all.length);
  });

  it("chấm của một tỉnh: đúng tỉnh, có giới hạn, khớp dữ liệu trả về trình duyệt", () => {
    const hcm = mapJobsIn(jobs, "ho-chi-minh");
    expect(hcm.total).toBe(searchIn(jobs, { province: "ho-chi-minh" }).total);
    expect(hcm.jobs.length).toBeGreaterThan(0);
    expect(hcm.jobs.length).toBeLessThanOrEqual(hcm.total);
    expect(mapJobsResultSchema.parse(JSON.parse(JSON.stringify(hcm)))).toEqual(hcm);
    expect(hcm.jobs.some((j) => j.hot)).toBe(true);
    for (const j of hcm.jobs) expect(Math.abs(j.lat - 10.79)).toBeLessThan(0.2);

    expect(mapJobsIn(jobs, "ho-chi-minh", 5).jobs).toHaveLength(5);
    expect(mapJobsIn(jobs, "khong-co")).toEqual({ province: "khong-co", total: 0, jobs: [] });
    expect(mapJobsIn(jobs, "lam-viec-tu-xa").jobs).toEqual([]);
    expect(mapJobsIn(jobs, "lam-viec-tu-xa").total).toBeGreaterThan(0);
  });
});

describe("bản đồ đường phố - ảnh nền", () => {
  const sample = "https://tiles.example.vn/base/{z}/{x}/{y}{r}.png";

  it("chỉ nhận mẫu https có đủ {z} {x} {y}", () => {
    expect(isTileTemplate(sample)).toBe(true);
    expect(isTileTemplate("https://{s}.tiles.example.vn/{z}/{x}/{y}.png?api_key=abc")).toBe(true);
    expect(isTileTemplate("http://tiles.example.vn/{z}/{x}/{y}.png")).toBe(false);
    expect(isTileTemplate("https://tiles.example.vn/{z}/{x}.png")).toBe(false);
    expect(isTileTemplate("https://user:pass@tiles.example.vn/{z}/{x}/{y}.png")).toBe(false);
    expect(isTileTemplate("javascript:alert(1)//{z}{x}{y}")).toBe(false);
    expect(isTileTemplate("")).toBe(false);
    expect(isTileTemplate(undefined)).toBe(false);
  });

  it("chỉ dựng địa chỉ cho ô nằm trong lưới và trong khoảng thu phóng cho phép", () => {
    expect(isTileCoord(12, 3261, 1923)).toBe(true);
    expect(isTileCoord(12, 4096, 0)).toBe(false);
    expect(isTileCoord(12, -1, 0)).toBe(false);
    expect(isTileCoord(TILE_MIN_ZOOM - 1, 0, 0)).toBe(false);
    expect(isTileCoord(TILE_MAX_ZOOM + 1, 0, 0)).toBe(false);
    expect(isTileCoord(12.5, 1, 1)).toBe(false);
    expect(buildTileUrl(sample, 12, 3261, 1923)).toBe("https://tiles.example.vn/base/12/3261/1923.png");
    expect(buildTileUrl(sample, 12, 3261, 1923, true)).toBe("https://tiles.example.vn/base/12/3261/1923@2x.png");
    expect(buildTileUrl("https://{s}.t.example.vn/{z}/{x}/{y}.png", 12, 1, 1)).toBe(
      "https://c.t.example.vn/12/1/1.png",
    );
    expect(buildTileUrl(sample, 12, 99999, 1)).toBeNull();
    expect(buildTileUrl("http://x/{z}/{x}/{y}", 12, 1, 1)).toBeNull();
  });

  it("đọc tham số ô cuối đường dẫn, từ chối chuỗi lạ", () => {
    expect(parseTileY("1923")).toEqual({ y: 1923, retina: false });
    expect(parseTileY("1923@2x")).toEqual({ y: 1923, retina: true });
    for (const bad of ["", "-1", "1923.png", "1923@3x", "19 23", "../1", "12345678"])
      expect(parseTileY(bad)).toBeNull();
  });

  it("bộ ảnh nền cho trình duyệt: tải thẳng hoặc qua máy chủ; chưa có ảnh nền tối thì trả null", () => {
    const base = { tileUrl: sample, tileUrlDark: "", attribution: "© Nguồn", proxyTiles: false };
    expect(clientTiles(base)).toEqual({
      light: sample,
      dark: null,
      attribution: [{ label: "© Nguồn", url: null }],
    });
    expect(clientTiles({ ...base, tileUrlDark: "https://tiles.example.vn/dark/{z}/{x}/{y}.png" }).dark).toBe(
      "https://tiles.example.vn/dark/{z}/{x}/{y}.png",
    );
    const proxied = clientTiles({ ...base, tileUrlDark: sample, proxyTiles: true });
    expect(proxied.light).toBe("/api/map/tile/light/{z}/{x}/{y}{r}");
    expect(proxied.dark).toBe("/api/map/tile/dark/{z}/{x}/{y}{r}");
    expect(clientTiles({ ...base, proxyTiles: true }).dark).toBeNull();
  });
});

describe("bản đồ đường phố - giới hạn vùng và ghi nguồn", () => {
  it("đường tải qua máy chủ chỉ phục vụ ô chạm đất liền Việt Nam, từ mức thu phóng của bản đồ trở lên", () => {
    expect(isTileInServiceArea(12, 3261, 1923)).toBe(true); // TP. Hồ Chí Minh
    expect(isTileInServiceArea(12, 3251, 1803)).toBe(true); // Hà Nội
    expect(isTileInServiceArea(13, 6559, 3736)).toBe(true); // Đà Nẵng
    expect(isTileInServiceArea(12, 3322, 1860)).toBe(false); // quần đảo Hoàng Sa - ngoài vùng phục vụ
    expect(isTileInServiceArea(12, 3350, 1930)).toBe(false); // quần đảo Trường Sa - ngoài vùng phục vụ
    expect(isTileInServiceArea(12, 2048, 1362)).toBe(false); // châu Âu
    expect(isTileInServiceArea(12, 1, 1)).toBe(false);
    expect(isTileInServiceArea(TILE_MIN_ZOOM - 1, 813, 480)).toBe(false);
    expect(TILE_MIN_ZOOM).toBeGreaterThanOrEqual(11);
  });

  it("tách dòng ghi nguồn thành từng phần, chỉ tạo liên kết https đúng định dạng", () => {
    expect(parseAttribution("[© A](https://a.example/) · [© B](https://b.example/copyright) · © C")).toEqual([
      { label: "© A", url: "https://a.example/" },
      { label: "© B", url: "https://b.example/copyright" },
      { label: "© C", url: null },
    ]);
    expect(parseAttribution("[bấm](javascript:alert(1))")).toEqual([
      { label: "[bấm](javascript:alert(1))", url: null },
    ]);
    expect(parseAttribution("[x](http://khong-https.example/)")[0]!.url).toBeNull();
    expect(parseAttribution("  ")).toEqual([]);
  });
});

describe("logo nhà tuyển dụng trong dữ liệu minh hoạ", () => {
  it("thương hiệu có logo trỏ tới file có thật; thương hiệu đó không kèm quy mô hay mô tả tự đặt", () => {
    const companies = new Map(jobs.map((j) => [j.company.slug, j.company]));
    const branded = [...companies.values()].filter((c) => c.logo);
    expect(branded.map((c) => c.slug).sort()).toEqual([
      "dx-academy",
      "iconnex",
      "kidemy",
      "nextgency",
      "noti-vn",
      "soict",
    ]);
    for (const c of branded) {
      expect(c.logo).toBe(`/brand/employers/${c.slug}.png`);
      expect(existsSync(`public${c.logo}`), c.logo ?? "").toBe(true);
      expect(c.size).toBe("");
      expect(c.about).toBe("");
    }
    expect([...companies.values()].filter((c) => !c.logo).length).toBeGreaterThan(20);
  });

  it("công ty minh hoạ nào cũng có logo tự thiết kế: hình vẽ có trong bộ hình, màu đủ đậm cho hình trắng", () => {
    const companies = [...new Map(jobs.map((j) => [j.company.slug, j.company])).values()];
    /** Độ tương phản WCAG giữa màu #RRGGBB và màu trắng */
    const contrastWithWhite = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 1.05 / (0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05);
    };
    const fictional = companies.filter((c) => !c.logo);
    for (const c of fictional) {
      expect(c.mark, c.name).not.toBeNull();
      expect(COMPANY_GLYPH_KEYS, c.name).toContain(c.mark!.glyph);
      expect(c.mark!.color, c.name).toMatch(/^#[0-9A-F]{6}$/);
      expect(contrastWithWhite(c.mark!.color), c.name).toBeGreaterThanOrEqual(3);
    }
    // Hai công ty không dùng chung một logo (cùng hình vẽ và cùng màu)
    const looks = fictional.map((c) => `${c.mark!.glyph}/${c.mark!.color}`);
    expect(new Set(looks).size).toBe(looks.length);
    // Thương hiệu thật chỉ dùng logo do chủ dịch vụ cung cấp, không kèm logo tự vẽ
    for (const c of companies.filter((x) => x.logo)) expect(c.mark, c.name).toBeNull();
  });
});

describe("thị trường việc làm hôm nay", () => {
  const market = marketToday(jobs, NOW);

  it("7 ngày gần nhất theo giờ Việt Nam, cũ trước mới sau, ngày cuối là hôm nay", () => {
    // 03:00 UTC ngày 02/12 = 10:00 ngày 02/12 giờ Việt Nam
    expect(market.today).toBe("2026-12-02");
    expect(market.daily.map((d) => d.day)).toEqual([
      "2026-11-26",
      "2026-11-27",
      "2026-11-28",
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
    for (const d of market.daily) {
      const from = new Date(`${d.day}T00:00:00+07:00`).getTime();
      const posted = jobs.filter((j) => {
        const t = new Date(j.postedAt).getTime();
        return t >= from && t < from + 86_400_000;
      });
      expect(d.count, d.day).toBe(posted.length);
    }
    // Dữ liệu minh hoạ phải đủ dày để biểu đồ không trống
    expect(market.daily.every((d) => d.count > 0)).toBe(true);
  });

  it("ngày tính theo giờ Việt Nam chứ không theo UTC: 18:00 UTC đã là hôm sau", () => {
    const late = marketToday(jobs, new Date("2026-12-02T18:00:00.000Z"));
    expect(late.today).toBe("2026-12-03");
    expect(late.daily.at(-1)?.day).toBe("2026-12-03");
    expect(late.daily).toHaveLength(7);
  });

  it("các con số chính khớp với danh sách tin", () => {
    const dayAgo = NOW.getTime() - 86_400_000;
    expect(market.newIn24h).toBe(jobs.filter((j) => new Date(j.postedAt).getTime() >= dayAgo).length);
    expect(market.open).toBe(jobs.length);
    expect(market.companies).toBe(jobTotals(jobs).companies);
    expect(market.latest.map((j) => j.id)).toEqual(jobs.slice(0, 4).map((j) => j.id));
    expect(market.latest[0]).not.toHaveProperty("description");
  });

  it("xếp hạng ngành và tỉnh/thành: 5 dòng, giảm dần, khớp thống kê của bản đồ", () => {
    expect(market.byField).toHaveLength(5);
    expect(market.byProvince).toHaveLength(5);
    for (const rows of [market.byField, market.byProvince]) {
      for (let i = 1; i < rows.length; i++) expect(rows[i - 1]!.count).toBeGreaterThanOrEqual(rows[i]!.count);
    }
    expect(market.byField.map((f) => [f.slug, f.count])).toEqual(
      fieldStats(jobs, catalog.fields)
        .slice(0, 5)
        .map((f) => [f.slug, f.count]),
    );
    const byProvince = new Map(provinceStats(jobs, catalog.provinces).map((p) => [p.slug, p.count]));
    for (const p of market.byProvince) expect(p.count, p.name).toBe(byProvince.get(p.slug));
  });

  it("không có tin nào thì mọi số bằng 0 nhưng vẫn đủ 7 ngày", () => {
    const empty = marketToday([], NOW);
    expect(empty).toMatchObject({ newIn24h: 0, open: 0, companies: 0, byField: [], byProvince: [], latest: [] });
    expect(empty.daily).toHaveLength(7);
    expect(empty.daily.every((d) => d.count === 0)).toBe(true);
  });

  it("nấc trục tung là số nguyên tròn, bắt đầu từ 0 và phủ hết giá trị lớn nhất", () => {
    expect(niceTicks(37)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(40)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(3)).toEqual([0, 1, 2, 3]);
    expect(niceTicks(5)).toEqual([0, 2, 4, 6]);
    expect(niceTicks(0)).toEqual([0, 1]);
    for (const max of [1, 7, 12, 55, 99, 180, 640, 2500]) {
      const ticks = niceTicks(max);
      expect(ticks[0]).toBe(0);
      expect(ticks.at(-1)!).toBeGreaterThanOrEqual(max);
      expect(ticks.length).toBeLessThanOrEqual(6);
      expect(ticks.every((t) => Number.isInteger(t))).toBe(true);
    }
  });
});

describe("trang bản đồ việc làm", () => {
  it("link trang bản đồ dùng cùng tên tham số với trang danh sách, bỏ sắp xếp, trang và công ty", () => {
    expect(jobMapHref()).toBe("/ban-do-viec-lam");
    expect(jobMapHref({ province: "ha-noi", field: "it", salary: "15-25", q: "kế toán" })).toBe(
      "/ban-do-viec-lam?q=k%E1%BA%BF+to%C3%A1n&tinh=ha-noi&nganh=it&luong=15-25",
    );
    const parsed = parseJobFilters({
      tinh: "ha-noi",
      "cap-bac": "senior",
      loai: "full-time",
      "sap-xep": "luong-cao",
      trang: "3",
      "cong-ty": "soict",
    });
    expect(toJobMapFilters(parsed)).toEqual({ province: "ha-noi", level: "senior", type: "full-time" });
    // Giá trị lạ trên URL bị bỏ, không thành bộ lọc
    expect(toJobMapFilters(parseJobFilters({ luong: "khong-co", "kinh-nghiem": "100-nam" }))).toEqual({});
  });

  it("lọc dùng chung với trang danh sách: cùng bộ lọc thì cùng số tin", () => {
    for (const f of [
      { field: "it" },
      { salary: "15-25", level: "senior" },
      { q: "ke toan" },
      { type: "part-time", experience: "chua-co" },
    ]) {
      expect(filterIn(jobs, f).length, JSON.stringify(f)).toBe(searchIn(jobs, f).total);
    }
  });

  it("số việc theo tỉnh và chấm trên bản đồ chỉ gồm tin khớp bộ lọc; bộ lọc tỉnh chỉ chọn khu vực đang xem", () => {
    const filters = { field: "it", province: "da-nang" };
    const map = jobMapIn(jobs, catalog.provinces, filters, "ho-chi-minh");
    const it = jobs.filter((j) => j.field.slug === "it");
    expect(map.total).toBe(it.length);
    expect(map.area).toBe("da-nang");
    for (const s of map.stats) {
      expect(s.count, s.name).toBe(it.filter((j) => j.provinces.some((p) => p.slug === s.slug)).length);
    }
    expect(map.areaJobs.province).toBe("da-nang");
    expect(map.areaJobs.total).toBe(map.stats.find((s) => s.slug === "da-nang")!.count);
    const ids = new Set(it.map((j) => j.id));
    expect(map.areaJobs.jobs.length).toBeGreaterThan(0);
    expect(map.areaJobs.jobs.every((j) => ids.has(j.id))).toBe(true);
    // Sắp xếp, trang, công ty trên URL không ảnh hưởng tới bản đồ
    expect(
      jobMapIn(jobs, catalog.provinces, { ...filters, sort: "luong-cao", page: 4, company: "soict" }, "ho-chi-minh"),
    ).toEqual(map);
  });

  it("chọn khu vực mở sẵn: theo người xem, rồi cài đặt nếu còn việc khớp, rồi tỉnh nhiều việc nhất", () => {
    const all = provinceStats(jobs, catalog.provinces);
    expect(pickMapArea(all, "hai-phong", "ha-noi")).toBe("hai-phong");
    expect(pickMapArea(all, undefined, "ha-noi")).toBe("ha-noi");
    // Tỉnh không có trong danh mục hoặc là "Làm việc từ xa" thì bỏ qua
    expect(pickMapArea(all, "khong-co-tinh-nay", "ha-noi")).toBe("ha-noi");
    const remote = catalog.provinces.find((p) => p.isRemote)!;
    expect(pickMapArea(all, remote.slug, "ha-noi")).toBe("ha-noi");
    // Tỉnh mặc định không còn việc khớp bộ lọc → tỉnh đang nhiều việc nhất
    const top = [...all].filter((s) => !s.isRemote).sort((a, b) => b.count - a.count)[0]!;
    const emptied = all.map((s) => (s.slug === "ha-noi" ? { ...s, count: 0 } : s));
    const next = pickMapArea(emptied, undefined, "ha-noi");
    expect(next).not.toBe("ha-noi");
    expect(emptied.find((s) => s.slug === next)!.count).toBeGreaterThan(0);
    expect(top.count).toBeGreaterThan(0);
    // Không tin nào khớp → vẫn mở tỉnh mặc định để bản đồ không trống trơn
    const none = jobMapIn(jobs, catalog.provinces, { q: "khongcovieclamnaonhuthe" }, "ha-noi");
    expect(none).toMatchObject({ total: 0, area: "ha-noi", areaJobs: { total: 0, jobs: [] } });
  });
});
