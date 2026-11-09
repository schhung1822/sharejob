import { describe, expect, it } from "vitest";
import { knowledgeExtractSchema } from "@/server/ai/schemas";
import {
  cleanSourceUrl,
  diffEntity,
  hasPersonalData,
  isPersonalProfileUrl,
  looksLikeCandidateCv,
  urlHostname,
  hintText,
  matchField,
  matchNamed,
  matchProvince,
  matchProvinces,
  mergeForUpdate,
  parseDraftPayload,
  planDrafts,
  previewEntity,
  provinceKey,
  sortForApproval,
  taxonomyText,
  vnKey,
  type PlanContext,
} from "./ingest-match";

const tax = {
  fields: [
    { id: "f-it", slug: "cong-nghe-thong-tin", name: "Công nghệ thông tin" },
    { id: "f-mkt", slug: "marketing", name: "Marketing" },
  ],
  roles: [
    {
      id: "r-be",
      slug: "backend-developer",
      name: "Lập trình viên Backend",
      aliases: ["Backend Developer"],
      fieldId: "f-it",
    },
    { id: "r-kt", slug: "ke-toan", name: "Kế toán tổng hợp", aliases: ["General Accountant"], fieldId: "f-fin" },
  ],
  companies: [{ id: "c-fpt", slug: "fpt-software", name: "FPT Software", aliases: ["FSoft"] }],
};
const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({ ...tax, hint: {}, ...over });
const parse = (v: unknown) => knowledgeExtractSchema.parse(v);

const item = (label: string, importance = 3, kind = "must") => ({
  label,
  importance,
  kind,
  keywords: [],
  description: "",
  evidence: "",
});

describe("knowledgeExtractSchema", () => {
  it("nhận output đầy đủ", () => {
    const out = parse({
      roles: [
        {
          name: "Chuyên viên SEO",
          field: "marketing",
          aliases: ["SEO Specialist"],
          summary: "Tối ưu tìm kiếm.",
          levels: ["junior"],
          keywords: ["SEO"],
        },
      ],
      companies: [],
      criteria: [
        { scope: "role", role: "Chuyên viên SEO", title: "Tiêu chí SEO", items: [item("Kinh nghiệm SEO onpage", 5)] },
      ],
      guidelines: [],
      notes: "",
    });
    expect(out.roles[0].name).toBe("Chuyên viên SEO");
    expect(out.criteria[0].items[0].importance).toBe(5);
    expect(out.criteria[0].scope).toBe("role");
  });

  it("thiếu mảng → rỗng; thiếu trường → mặc định", () => {
    const out = parse({ roles: [{ name: "Kế toán" }] });
    expect(out.companies).toEqual([]);
    expect(out.criteria).toEqual([]);
    expect(out.notes).toBe("");
    expect(out.roles[0]).toMatchObject({ field: "", aliases: [], keywords: [] });
  });

  it("sai kiểu nhẹ: chuẩn hoá thay vì lỗi", () => {
    const out = parse({
      criteria: [
        {
          scope: "ROLE",
          seniority: "Senior",
          items: [
            { label: "Excel", importance: "7", kind: "Nice", keywords: "excel, pivot" },
            { label: "x" }, // quá ngắn → bị bỏ
            "rác",
          ],
        },
        { scope: "role", items: [] }, // không có tiêu chí → bị bỏ
      ],
      guidelines: [{ title: "Bố cục", sections: [{ key: "Experience" }, { key: "photo" }] }],
      roles: "không phải mảng",
    });
    expect(out.roles).toEqual([]);
    expect(out.criteria).toHaveLength(1);
    expect(out.criteria[0].seniority).toBe("senior");
    expect(out.criteria[0].items).toEqual([
      { label: "Excel", description: "", importance: 5, kind: "nice", keywords: ["excel", "pivot"], evidence: "" },
    ]);
    expect(out.guidelines[0].sections.map((s) => s.key)).toEqual(["experience"]);
  });

  it("cắt chuỗi quá dài, giới hạn số phần tử", () => {
    const out = parse({ roles: Array.from({ length: 20 }, (_, i) => ({ name: `Vị trí ${i} ${"a".repeat(300)}` })) });
    expect(out.roles).toHaveLength(10);
    expect(out.roles[0].name.length).toBeLessThanOrEqual(160);
  });

  it("không phải object → lỗi (router thử lại)", () => {
    expect(knowledgeExtractSchema.safeParse("xin chào").success).toBe(false);
    expect(knowledgeExtractSchema.safeParse(null).success).toBe(false);
  });
});

