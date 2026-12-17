import { describe, expect, it } from "vitest";
import { jobPostingHasValidLocation, jobPostingJsonLd } from "@/lib/job-export";
import { ABROAD } from "@/lib/jobboard";
import { importedJobs } from "@/server/jobboard/imported";
import { FIELDS } from "../../prisma/seed/catalog";
import { PROVINCES } from "../../prisma/seed/provinces";

const catalog = {
  provinces: PROVINCES.map((p) => ({ slug: p.slug, name: p.name, region: p.region, isRemote: p.isRemote ?? false })),
  fields: FIELDS.map((f) => ({ slug: f.slug, name: f.name })),
};
const jobs = importedJobs(catalog, new Date("2026-12-11T12:00:00+07:00"));
const BASE = "https://sharejob.vn";

/** Trường Google for Jobs bắt buộc: title, description, datePosted, hiringOrganization.name, jobLocation (hoặc làm từ xa). */
function expectGoogleRequired(data: Record<string, unknown>) {
  expect(typeof data.title).toBe("string");
  expect(String(data.description).length).toBeGreaterThan(0);
  expect(new Date(String(data.datePosted)).getTime()).not.toBeNaN();
  expect(new Date(String(data.validThrough)).getTime()).not.toBeNaN();
  expect((data.hiringOrganization as { name: string }).name).toBeTruthy();
  const remote = data.jobLocationType === "TELECOMMUTE";
  const locations = (data.jobLocation as Array<{ address: Record<string, string> }> | undefined) ?? [];
  expect(remote || locations.length > 0).toBe(true);
  for (const l of locations) {
    expect(l.address["@type"]).toBe("PostalAddress");
    expect(l.address.addressCountry).toBe("VN");
    expect(l.address.addressRegion).toBeTruthy();
  }
}

describe("dữ liệu JobPosting cho Google for Jobs", () => {
  const eligible = jobs.filter(jobPostingHasValidLocation);

  it("mọi tin nhập sẵn có địa điểm hợp lệ đều đủ trường bắt buộc", () => {
    expect(eligible.length).toBeGreaterThan(0);
    for (const job of eligible) expectGoogleRequired(jobPostingJsonLd(job, { baseUrl: BASE }));
  });

  it("có url tuyệt đối, identifier và logo tuyệt đối khi biết địa chỉ gốc", () => {
    const withLogo = eligible.find((j) => j.company.logo)!;
    const data = jobPostingJsonLd(withLogo, { baseUrl: `${BASE}/` });
    expect(data.url).toBe(`${BASE}/viec-lam/${withLogo.slug}`);
    expect(data.identifier).toMatchObject({ "@type": "PropertyValue", value: withLogo.slug });
    const org = data.hiringOrganization as { logo?: string };
    expect(org.logo).toBe(`${BASE}${withLogo.company.logo}`);
  });

  it("không biết địa chỉ gốc thì không bịa url hay logo tương đối", () => {
    const withLogo = eligible.find((j) => j.company.logo)!;
    const data = jobPostingJsonLd(withLogo);
    expect(data).not.toHaveProperty("url");
    expect(data.hiringOrganization).not.toHaveProperty("logo");
  });

  it("directApply chỉ true khi tin nhận hồ sơ trên sharejob.vn", () => {
    const job = eligible[0]!;
    expect(jobPostingJsonLd(job).directApply).toBe(false);
    expect(jobPostingJsonLd(job, { directApply: true }).directApply).toBe(true);
  });

  it("lương thoả thuận thì không có baseSalary, có lương thì đúng đơn vị đồng/tháng", () => {
    const negotiable = eligible.find((j) => j.salaryMin === null && j.salaryMax === null);
    if (negotiable) expect(jobPostingJsonLd(negotiable)).not.toHaveProperty("baseSalary");
    const base = eligible[0]!;
    const priced = jobPostingJsonLd({ ...base, salaryMin: 12, salaryMax: 15 });
    expect(priced.baseSalary).toMatchObject({
      currency: "VND",
      value: { unitText: "MONTH", minValue: 12_000_000, maxValue: 15_000_000 },
    });
  });

  it("tin chỉ ở nước ngoài (không rõ nước) bị coi là thiếu địa điểm và không xuất jobLocation rỗng", () => {
    const abroad = jobs.find((j) => j.provinces.length === 1 && j.provinces[0]!.slug === ABROAD.slug)!;
    expect(jobPostingHasValidLocation(abroad)).toBe(false);
    expect(jobPostingJsonLd(abroad)).not.toHaveProperty("jobLocation");
    // Tin có cả nơi ở Việt Nam và nước ngoài chỉ giữ nơi ở Việt Nam
    const mixed = { ...eligible[0]!, provinces: [ABROAD, ...eligible[0]!.provinces] };
    const locations = jobPostingJsonLd(mixed).jobLocation as Array<{ address: Record<string, string> }>;
    expect(locations.every((l) => l.address.addressCountry === "VN")).toBe(true);
  });

  it("vừa có nơi làm việc vừa cho làm từ xa thì chỉ khai nơi làm việc, không gắn TELECOMMUTE", () => {
    const hybrid = {
      ...eligible[0]!,
      provinces: [
        ...eligible[0]!.provinces,
        { slug: "lam-viec-tu-xa", name: "Làm việc từ xa", region: null, isRemote: true },
      ],
    };
    const data = jobPostingJsonLd(hybrid);
    expect(data).not.toHaveProperty("jobLocationType");
    expect(data).not.toHaveProperty("applicantLocationRequirements");
    expectGoogleRequired(data);
  });

  it("làm từ xa không cần địa chỉ vẫn hợp lệ", () => {
    const remote = {
      ...eligible[0]!,
      provinces: [{ slug: "lam-viec-tu-xa", name: "Làm việc từ xa", region: null, isRemote: true }],
    };
    expect(jobPostingHasValidLocation(remote)).toBe(true);
    const data = jobPostingJsonLd(remote);
    expect(data.jobLocationType).toBe("TELECOMMUTE");
    expectGoogleRequired(data);
  });
});
