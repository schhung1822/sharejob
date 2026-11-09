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
    fieldCategory: { findMany: vi.fn(async () => fixture.fields) },
    jobRole: { findMany: vi.fn(async () => fixture.roles) },
    company: { findMany: vi.fn(async () => fixture.companies), findFirst: vi.fn(async () => null) },
    hiringCriteria: { findMany: vi.fn(async () => fixture.criteria) },
    cvGuideline: { findMany: vi.fn(async () => fixture.guidelines) },
  },
}));
vi.mock("@/server/cv/templates-repo", () => ({ listActiveTemplates: vi.fn(async () => []) }));

import {
  findCompany,
  findRole,
  getGuideline,
  getMergedCriteria,
  invalidateKnowledgeCache,
  listIndustries,
  listRoles,
  mergeCriteria,
  pickBySeniority,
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
    expect(out[0].source).toEqual({ scope: "ROLE", name: "Backend", seniority: null });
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
    expect(items[0]).toMatchObject({ roles: 2, companies: 1, criteria: 4, guidelines: 2 });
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