describe("so khớp tên không dấu / alias", () => {
  it("vnKey bỏ dấu, gộp ký tự đặc biệt", () => {
    expect(vnKey("Kế Toán  Tổng-hợp")).toBe("ke toan tong hop");
    expect(vnKey("Đà Nẵng")).toBe("da nang");
  });
  it("matchField theo slug hoặc tên", () => {
    expect(matchField("marketing", tax.fields)).toBe("f-mkt");
    expect(matchField("Cong nghe thong tin", tax.fields)).toBe("f-it");
    expect(matchField("tai-chinh", tax.fields)).toBeNull();
    expect(matchField("", tax.fields)).toBeNull();
  });
  it("matchNamed khớp tên, slug, alias", () => {
    expect(matchNamed({ name: "lap trinh vien backend" }, tax.roles)?.id).toBe("r-be");
    expect(matchNamed({ name: "Backend Developer" }, tax.roles)?.id).toBe("r-be");
    expect(matchNamed({ name: "backend-developer" }, tax.roles)?.id).toBe("r-be");
    expect(matchNamed({ name: "Kỹ sư dữ liệu", aliases: ["General Accountant"] }, tax.roles)?.id).toBe("r-kt");
    expect(matchNamed({ name: "fsoft" }, tax.companies)?.id).toBe("c-fpt");
    expect(matchNamed({ name: "Viettel" }, tax.companies)).toBeNull();
  });
});

describe("planDrafts", () => {
  it("vị trí có sẵn → khớp id; vị trí mới → khoá tạm; tiêu chí trỏ tới vị trí mới trong lô", () => {
    const out = parse({
      roles: [
        { name: "Backend Developer", field: "cong-nghe-thong-tin", keywords: ["Go"] },
        { name: "Chuyên viên SEO", field: "Marketing" },
      ],
      criteria: [
        { scope: "role", role: "chuyen-vien-seo", title: "Tiêu chí SEO", items: [item("Viết nội dung chuẩn SEO", 4)] },
        { scope: "role", role: "backend-developer", items: [item("Thiết kế API", 5)] },
      ],
    });
    const plan = planDrafts(out, ctx());
    const [be, seo, c1, c2] = plan;
    expect(be).toMatchObject({ entityType: "role", matchId: "r-be" });
    expect(seo).toMatchObject({ entityType: "role", matchId: undefined });
    expect(seo.payload.key).toBe("role:chuyen-vien-seo");
    expect(seo.payload.entity.fieldId).toBe("f-mkt");
    expect(c1.payload.refs).toEqual({ role: "role:chuyen-vien-seo" });
    expect(c1.payload.refNames).toEqual({ role: "Chuyên viên SEO" });
    expect(c1.payload.entity.roleId).toBe("");
    expect(c2.payload.entity.roleId).toBe("r-be");
    expect(c2.payload.refs).toBeUndefined();
    expect(c2.title).toBe("Tiêu chí tuyển Backend Developer");
  });

  it("không đoán được ngành → để trống + cảnh báo (không tạo ngành mới)", () => {
    const plan = planDrafts(parse({ roles: [{ name: "Thợ hàn", field: "co-khi" }] }), ctx());
    expect(plan[0].payload.entity.fieldId).toBe("");
    expect(plan[0].payload.warnings?.[0]).toMatch(/ngành/);
  });

  it("dùng gợi ý của biên tập viên khi AI không nêu đối tượng", () => {
    const out = parse({
      criteria: [{ scope: "role", items: [item("Thành thạo Excel")] }],
      roles: [{ name: "Kế toán kho" }],
    });
    const plan = planDrafts(out, ctx({ hint: { roleId: "r-kt", fieldId: "f-it" } }));
    expect(plan[0].payload.entity.fieldId).toBe("f-it");
    expect(plan[1].payload.entity.roleId).toBe("r-kt");
  });

  it("công ty lấy link nguồn làm nguồn tham khảo; website sai bị bỏ", () => {
    const out = parse({
      companies: [
        { name: "FSoft", website: "fpt.com" },
        { name: "Công ty ABC", website: "https://abc.vn" },
      ],
    });
    const plan = planDrafts(out, ctx({ source: { title: "Trang tuyển dụng ABC", url: "https://abc.vn/tuyen-dung" } }));
    expect(plan[0].matchId).toBe("c-fpt");
    expect(plan[0].payload.entity.website).toBe("");
    expect(plan[1].payload.entity.website).toBe("https://abc.vn");
    expect(plan[1].payload.entity.sources).toEqual([{ label: "abc.vn", url: "https://abc.vn/tuyen-dung" }]);
    const noUrl = planDrafts(out, ctx());
    expect(noUrl[1].payload.warnings?.join(" ")).toMatch(/link/);
  });

  it("tiêu chí công ty trỏ tới công ty mới trong lô", () => {
    const out = parse({
      companies: [{ name: "Công ty ABC" }],
      criteria: [{ scope: "company", company: "Công ty ABC", items: [item("Tiếng Nhật N2", 5)] }],
    });
    const plan = planDrafts(out, ctx());
    expect(plan[1].payload.refs).toEqual({ company: "company:cong-ty-abc" });
    expect(plan[1].payload.entity.companyId).toBe("");
    expect(plan[1].payload.entity).not.toHaveProperty("scope");
  });

  it("bỏ tiêu chí phân biệt đối xử và câu mẫu có số liệu", () => {
    const out = parse({
      criteria: [
        { scope: "role", role: "backend-developer", items: [item("Nam, dưới 30 tuổi"), item("Thành thạo SQL")] },
      ],
      guidelines: [
        {
          role: "backend-developer",
          sections: [{ key: "experience" }],
          sampleLines: ["Phụ trách {{nhiem_vu}}, đạt {{ket_qua}}", "Tăng doanh thu 30% năm 2024", "Làm việc chăm chỉ"],
        },
      ],
    });
    const plan = planDrafts(out, ctx());
    const items = plan[0].payload.entity.items as Array<{ label: string }>;
    expect(items.map((i) => i.label)).toEqual(["Thành thạo SQL"]);
    expect(plan[0].payload.warnings?.join(" ")).toMatch(/phân biệt/);
    expect(plan[1].payload.entity.sampleLines).toEqual(["Phụ trách {{nhiem_vu}}, đạt {{ket_qua}}"]);
    expect(plan[1].payload.entity.fieldId).toBe("f-it");
    expect(plan[1].payload.entity.roleId).toBe("r-be");
  });

  it("gộp vị trí trùng tên trong cùng output", () => {
    const plan = planDrafts(parse({ roles: [{ name: "Chuyên viên SEO" }, { name: "chuyen vien seo" }] }), ctx());
    expect(plan).toHaveLength(1);
  });
});

