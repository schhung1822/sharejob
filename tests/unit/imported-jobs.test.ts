import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { jobPostingJsonLd } from "@/lib/job-export";
import { findPostingWarnings, jobPostingInputSchema, parseCoordinates, splitLines } from "@/lib/job-posting";
import { ABROAD } from "@/lib/jobboard";
import { containsIdNumber } from "@/lib/sensitive-id";
import { importedJobSlug, importedJobs, importedLogo } from "@/server/jobboard/imported";
import { jobTotals } from "@/server/jobboard/query";
import { FIELDS } from "../../prisma/seed/catalog";
import { IMPORTED_JOBS, type ImportedJob } from "../../prisma/seed/iconnex-jobs";
import { PROVINCES } from "../../prisma/seed/provinces";

const catalog = {
  provinces: PROVINCES.map((p) => ({ slug: p.slug, name: p.name, region: p.region, isRemote: p.isRemote ?? false })),
  fields: FIELDS.map((f) => ({ slug: f.slug, name: f.name })),
};
const NOW = new Date("2026-12-11T12:00:00+07:00");

const text = (j: ImportedJob) => ({
  title: j.title,
  description: j.description.join("\n"),
  requirements: j.requirements.join("\n"),
  benefits: j.benefits.join("\n"),
});

describe("bộ tin nhập từ iconnex.vn", () => {
  it.each(IMPORTED_JOBS)("tin $sourceId hợp lệ như tin đăng qua form", (j) => {
    const result = jobPostingInputSchema.safeParse({
      ...j,
      ...text(j),
      companyName: j.company,
      headcount: j.headcount || 1,
      negotiable: j.salaryMin === null && j.salaryMax === null,
      skills: j.skills.join(", "),
      // Danh tính doanh nghiệp và cam kết xử lý hồ sơ là bắt buộc với mọi tin đăng qua form (giá trị giả cho phép thử)
      receiverDuty: true,
      taxCode: "0101234567",
      legalName: "Công ty TNHH Ví Dụ",
      confirmed: true,
      publicConsent: true,
    });
    expect(result.error?.issues).toBeUndefined();
  });

  it("tin nhập sẵn không mang email hay đường dẫn nhận hồ sơ và không nhận hồ sơ qua sharejob.vn", () => {
    const jobs = importedJobs(catalog, NOW);
    expect(jobs.length).toBeGreaterThan(0);
    for (const job of jobs) {
      expect(job).not.toHaveProperty("apply");
      expect(job.acceptApplications).toBe(false);
    }
    for (const j of IMPORTED_JOBS) {
      expect(j).not.toHaveProperty("applyEmail");
      expect(j).not.toHaveProperty("applyUrl");
    }
  });

  it.each(IMPORTED_JOBS)("tin $sourceId không phân biệt đối xử, không thu phí, không kèm liên hệ riêng", (j) => {
    expect(findPostingWarnings({ ...text(j), level: j.level, salaryMin: j.salaryMin, salaryMax: j.salaryMax })).toEqual(
      [],
    );
    const all = Object.values(text(j)).join("\n");
    expect(all).not.toMatch(/birth year|nam\/nữ|ưa nhìn/i);
    expect(containsIdNumber(all)).toBe(false);
  });

  it.each(IMPORTED_JOBS)("tin $sourceId hiện đủ mọi dòng, không bị cắt hay gộp", (j) => {
    for (const list of [j.description, j.requirements, j.benefits]) {
      expect(splitLines(list.join("\n"))).toEqual(list);
    }
  });

  it("ngành, nơi làm việc và toạ độ đều hợp lệ; địa chỉ trang không trùng", () => {
    const fields = new Set(FIELDS.map((f) => f.slug));
    const places = new Set([...PROVINCES.map((p) => p.slug), ABROAD.slug]);
    for (const j of IMPORTED_JOBS) {
      expect(fields).toContain(j.fieldSlug);
      for (const s of j.provinceSlugs) expect(places).toContain(s);
      if (j.location) expect(parseCoordinates(`${j.location.lat}, ${j.location.lng}`)).toEqual(j.location);
    }
    expect(new Set(IMPORTED_JOBS.map(importedJobSlug)).size).toBe(IMPORTED_JOBS.length);
  });

  it("chỉ hiện tin còn hạn, mới nhất trước", () => {
    const jobs = importedJobs(catalog, NOW);
    // 16 tin, 2 tin của EPI đã qua hạn nộp 30/11/2026
    expect(jobs).toHaveLength(14);
    expect(jobs.some((j) => j.company.name === "EPI Technologies")).toBe(false);
    expect(jobs.map((j) => j.postedAt)).toEqual([...jobs.map((j) => j.postedAt)].sort().reverse());
    expect(importedJobs(catalog, new Date("2026-12-16T00:00:00+07:00"))).toHaveLength(6);
  });

  it("tin đang tuyển nào cũng có logo, file logo có thật", () => {
    for (const job of importedJobs(catalog, NOW)) {
      expect(job.company.logo, job.company.name).not.toBeNull();
      expect(existsSync(`public${job.company.logo}`), job.company.logo!).toBe(true);
    }
  });

  it("logo chỉ gắn cho đúng tin nhập sẵn, tin người khác đăng cùng tên công ty không được dùng", () => {
    const job = IMPORTED_JOBS.find((j) => j.company === "Techcombank")!;
    expect(importedLogo(importedJobSlug(job), "Techcombank")).toBe("/brand/employers/techcombank.png");
    expect(importedLogo("tuyen-nhan-vien-techcombank-abc123", "Techcombank")).toBeNull();
    expect(importedLogo(importedJobSlug(job), "Công ty khác")).toBeNull();
    expect(importedLogo(importedJobSlug(job), "FPT IS")).toBeNull();
  });

  it("việc ở nước ngoài ghi rõ là nước ngoài, không bị tính là một tỉnh/thành của Việt Nam", () => {
    const jobs = importedJobs(catalog, NOW);
    const abroad = jobs.find((j) => j.company.name === "Lam Research Taiwan")!;
    expect(abroad.provinces).toEqual([ABROAD]);
    expect(abroad.location).toBeNull();
    expect(JSON.stringify(jobPostingJsonLd(abroad))).not.toContain('"addressCountry"');
    // Chỉ Hà Nội và TP. Hồ Chí Minh
    expect(jobTotals(jobs).provinces).toBe(2);
  });
});
