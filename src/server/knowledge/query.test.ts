import { beforeEach, describe, expect, it, vi } from "vitest";

const item = (
  label: string,
  importance: number,
  kind: "must" | "nice" | "redflag" = "must",
  keywords: string[] = [],
) => ({
  label,
  description: "",
  importance,
  kind,
  keywords,
  evidence: "",
});

const fixture = {
  provinces: [
    {
      id: "p-hn",
      slug: "ha-noi",
      name: "Hà Nội",
      region: "NORTH",
      aliases: ["HN", "Hanoi", "Thủ đô"],
      isRemote: false,
    },
    {
      id: "p-hcm",
      slug: "ho-chi-minh",
      name: "TP. Hồ Chí Minh",
      region: "SOUTH",
      aliases: ["HCM", "TPHCM", "TP HCM", "Hồ Chí Minh", "Sài Gòn", "Saigon", "Bình Dương", "Vũng Tàu"],
      isRemote: false,
    },
    {
      id: "p-dn",
      slug: "da-nang",
      name: "Đà Nẵng",
      region: "CENTRAL",
      aliases: ["ĐN", "Danang", "Quảng Nam"],
      isRemote: false,
    },
    {
      id: "p-vl",
      slug: "vinh-long",
      name: "Vĩnh Long",
      region: "SOUTH",
      aliases: ["Bến Tre", "Trà Vinh"],
      isRemote: false,
    },
    { id: "p-na", slug: "nghe-an", name: "Nghệ An", region: "CENTRAL", aliases: ["Vinh"], isRemote: false },
    {
      id: "p-remote",
      slug: "lam-viec-tu-xa",
      name: "Làm việc từ xa",
      region: null,
      aliases: ["Remote", "Từ xa", "WFH", "Work from home"],
      isRemote: true,
    },
  ],
  fields: [
    { id: "f-it", name: "Công nghệ thông tin", slug: "cong-nghe-thong-tin", description: null, keywords: ["phần mềm"] },
    { id: "f-mkt", name: "Marketing", slug: "marketing", description: null, keywords: [] },
  ],
  roles: [
    {
      id: "r-be",
      name: "Lập trình viên Backend",
      slug: "backend-developer",
      aliases: ["Backend Developer"],
      summary: null,
      levels: ["junior", "senior", "khong-hop-le"],
      keywords: ["Node.js"],
      fieldId: "f-it",
    },
    {
      id: "r-fe",
      name: "Lập trình viên Frontend",
      slug: "frontend-developer",
      aliases: [],
      summary: null,
      levels: [],
      keywords: ["React"],
      fieldId: "f-it",
    },
  ],
  companies: [
    {
      id: "c-fpt",
      name: "FPT Software",
      slug: "fpt-software",
      aliases: ["FSoft"],
      fieldId: "f-it",
      website: null,
      size: null,
      overview: null,
      provinces: [{ id: "p-hn" }, { id: "p-hcm" }, { id: "p-tat" }],
    },
  ],
  criteria: [
    {
      id: "k1",
      scope: "FIELD",
      fieldId: "f-it",
      roleId: null,
      companyId: null,
      seniority: null,
      title: "IT",
      summary: null,
      keywords: ["Git"],
      items: [item("Tư duy logic", 3), item("Tiếng Anh đọc hiểu", 3, "nice", ["tiếng Anh"])],
    },
    {
      id: "k2",
      scope: "ROLE",
      fieldId: null,
      roleId: "r-be",
      companyId: null,
      seniority: null,
      title: "BE",
      summary: null,
      keywords: [],
      items: [item("Thiết kế REST API", 5), item("Tiếng Anh đọc hiểu", 4, "nice", ["IELTS"])],
    },
    {
      id: "k3",
      scope: "ROLE",
      fieldId: null,
      roleId: "r-be",
      companyId: null,
      seniority: "senior",
      title: "BE senior",
      summary: null,
      keywords: [],
      items: [item("Kiến trúc microservices", 5)],
    },
    {
      id: "k4",
      scope: "COMPANY",
      fieldId: null,
      roleId: null,
      companyId: "c-fpt",
      seniority: null,
      title: "FPT",
      summary: null,
      keywords: [],
      items: [item("Nhảy việc liên tục", 4, "redflag"), item("Tư duy logic", 2)],
    },
    // gắn với vị trí chưa xuất bản → phải bị loại
    {
      id: "k5",
      scope: "ROLE",
      fieldId: null,
      roleId: "r-draft",
      companyId: null,
      seniority: null,
      title: "draft",
      summary: null,
      keywords: [],
      items: [item("Bí mật", 5)],
    },
    // Riêng Hà Nội cho vị trí Backend
    {
      id: "k6",
      scope: "ROLE",
      fieldId: "f-it",
      roleId: "r-be",
      companyId: null,
      provinceId: "p-hn",
      seniority: null,
      title: "BE Hà Nội",
      summary: null,
      keywords: [],
      items: [item("Thiết kế REST API", 4), item("Tiếng Nhật N3", 3, "nice")],
    },
    // Riêng TP.HCM cho ngành IT
    {
      id: "k7",
      scope: "FIELD",
      fieldId: "f-it",
      roleId: null,
      companyId: null,
      provinceId: "p-hcm",
      seniority: null,
      title: "IT HCM",
      summary: null,
      keywords: [],
      items: [item("Tư duy logic", 5)],
    },
    // Tỉnh đã tắt → bị loại
    {
      id: "k8",
      scope: "FIELD",
      fieldId: "f-it",
      roleId: null,
      companyId: null,
      provinceId: "p-tat",
      seniority: null,
      title: "Tỉnh tắt",
      summary: null,
      keywords: [],
      items: [item("Không được thấy", 5)],
    },
    // Công ty FPT + vị trí Frontend → không áp dụng cho Backend
    {
      id: "k9",
      scope: "COMPANY",
      fieldId: "f-it",
      roleId: "r-fe",
      companyId: "c-fpt",
      provinceId: null,
      seniority: null,
      title: "FPT FE",
      summary: null,
      keywords: [],
      items: [item("React nâng cao", 5)],
    },
  ],
  guidelines: [
    {
      id: "g1",
      fieldId: null,
      roleId: "r-be",
      seniority: null,
      title: "Bố cục Backend",
      summary: null,
      pages: 1,
      sections: [{ key: "summary" }, { key: "experience", required: true }],
      tips: [],
      pitfalls: [],
      sampleLines: [],
      templateSlugs: [],
    },
    {
      id: "g2",
      fieldId: "f-it",
      roleId: null,
      seniority: "senior",
      title: "Bố cục IT senior",
      summary: null,
      pages: 2,
      sections: [{ key: "experience" }],
      tips: [],
      pitfalls: [],
      sampleLines: [],
      templateSlugs: [],
    },
  ],
};