describe("sortForApproval", () => {
  it("vị trí, công ty trước tiêu chí, bố cục; giữ thứ tự trong cùng loại", () => {
    const drafts = [
      { id: "1", entityType: "guideline" },
      { id: "2", entityType: "criteria" },
      { id: "3", entityType: "company" },
      { id: "4", entityType: "role" },
      { id: "5", entityType: "criteria" },
      { id: "6", entityType: "role" },
    ];
    expect(sortForApproval(drafts).map((d) => d.id)).toEqual(["4", "6", "3", "2", "5", "1"]);
  });
});

describe("mergeForUpdate", () => {
  it("vị trí: giữ tên cũ, tên AI thành alias, hợp nhất từ khoá", () => {
    const m = mergeForUpdate(
      "role",
      {
        fieldId: "f-it",
        name: "Lập trình viên Backend",
        slug: "backend-developer",
        aliases: ["Backend Developer"],
        summary: "Cũ",
        levels: ["junior"],
        keywords: ["Node.js"],
      },
      {
        fieldId: "f-mkt",
        name: "Backend Engineer",
        aliases: ["backend developer"],
        summary: "",
        levels: ["senior"],
        keywords: ["Go", "node.js"],
      },
    );
    expect(m).toMatchObject({
      name: "Lập trình viên Backend",
      slug: "backend-developer",
      fieldId: "f-it",
      summary: "Cũ",
    });
    expect(m.aliases).toEqual(["Backend Developer", "Backend Engineer"]);
    expect(m.levels).toEqual(["junior", "senior"]);
    expect(m.keywords).toEqual(["Node.js", "Go"]);
  });
  it("tiêu chí: cùng tên lấy bản AI, tiêu chí mới thêm cuối", () => {
    const m = mergeForUpdate(
      "criteria",
      { scope: "ROLE", roleId: "r-be", title: "Cũ", items: [item("Thiết kế API", 3), item("Docker", 2)], keywords: [] },
      {
        scope: "ROLE",
        roleId: "",
        title: "Mới",
        items: [item("thiet ke api", 5), item("Kubernetes", 4)],
        keywords: ["k8s"],
      },
    );
    expect(m.title).toBe("Cũ");
    expect(m.roleId).toBe("r-be");
    const items = m.items as Array<{ label: string; importance: number }>;
    expect(items.map((i) => [i.label, i.importance])).toEqual([
      ["Thiết kế API", 5],
      ["Docker", 2],
      ["Kubernetes", 4],
    ]);
  });
  it("công ty: văn bản AI rỗng thì giữ bản cũ, hợp nhất nguồn", () => {
    const m = mergeForUpdate(
      "company",
      { name: "ABC", overview: "Cũ", culture: "Văn hoá cũ", sources: [{ label: "Web", url: "https://abc.vn" }] },
      { name: "ABC", overview: "Mới", culture: null, sources: [{ label: "Tuyển dụng", url: "https://abc.vn/jobs" }] },
    );
    expect(m).toMatchObject({ overview: "Mới", culture: "Văn hoá cũ" });
    expect(m.sources).toHaveLength(2);
  });
});

describe("diffEntity", () => {
  const names = {
    field: (id: string) => `F(${id})`,
    role: (id: string) => `R(${id})`,
    company: (id: string) => `C(${id})`,
  };
  it("chỉ trả trường thay đổi; danh sách có phần thêm/bớt", () => {
    const rows = diffEntity(
      "role",
      { name: "A", fieldId: "f1", aliases: ["x"], levels: [], summary: "", keywords: ["k1", "k2"] },
      { name: "A", fieldId: "f2", aliases: ["x"], levels: [], summary: "", keywords: ["k2", "k3"] },
      names,
    );
    expect(rows.map((r) => r.key)).toEqual(["fieldId", "keywords"]);
    expect(rows[0]).toMatchObject({ before: "F(f1)", after: "F(f2)" });
    expect(rows[1]).toMatchObject({ added: ["k3"], removed: ["k1"] });
  });
  it("tiêu chí: đổi số sao hiện như bớt + thêm", () => {
    const rows = diffEntity(
      "criteria",
      { scope: "ROLE", roleId: "r", items: [item("SQL", 3)] },
      { scope: "ROLE", roleId: "r", items: [item("SQL", 5)] },
      names,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].added?.[0]).toMatch(/5 sao/);
  });
});

describe("prompt input", () => {
  it("taxonomy chỉ có slug + tên", () => {
    const t = taxonomyText(tax);
    expect(t).toContain("backend-developer|Lập trình viên Backend|cong-nghe-thong-tin");
    expect(t).toContain("fpt-software|FPT Software");
    expect(t).not.toContain("r-be");
  });
  it("gợi ý biên tập viên", () => {
    expect(hintText({ fieldId: "f-it", types: ["criteria"], note: "Tập trung kỹ năng" }, tax)).toBe(
      "field=cong-nghe-thong-tin · extract only: criteria · note: Tập trung kỹ năng",
    );
    expect(hintText({}, tax)).toBe("none");
  });
  it("parseDraftPayload chịu dữ liệu lỗi", () => {
    expect(parseDraftPayload(null)).toEqual({
      entity: {},
      key: undefined,
      refs: undefined,
      refNames: undefined,
      warnings: [],
    });
    expect(parseDraftPayload({ entity: { a: 1 }, refs: { role: "role:x" } }).refs).toEqual({ role: "role:x" });
  });
});

describe("looksLikeCandidateCv", () => {
  it("chặn CV: ≥ 2 dấu hiệu", () => {
    expect(looksLikeCandidateCv("CURRICULUM VITAE\nHọ và tên: Nguyễn Văn A\nKỹ năng: Excel")).toBe(true);
    expect(looksLikeCandidateCv("Thông tin cá nhân\nNgày sinh: 01/01/2000")).toBe(true);
    expect(looksLikeCandidateCv("Career objective: ... Date of birth: 1999")).toBe(true);
  });
  it("chặn CV: học vấn + kinh nghiệm làm việc + liên hệ đã che / địa chỉ", () => {
    expect(looksLikeCandidateCv("HỌC VẤN\nĐại học X\nKINH NGHIỆM LÀM VIỆC\nCông ty Y\nEmail: [email]")).toBe(true);
    expect(looksLikeCandidateCv("Education ... Work experience ... Địa chỉ: Hà Nội")).toBe(true);
  });
  it("không chặn tin tuyển dụng / bài viết thông thường", () => {
    expect(
      looksLikeCandidateCv(
        "Tuyển Chuyên viên SEO. Mô tả công việc: tối ưu website. Yêu cầu: 2 năm kinh nghiệm, học vấn đại học. Quyền lợi: lương thưởng.",
      ),
    ).toBe(false);
    expect(
      looksLikeCandidateCv("Cách viết mục Học vấn và Kinh nghiệm làm việc trong CV cho sinh viên mới ra trường."),
    ).toBe(false);
  });
});