vi.mock("@/lib/db", () => ({
  db: {
    province: { findMany: vi.fn(async () => fixture.provinces) },
    fieldCategory: { findMany: vi.fn(async () => fixture.fields) },
    jobRole: { findMany: vi.fn(async () => fixture.roles) },
    company: { findMany: vi.fn(async () => fixture.companies), findFirst: vi.fn(async () => null) },
    hiringCriteria: { findMany: vi.fn(async () => fixture.criteria) },
    cvGuideline: { findMany: vi.fn(async () => fixture.guidelines) },
  },
}));
vi.mock("@/server/cv/templates-repo", () => ({ listActiveTemplates: vi.fn(async () => []) }));

import {
  catalogLabels,
  criteriaApplies,
  criteriaSpecificity,
  findCompany,
  findProvince,
  findRole,
  getGuideline,
  getMergedCriteria,
  invalidateKnowledgeCache,
  listIndustries,
  listRoles,
  mergeCriteria,
  pickBySeniority,
  searchCompanies,
} from "./query";

beforeEach(() => invalidateKnowledgeCache());

describe("mergeCriteria (thuần)", () => {
  it("khử trùng theo tên không dấu - cấp cụ thể hơn thắng, gộp từ khoá", () => {
    const out = mergeCriteria([
      { scope: "FIELD", name: "IT", seniority: null, items: [item("Tiếng Anh đọc hiểu", 3, "nice", ["tiếng Anh"])] },
      { scope: "ROLE", name: "Backend", seniority: null, items: [item("tieng anh doc hieu", 4, "nice", ["IELTS"])] },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].importance).toBe(4);
    expect(out[0].source).toEqual({ scope: "ROLE", name: "Backend", seniority: null, location: null });
    expect(out[0].keywords).toEqual(["IELTS", "tiếng Anh"]);
  });

  it("bản theo cấp bậc thắng bản mọi cấp cùng phạm vi; công ty thắng vị trí", () => {
    const out = mergeCriteria([
      { scope: "COMPANY", name: "FPT", seniority: null, items: [item("Giao tiếp", 2)] },
      { scope: "ROLE", name: "BE", seniority: "senior", items: [item("Giao tiếp", 5), item("SQL", 4)] },
      { scope: "ROLE", name: "BE", seniority: null, items: [item("SQL", 3)] },
    ]);
    expect(out.find((c) => c.label === "Giao tiếp")?.source.scope).toBe("COMPANY");
    expect(out.find((c) => c.label === "SQL")?.importance).toBe(4);
  });

  it("độ cụ thể: công ty > vị trí > ngành, rồi đúng tỉnh > toàn quốc, rồi đúng cấp > mọi cấp", () => {
    const out = mergeCriteria([
      // vị trí + tỉnh thắng vị trí + cấp bậc (tỉnh xếp trên cấp bậc)
      { scope: "ROLE", name: "BE", seniority: "senior", items: [item("A", 2)] },
      { scope: "ROLE", name: "BE", seniority: null, location: "Hà Nội", items: [item("A", 3)] },
      // ngành + tỉnh thua vị trí toàn quốc
      { scope: "FIELD", name: "IT", seniority: "senior", location: "Hà Nội", items: [item("B", 5)] },
      { scope: "ROLE", name: "BE", seniority: null, items: [item("B", 1)] },
      // công ty toàn quốc thắng vị trí + tỉnh + cấp
      { scope: "ROLE", name: "BE", seniority: "senior", location: "Hà Nội", items: [item("C", 5)] },
      { scope: "COMPANY", name: "FPT", seniority: null, items: [item("C", 2)] },
    ]);
    expect(out.find((c) => c.label === "A")).toMatchObject({ importance: 3, source: { location: "Hà Nội" } });
    expect(out.find((c) => c.label === "B")?.source.scope).toBe("ROLE");
    expect(out.find((c) => c.label === "C")?.source.scope).toBe("COMPANY");
  });

  it("bộ công ty có gắn vị trí cụ thể hơn bộ chung của công ty (kể cả khi bộ chung có tỉnh + cấp bậc)", () => {
    const out = mergeCriteria([
      { scope: "COMPANY", name: "FPT · BE", seniority: null, hasRole: true, items: [item("D", 2)] },
      { scope: "COMPANY", name: "FPT", seniority: "senior", location: "Hà Nội", items: [item("D", 5)] },
    ]);
    expect(out.find((c) => c.label === "D")).toMatchObject({ importance: 2, source: { name: "FPT · BE" } });
    expect(criteriaSpecificity("COMPANY", false, null, true)).toBeGreaterThan(
      criteriaSpecificity("COMPANY", true, "senior", false),
    );
    expect(criteriaSpecificity("COMPANY", false, null, false)).toBeGreaterThan(
      criteriaSpecificity("ROLE", true, "senior", true),
    );
  });

  it("criteriaApplies: bộ gắn vị trí/công ty chỉ áp dụng đúng thực thể; chỉ hỏi công ty → mọi bộ riêng công ty", () => {
    const req = { fieldId: "f1", roleId: "r1", companyId: null, fieldKnown: true };
    expect(criteriaApplies({ fieldId: "f1", roleId: null, companyId: null }, req)).toBe(true);
    expect(criteriaApplies({ fieldId: "f2", roleId: null, companyId: null }, req)).toBe(false);
    expect(criteriaApplies({ fieldId: "f1", roleId: "r2", companyId: null }, req)).toBe(false);
    expect(criteriaApplies({ fieldId: "f1", roleId: null, companyId: "c1" }, req)).toBe(false);
    const byCompany = { fieldId: "f1", roleId: null, companyId: "c1", fieldKnown: false };
    expect(criteriaApplies({ fieldId: "f9", roleId: null, companyId: "c1" }, byCompany)).toBe(true);
    expect(criteriaApplies({ fieldId: "f1", roleId: "r1", companyId: "c1" }, byCompany)).toBe(false);
    // có vị trí (biết ngành): bộ công ty của ngành khác không áp dụng
    expect(criteriaApplies({ fieldId: "f9", roleId: null, companyId: "c1" }, { ...req, companyId: "c1" })).toBe(false);
  });

  it("sắp theo số sao giảm dần, rồi bắt buộc → điểm cộng → cần tránh", () => {
    const out = mergeCriteria([
      {
        scope: "ROLE",
        name: "BE",
        seniority: null,
        items: [item("C", 3, "redflag"), item("A", 3, "nice"), item("B", 5, "nice"), item("D", 3, "must")],
      },
    ]);
    expect(out.map((c) => c.label)).toEqual(["B", "D", "A", "C"]);
  });

  it("pickBySeniority", () => {
    const rows = [{ seniority: null }, { seniority: "senior" as const }, { seniority: "junior" as const }];
    expect(pickBySeniority(rows, "senior")).toHaveLength(2);
    expect(pickBySeniority(rows)).toEqual([{ seniority: null }]);
    expect(pickBySeniority([{ seniority: "junior" as const }])).toHaveLength(1);
  });
});