describe("looksLikeCandidateCv - CV dạng tiêu đề mục (không có cụm 'làm việc' / 'work experience')", () => {
  it("chặn CV tiếng Anh: SUMMARY / EXPERIENCE / EDUCATION / SKILLS + liên hệ đã che", () => {
    const cv =
      "Nguyen Van A\n[email] | [số điện thoại] | [liên kết cá nhân]\nSUMMARY\nBackend engineer.\nEXPERIENCE\nAcme Corp - Engineer (2020-2023)\nEDUCATION\nHUST\nSKILLS\nNode.js, SQL";
    expect(looksLikeCandidateCv(cv)).toBe(true);
  });
  it("chặn CV tiếng Việt: KINH NGHIỆM / HỌC VẤN thành dòng riêng + SĐT", () => {
    const cv = "Trần Thị B\nSĐT: 0912345678\n\nKINH NGHIỆM\nNhân viên kế toán - Công ty X\n\nHỌC VẤN:\nĐại học Kinh tế";
    expect(looksLikeCandidateCv(cv)).toBe(true);
  });
  it("không chặn tin tuyển dụng có tiêu đề mục + email liên hệ", () => {
    const jd =
      "Tuyển Backend Developer\nMô tả công việc\n- Xây dựng API\nYêu cầu công việc\nKinh nghiệm\n- 2 năm Node.js\nHọc vấn\n- Đại học\nKỹ năng\n- SQL\nQuyền lợi\n- Lương tháng 13\nLiên hệ: [email]";
    expect(looksLikeCandidateCv(jd)).toBe(false);
  });
  it("không chặn bài hướng dẫn bố cục CV (tiêu đề mục, không có liên hệ)", () => {
    const guide =
      "Bố cục CV chuẩn cho Backend\nMục tiêu nghề nghiệp\nViết 2-3 câu.\nKinh nghiệm\nMới nhất lên đầu.\nHọc vấn\nTrường, chuyên ngành.\nKỹ năng\nNhóm theo loại.\nDự án\nNêu vai trò.\nChứng chỉ\nCòn hiệu lực.";
    expect(looksLikeCandidateCv(guide)).toBe(false);
  });
});

describe("isPersonalProfileUrl / cleanSourceUrl", () => {
  it("chặn trang cá nhân, tài liệu cá nhân, link có email/SĐT", () => {
    for (const u of [
      "https://www.linkedin.com/in/nguyen-van-a",
      "https://facebook.com/nguyenvana",
      "https://zalo.me/0912345678",
      "https://t.me/abc",
      "https://www.instagram.com/abc",
      "https://www.tiktok.com/@abc",
      "https://github.com/someone",
      "https://x.com/abc",
      "https://medium.com/@abc/post-1",
      "https://www.youtube.com/@abc",
      "https://drive.google.com/file/d/123",
      "https://docs.google.com/document/d/123",
      "https://www.topcv.vn/xem-cv/abc123",
      "https://example.com/apply?email=a@b.com",
      "https://example.com/lien-he/0912345678",
      "khong-phai-url",
    ])
      expect(isPersonalProfileUrl(u), u).toBe(true);
  });
  it("cho phép trang tuyển dụng / bài viết công khai", () => {
    for (const u of [
      "https://www.linkedin.com/company/fpt-software/jobs",
      "https://facebook.com/abc.corp/jobs",
      "https://github.com/org/repo",
      "https://www.topcv.vn/viec-lam/chuyen-vien-seo/123456789012.html",
      "https://careers.example.com/jobs/123",
      "https://vnexpress.net/bai-viet-123.html",
    ])
      expect(isPersonalProfileUrl(u), u).toBe(false);
  });
  it("bỏ query + fragment; lấy tên miền", () => {
    expect(cleanSourceUrl("https://abc.vn/tuyen-dung?utm_source=x&ref=y#top")).toBe("https://abc.vn/tuyen-dung");
    expect(cleanSourceUrl("rác")).toBe("");
    expect(urlHostname("https://www.abc.vn/x")).toBe("abc.vn");
  });
  it("bản nháp công ty: nguồn = link đã làm sạch, nhãn = tên miền; link cá nhân bị bỏ", () => {
    const out = parse({ companies: [{ name: "Công ty ABC" }] });
    const plan = planDrafts(out, ctx({ source: { title: "Họ tên ai đó", url: "https://www.abc.vn/jobs?utm=1" } }));
    expect(plan[0].payload.entity.sources).toEqual([{ label: "abc.vn", url: "https://www.abc.vn/jobs" }]);
    const personal = planDrafts(out, ctx({ source: { title: "x", url: "https://linkedin.com/in/abc" } }));
    expect(personal[0].payload.entity.sources).toEqual([]);
  });
});

describe("hasPersonalData", () => {
  it("phát hiện liên hệ, kính ngữ + họ tên", () => {
    expect(hasPersonalData({ notes: "Gửi CV về hr@abc.vn" })).toBe(true);
    expect(hasPersonalData({ items: [{ description: "Phỏng vấn với anh Nguyễn Văn Nam" }] })).toBe(true);
    expect(hasPersonalData({ overview: "Liên hệ Ms. Lan Anh" })).toBe(true);
    expect(hasPersonalData({ summary: "Ưu tiên ứng viên có kinh nghiệm SEO", keywords: ["SEO"] })).toBe(false);
  });
});

/* ---------------- Địa lý: tỉnh/thành ---------------- */

const provinces = [
  { id: "p-hn", slug: "ha-noi", name: "Hà Nội", aliases: ["HN", "Hanoi", "Thủ đô"] },
  {
    id: "p-hcm",
    slug: "ho-chi-minh",
    name: "TP. Hồ Chí Minh",
    aliases: ["HCM", "TPHCM", "TP HCM", "Hồ Chí Minh", "Sài Gòn", "Bình Dương", "Bà Rịa - Vũng Tàu"],
  },
  { id: "p-dn", slug: "da-nang", name: "Đà Nẵng", aliases: ["ĐN", "Quảng Nam"] },
  { id: "p-na", slug: "nghe-an", name: "Nghệ An", aliases: ["Vinh"] },
  { id: "p-vl", slug: "vinh-long", name: "Vĩnh Long", aliases: ["Bến Tre", "Trà Vinh"] },
  { id: "p-remote", slug: "lam-viec-tu-xa", name: "Làm việc từ xa", aliases: ["Remote", "WFH"], isRemote: true },
];
const geoCtx = (over: Partial<PlanContext> = {}): PlanContext => ({ ...tax, provinces, hint: {}, ...over });

describe("matchProvince - tên tỉnh, tên cũ đã sáp nhập, viết tắt", () => {
  const id = (s: string) => {
    const m = matchProvince(s, provinces);
    return m.kind === "province" ? m.id : m.kind;
  };
  it("tên chính, slug, không dấu, có/không tiền tố TP./Thành phố/Tỉnh", () => {
    expect(id("Hà Nội")).toBe("p-hn");
    expect(id("ha noi")).toBe("p-hn");
    expect(id("ho-chi-minh")).toBe("p-hcm");
    expect(id("TP. Hồ Chí Minh")).toBe("p-hcm");
    expect(id("Thành phố Hồ Chí Minh")).toBe("p-hcm");
    expect(id("TP.HCM")).toBe("p-hcm");
    expect(id("tphcm")).toBe("p-hcm");
    expect(id("Tỉnh Nghệ An")).toBe("p-na");
  });
  it("tên tỉnh cũ đã sáp nhập → tỉnh mới", () => {
    expect(id("Bình Dương")).toBe("p-hcm");
    expect(id("tinh binh duong")).toBe("p-hcm");
    expect(id("Bà Rịa - Vũng Tàu")).toBe("p-hcm");
    expect(id("Quảng Nam")).toBe("p-dn");
    expect(id("Bến Tre")).toBe("p-vl");
    expect(id("Sài Gòn")).toBe("p-hcm");
  });
  it("viết tắt và làm việc từ xa", () => {
    expect(id("HN")).toBe("p-hn");
    expect(id("ĐN")).toBe("p-dn");
    expect(id("Remote")).toBe("p-remote");
    expect(id("wfh")).toBe("p-remote");
  });
  it("rỗng / Toàn quốc / cả nước → Toàn quốc", () => {
    expect(id("")).toBe("nationwide");
    expect(id("  ")).toBe("nationwide");
    expect(id("Toàn quốc")).toBe("nationwide");
    expect(id("cả nước")).toBe("nationwide");
    expect(id("Nationwide")).toBe("nationwide");
  });
  it("địa chỉ dài có đúng 1 tỉnh → tỉnh đó; nhiều tỉnh hoặc không rõ → unknown", () => {
    expect(id("Quận 1, TP. HCM")).toBe("p-hcm");
    expect(id("Văn phòng tại Đà Nẵng")).toBe("p-dn");
    expect(id("Hà Nội và TP.HCM")).toBe("unknown");
    expect(id("Singapore")).toBe("unknown");
    // "Vinh" (Nghệ An) không bị nhầm với "Vĩnh Long" khi khớp đúng tên
    expect(id("Vĩnh Long")).toBe("p-vl");
    expect(id("TP Vinh")).toBe("p-na");
  });
  it("matchProvinces: bỏ trùng, bỏ Toàn quốc, gom tên lạ", () => {
    expect(matchProvinces(["Hà Nội", "hanoi", "Toàn quốc", "Bình Dương", "Tokyo"], provinces)).toEqual({
      ids: ["p-hn", "p-hcm"],
      unknown: ["Tokyo"],
    });
  });
  it("provinceKey bỏ tiền tố hành chính", () => {
    expect(provinceKey("Thành phố Đà Nẵng")).toBe("da nang");
    expect(provinceKey("TP. Hồ Chí Minh")).toBe("ho chi minh");
    expect(provinceKey("Tỉnh Nghệ An")).toBe("nghe an");
  });
});