describe("đọc kho tri thức", () => {
  it("tìm vị trí / công ty theo slug, tên không dấu, alias, gần đúng", async () => {
    expect((await findRole("backend-developer")).item?.id).toBe("r-be");
    expect((await findRole("lap trinh vien backend")).item?.id).toBe("r-be");
    expect((await findRole("Backend Developer")).item?.id).toBe("r-be");
    expect((await findRole("backend")).item?.id).toBe("r-be");
    expect((await findCompany("fsoft")).item?.id).toBe("c-fpt");
    const miss = await findRole("lập trình viên mobile");
    expect(miss.item).toBeNull();
    expect(miss.suggestions.length).toBeGreaterThan(0);
  });

  it("listIndustries chỉ trả ngành có dữ liệu + đếm", async () => {
    const { items, hasKnowledge } = await listIndustries();
    expect(hasKnowledge).toBe(true);
    expect(items.map((f) => f.slug)).toEqual(["cong-nghe-thong-tin"]);
    expect(items[0]).toMatchObject({ roles: 2, companies: 1, criteria: 7, guidelines: 2 });
  });

  it("listRoles lọc theo ngành + từ khoá, bỏ cấp bậc không hợp lệ", async () => {
    const all = await listRoles({ fieldId: "f-it", limit: 10 });
    expect(all.total).toBe(2);
    expect(all.items[0].levels).toEqual(["junior", "senior"]);
    const q = await listRoles({ query: "react", limit: 10 });
    expect(q.items.map((r) => r.slug)).toEqual(["frontend-developer"]);
    expect((await listRoles({ fieldId: "f-mkt", limit: 10 })).total).toBe(0);
  });

  it("getMergedCriteria gộp ngành → vị trí → công ty, loại tiêu chí của vị trí chưa xuất bản", async () => {
    const res = await getMergedCriteria({ roleId: "r-be", companyId: "c-fpt", seniority: "senior" });
    const labels = res.items.map((c) => c.label);
    expect(labels).not.toContain("Bí mật");
    expect(labels).toEqual(
      expect.arrayContaining(["Thiết kế REST API", "Kiến trúc microservices", "Nhảy việc liên tục", "Tư duy logic"]),
    );
    expect(res.items.find((c) => c.label === "Tư duy logic")?.source.scope).toBe("COMPANY");
    expect(res.items[0].importance).toBe(5);
    // không có cấp bậc → chỉ bộ "mọi cấp"
    const generic = await getMergedCriteria({ roleId: "r-be" });
    expect(generic.items.map((c) => c.label)).not.toContain("Kiến trúc microservices");
    expect(generic.keywords).toContain("Git");
    // bộ FPT riêng cho Frontend không áp dụng cho Backend
    expect(res.items.map((c) => c.label)).not.toContain("React nâng cao");
  });

  it("getMergedCriteria theo khu vực: không có location → chỉ toàn quốc + gợi ý tỉnh khác; có → thêm bộ riêng tỉnh", async () => {
    const none = await getMergedCriteria({ roleId: "r-be" });
    expect(none.location).toBeNull();
    expect(none.items.map((c) => c.label)).not.toContain("Tiếng Nhật N3");
    expect(none.sets.every((s) => s.location === null)).toBe(true);
    expect(none.otherLocations.sort()).toEqual(["Hà Nội", "TP. Hồ Chí Minh"]);
    expect(none.items.find((c) => c.label === "Thiết kế REST API")?.importance).toBe(5);

    const hn = await getMergedCriteria({ roleId: "r-be", provinceId: "p-hn" });
    expect(hn.location).toMatchObject({ name: "Hà Nội" });
    expect(hn.items.map((c) => c.label)).toContain("Tiếng Nhật N3");
    // cùng tên: bộ vị trí + Hà Nội cụ thể hơn bộ vị trí toàn quốc
    expect(hn.items.find((c) => c.label === "Thiết kế REST API")).toMatchObject({
      importance: 4,
      source: { scope: "ROLE", location: "Hà Nội" },
    });
    expect(hn.sets.map((s) => s.location)).toContain("Hà Nội");
    expect(hn.otherLocations).toEqual(["TP. Hồ Chí Minh"]);

    const hcm = await getMergedCriteria({ roleId: "r-be", provinceId: "p-hcm" });
    // ngành + TP.HCM thua? Không: khác phạm vi - "Tư duy logic" chỉ có ở ngành (toàn quốc + HCM) → bản HCM thắng
    expect(hcm.items.find((c) => c.label === "Tư duy logic")).toMatchObject({
      importance: 5,
      source: { scope: "FIELD", location: "TP. Hồ Chí Minh" },
    });
    expect(hcm.items.map((c) => c.label)).not.toContain("Không được thấy");
  });

  it("findProvince: không dấu, viết tắt, tên tỉnh cũ, từ xa, toàn quốc", async () => {
    const name = async (t: string) => {
      const m = await findProvince(t);
      return m.kind === "province" ? m.province.name : m.kind;
    };
    expect(await name("hcm")).toBe("TP. Hồ Chí Minh");
    expect(await name("TP.HCM")).toBe("TP. Hồ Chí Minh");
    expect(await name("tphcm")).toBe("TP. Hồ Chí Minh");
    expect(await name("Sài Gòn")).toBe("TP. Hồ Chí Minh");
    expect(await name("sai gon")).toBe("TP. Hồ Chí Minh");
    expect(await name("Bình Dương")).toBe("TP. Hồ Chí Minh");
    expect(await name("Thành phố Hồ Chí Minh")).toBe("TP. Hồ Chí Minh");
    expect(await name("ha noi")).toBe("Hà Nội");
    expect(await name("HN")).toBe("Hà Nội");
    expect(await name("Hà Nội, Việt Nam")).toBe("Hà Nội");
    expect(await name("da-nang")).toBe("Đà Nẵng");
    expect(await name("Quận 1, TP. Hồ Chí Minh")).toBe("TP. Hồ Chí Minh");
    expect(await name("remote")).toBe("Làm việc từ xa");
    expect(await name("Từ xa")).toBe("Làm việc từ xa");
    expect(await name("Trà Vinh")).toBe("Vĩnh Long");
    expect(await name("toàn quốc")).toBe("nationwide");
    expect(await name("Cả nước")).toBe("nationwide");
    expect(await name("Sao Hỏa")).toBe("unknown");
  });

  it("searchCompanies lọc theo nơi làm việc; tỉnh đã tắt không hiển thị", async () => {
    const hn = await searchCompanies({ provinceId: "p-hn", limit: 10 });
    expect(hn.items.map((c) => c.slug)).toEqual(["fpt-software"]);
    expect(hn.items[0].provinces).toEqual(["Hà Nội", "TP. Hồ Chí Minh"]);
    expect((await searchCompanies({ provinceId: "p-dn", limit: 10 })).total).toBe(0);
  });

  it("catalogLabels chỉ giữ thực thể có trong danh mục + cấp bậc hợp lệ", async () => {
    const out = await catalogLabels({
      roleIds: ["r-be", "r-draft", "không có"],
      fieldIds: ["f-it", null],
      companyIds: ["c-fpt"],
      provinceIds: ["p-hn", "p-tat"],
      seniorities: ["senior", "sieu-cap"],
    });
    expect(out).toEqual([
      { kind: "ROLE", refId: "r-be", label: "Lập trình viên Backend" },
      { kind: "COMPANY", refId: "c-fpt", label: "FPT Software" },
      { kind: "FIELD", refId: "f-it", label: "Công nghệ thông tin" },
      { kind: "PROVINCE", refId: "p-hn", label: "Hà Nội" },
      { kind: "SENIORITY", refId: "senior", label: expect.any(String) },
    ]);
  });

  it("getGuideline theo thứ tự ưu tiên, không có thì trả bố cục mặc định", async () => {
    expect((await getGuideline({ roleId: "r-be", seniority: "senior" })).matchedBy).toBe("role");
    const fe = await getGuideline({ roleId: "r-fe", seniority: "senior" });
    expect(fe.matchedBy).toBe("field_seniority");
    expect(fe.guideline.title).toBe("Bố cục IT senior");
    const fresher = await getGuideline({ fieldId: "f-mkt", seniority: "fresher" });
    expect(fresher.isDefault).toBe(true);
    expect(fresher.guideline.sections[1].key).toBe("education");
  });
});