describe("planDrafts - nơi làm việc", () => {
  it("tiêu chí: tên tỉnh cũ → id tỉnh mới; rỗng → Toàn quốc; không rõ → Toàn quốc + cảnh báo", () => {
    const out = parse({
      criteria: [
        { scope: "role", role: "backend-developer", location: "Bình Dương", items: [item("Thiết kế API", 5)] },
        { scope: "role", role: "backend-developer", location: "", items: [item("SQL", 4)] },
        { scope: "role", role: "backend-developer", location: "Sao Hỏa", items: [item("Docker", 3)] },
      ],
    });
    const [a, b, c] = planDrafts(out, geoCtx());
    expect(a.payload.entity).toMatchObject({ fieldId: "f-it", roleId: "r-be", provinceId: "p-hcm" });
    expect(a.payload.warnings).toEqual([]);
    expect(b.payload.entity.provinceId).toBe("");
    expect(c.payload.entity.provinceId).toBe("");
    expect(c.payload.warnings?.join(" ")).toMatch(/Không nhận ra nơi làm việc "Sao Hỏa".*Toàn quốc/);
  });

  it("tiêu chí không nêu nơi → dùng nơi làm việc trong gợi ý của nguồn", () => {
    const out = parse({ criteria: [{ scope: "field", field: "marketing", items: [item("SEO", 4)] }] });
    const [a] = planDrafts(out, geoCtx({ hint: { provinceId: "p-dn" } }));
    expect(a.payload.entity).toMatchObject({ fieldId: "f-mkt", roleId: "", companyId: "", provinceId: "p-dn" });
  });

  it("tiêu chí luôn có ngành: theo vị trí; mức công ty lấy ngành của công ty + giữ vị trí AI nêu", () => {
    const ctxCompany = geoCtx({
      companies: [{ id: "c-fpt", slug: "fpt-software", name: "FPT Software", aliases: ["FSoft"], fieldId: "f-it" }],
    });
    const out = parse({
      criteria: [
        { scope: "company", company: "FSoft", role: "Backend Developer", location: "HN", items: [item("Go", 5)] },
        { scope: "company", company: "fpt-software", field: "marketing", items: [item("Content", 3)] },
      ],
    });
    const [a, b] = planDrafts(out, ctxCompany);
    expect(a.payload.entity).toMatchObject({
      fieldId: "f-it",
      roleId: "r-be",
      companyId: "c-fpt",
      provinceId: "p-hn",
    });
    expect(a.title).toBe("Tiêu chí tuyển Lập trình viên Backend - FPT Software");
    // Ngành AI nêu khác ngành chính của công ty → giữ ngành AI nêu, chỉ cảnh báo
    expect(b.payload.entity).toMatchObject({ fieldId: "f-mkt", companyId: "c-fpt" });
    expect(b.payload.warnings?.join(" ")).toMatch(/ngành chính khác/);
    expect(b.payload.warnings?.join(" ")).not.toMatch(/trước khi duyệt/);
  });

  it("mức ngành: không gắn vị trí dù AI nêu tên vị trí (chỉ dùng để đoán ngành)", () => {
    const out = parse({ criteria: [{ scope: "field", role: "backend-developer", items: [item("Git", 3)] }] });
    const [a] = planDrafts(out, geoCtx());
    expect(a.payload.entity).toMatchObject({ fieldId: "f-it", roleId: "" });
  });

  it("công ty: nhiều nơi làm việc → id tỉnh, bỏ trùng, cảnh báo tên lạ", () => {
    const out = parse({
      companies: [{ name: "Công ty ABC", locations: ["Hà Nội", "TP.HCM", "Bình Dương", "Toàn quốc", "Tokyo"] }],
    });
    const [c] = planDrafts(out, geoCtx({ source: { title: "x", url: "https://abc.vn/jobs" } }));
    expect(c.payload.entity.provinceIds).toEqual(["p-hn", "p-hcm"]);
    expect(c.payload.warnings?.join(" ")).toMatch(/Tokyo/);
  });

  it("công ty không nêu nơi → dùng gợi ý của nguồn", () => {
    const out = parse({ companies: [{ name: "Công ty ABC" }] });
    const [c] = planDrafts(out, geoCtx({ hint: { provinceId: "p-hn" } }));
    expect(c.payload.entity.provinceIds).toEqual(["p-hn"]);
  });

  it("taxonomy gửi AI có danh sách tỉnh (slug|tên|tên gọi khác), không có id", () => {
    const t = taxonomyText({ ...tax, provinces });
    expect(t).toContain("PROVINCES");
    expect(t).toContain("ho-chi-minh|TP. Hồ Chí Minh|HCM, TPHCM, TP HCM, Hồ Chí Minh, Sài Gòn, Bình Dương");
    expect(t).not.toContain("p-hcm");
    expect(hintText({ provinceId: "p-dn" }, { ...tax, provinces })).toBe("location=da-nang");
  });

  it("schema AI: location / locations dễ tính", () => {
    const out = parse({
      companies: [{ name: "ABC", locations: "Hà Nội, Đà Nẵng" }],
      criteria: [{ scope: "role", location: 123, items: [item("SQL")] }],
    });
    expect(out.companies[0].locations).toEqual(["Hà Nội", "Đà Nẵng"]);
    expect(out.criteria[0].location).toBe("123");
    expect(parse({ criteria: [{ items: [item("SQL")] }] }).criteria[0].location).toBe("");
  });
});

describe("hiển thị nơi làm việc ở màn duyệt", () => {
  const names = {
    field: (id: string) => `F(${id})`,
    role: (id: string) => `R(${id})`,
    company: (id: string) => `C(${id})`,
    province: (id: string) => `P(${id})`,
  };
  it("diff tiêu chí: đổi nơi làm việc; rỗng = Toàn quốc", () => {
    const rows = diffEntity(
      "criteria",
      { fieldId: "f", roleId: "r", provinceId: null, items: [item("SQL")] },
      { fieldId: "f", roleId: "r", provinceId: "p-hn", items: [item("SQL")] },
      names,
    );
    expect(rows).toEqual([{ key: "provinceId", label: "Nơi làm việc", before: "Toàn quốc", after: "P(p-hn)" }]);
  });
  it("xem trước luôn có Nơi làm việc và Áp dụng cho đủ ngành · vị trí · công ty", () => {
    const rows = previewEntity("criteria", { fieldId: "f", roleId: "r", companyId: "c", items: [] }, names);
    expect(rows.find((r) => r.key === "target")?.after).toBe("F(f) · R(r) · C(c)");
    expect(rows.find((r) => r.key === "provinceId")?.after).toBe("Toàn quốc");
    const company = previewEntity("company", { name: "ABC", provinceIds: ["p-hn", "p-dn"] }, names);
    expect(company.find((r) => r.key === "provinceIds")?.added).toEqual(["P(p-hn)", "P(p-dn)"]);
  });
  it("gộp cập nhật công ty: giữ nơi làm việc cũ, thêm nơi mới", () => {
    const m = mergeForUpdate(
      "company",
      { name: "ABC", provinceIds: ["p-hn"] },
      { name: "ABC", provinceIds: ["p-hcm", "p-hn"] },
    );
    expect(m.provinceIds).toEqual(["p-hn", "p-hcm"]);
  });
  it("gộp cập nhật tiêu chí: giữ đối tượng + nơi làm việc của bản đang có", () => {
    const m = mergeForUpdate(
      "criteria",
      { fieldId: "f", roleId: "r", provinceId: "p-hn", title: "Cũ", items: [] },
      { fieldId: "f", roleId: "", provinceId: "", title: "Mới", items: [item("SQL")] },
    );
    expect(m).toMatchObject({ roleId: "r", provinceId: "p-hn", title: "Cũ" });
  });
});
