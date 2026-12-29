import { describe, expect, it } from "vitest";
import { redact } from "@/lib/redact";
import { decrypt, encrypt, encryptJson, decryptJson, emailHash, nameTokens, nameTokenQuery } from "@/lib/crypto";
import {
  fillTemplateString,
  isSafeAccent,
  listAllowedVariables,
  sanitizeBlueprint,
  validateTemplateString,
} from "@/server/cv/validator";
import { runMatcher } from "@/server/cv/matcher";
import { buildContent, nonEmptySections, toVariableView } from "@/server/cv/content";
import { renderCvHtml, validateTemplateHtml } from "@/server/cv/renderer";
import { DEFAULT_TEMPLATES } from "@/server/cv/templates";
import { profileSchema, yearsOfExperience } from "@/server/profile/schema";
import { jdAnalysisSchema, type JdAnalysis } from "@/server/ai/schemas";

const analysis: JdAnalysis = jdAnalysisSchema.parse({
  jobTitle: "Chuyên viên Digital Marketing",
  seniority: "junior",
  fields: ["digital-marketing"],
  language: "vi",
  criteria: [
    {
      id: "c1",
      label: "Chạy quảng cáo Facebook/Google Ads",
      weight: 0.4,
      type: "skill",
      keywords: ["Facebook Ads", "Google Ads"],
      mustHave: true,
    },
    {
      id: "c2",
      label: "Phân tích số liệu GA4",
      weight: 0.3,
      type: "tool",
      keywords: ["GA4", "Looker Studio"],
      mustHave: true,
    },
    { id: "c3", label: "Kinh nghiệm 2 năm", weight: 0.2, type: "years", keywords: [], mustHave: false },
    { id: "c4", label: "Tự động hoá CRM", weight: 0.1, type: "skill", keywords: ["CRM", "HubSpot"], mustHave: false },
  ],
  atsKeywords: ["Facebook Ads", "GA4", "SEO"],
  sectionPriority: ["summary", "experience", "skills", "education"],
  tone: "formal",
  writingTips: [],
  designSuggestion: {
    accentColor: "#1e3a8a",
    fontPairing: "inter",
    density: "normal",
    showPhoto: false,
    headerStyle: "classic",
    rationale: "",
  },
  recommendedTemplates: ["gon-gang"],
});

const profile = profileSchema.parse({
  fullName: "Trần Thị Bích",
  workEmail: "bich.tran@example.com",
  phone: "0912345678",
  city: "Hà Nội",
  targetTitle: "Chuyên viên Digital Marketing",
  fieldIds: ["f1"],
  education: [
    { schoolName: "Đại học Kinh tế Quốc dân", major: "Marketing", degree: "Cử nhân", startYear: 2016, endYear: 2020 },
  ],
  experience: [
    {
      company: "Công ty A",
      title: "Nhân viên Marketing",
      startDate: "01/2021",
      endDate: "12/2022",
      fieldId: "f1",
      bullets: ["Viết bài cho fanpage.", "Chạy quảng cáo Facebook Ads cho 3 nhãn hàng.", "Đo lường hiệu quả bằng GA4."],
      skills: ["Facebook Ads"],
    },
    {
      company: "Công ty B",
      title: "Chuyên viên Digital",
      startDate: "01/2023",
      isCurrent: true,
      fieldId: "f1",
      bullets: ["Quản lý ngân sách Google Ads."],
      skills: [],
    },
  ],
  skills: [{ name: "GA4" }, { name: "Canva" }, { name: "Google Ads" }],
  languages: [{ name: "Tiếng Anh", level: "Khá" }],
});
const fields = [{ id: "f1", name: "Digital Marketing", slug: "digital-marketing" }];
const manifest = DEFAULT_TEMPLATES[0].manifest;
const tokens = DEFAULT_TEMPLATES[0].designTokens;
const NOW = new Date("2026-11-05T00:00:00Z");

describe("redact", () => {
  it("che email, SĐT, liên kết cá nhân, người liên hệ", () => {
    const r = redact("Gửi CV về hr@congty.vn hoặc 0912 345 678. Liên hệ: Chị Nguyễn Lan. linkedin.com/in/abc");
    expect(r.text).not.toContain("hr@congty.vn");
    expect(r.text).not.toMatch(/0912/);
    expect(r.text).not.toContain("Nguyễn Lan");
    expect(r.text).not.toContain("linkedin.com/in/abc");
    expect(r.count).toBeGreaterThanOrEqual(4);
  });
  it("giữ nguyên nội dung JD bình thường", () => {
    expect(redact("Yêu cầu 2 năm kinh nghiệm Facebook Ads").text).toBe("Yêu cầu 2 năm kinh nghiệm Facebook Ads");
  });
});

describe("crypto", () => {
  it("mã hoá/giải mã và HMAC ổn định", () => {
    const c = encrypt("Nguyễn Văn A");
    expect(c).not.toContain("Nguyễn");
    expect(decrypt(c)).toBe("Nguyễn Văn A");
    expect(decryptJson(encryptJson({ a: 1 }))).toEqual({ a: 1 });
    expect(emailHash("A@B.vn")).toBe(emailHash("a@b.vn "));
    expect(nameTokens("Nguyễn Văn An")).toEqual(expect.arrayContaining(nameTokenQuery("nguyen an")));
  });
});

describe("validator - chống bịa", () => {
  const opts = { maxChars: 400, jdTerms: ["Facebook Ads", "GA4"] };
  it("chấp nhận câu chỉ gồm từ nối + biến hợp lệ", () => {
    expect(validateTemplateString("{{profile.targetTitle}} có thế mạnh {{derived.matchedSkills.0}}.", opts).ok).toBe(
      true,
    );
  });
  it.each([
    ["chữ số", "5 năm kinh nghiệm {{derived.topFieldLabel}}."],
    ["phần trăm", "Tăng doanh thu mạnh % nhờ {{derived.matchedSkills.0}}."],
    ["biến lạ", "Làm việc tại {{profile.salary}}."],
    ["từ khoá JD viết thẳng", "Thành thạo Facebook Ads và {{derived.matchedSkills.1}}."],
    ["tên riêng", "Từng làm việc tại Vinamilk với vai trò {{experience.0.title}}."],
    ["email", "Liên hệ qua a@b.com."],
  ])("từ chối: %s", (_label, tpl) => {
    expect(validateTemplateString(tpl, opts).ok).toBe(false);
  });
  it("điền biến; câu có biến rỗng thì bỏ cả câu", () => {
    const out = fillTemplateString(
      "{{derived.yearsTotal}} năm kinh nghiệm. Thế mạnh {{derived.matchedSkills.3}}. Định hướng {{profile.targetTitle}}.",
      {
        "derived.yearsTotal": 5,
        "derived.matchedSkills.3": "",
        "profile.targetTitle": "Chuyên viên",
      },
    );
    expect(out).toBe("5 năm kinh nghiệm. Định hướng Chuyên viên.");
  });
  it("số năm = 0 coi như rỗng", () => {
    expect(fillTemplateString("{{derived.yearsTotal}} năm kinh nghiệm.", { "derived.yearsTotal": 0 })).toBe("");
  });
  it("màu nhấn phải đủ tương phản", () => {
    expect(isSafeAccent("#1e3a8a")).toBe(true);
    expect(isSafeAccent("#fde047")).toBe(false);
  });
});

describe("matcher - chạy local", () => {
  const m = runMatcher(profile, fields, analysis, manifest, NOW);
  it("tính số năm không đếm trùng", () => {
    expect(yearsOfExperience(profile.experience, NOW)).toBe(5);
    expect(m.derived.yearsTotal).toBe(5);
  });
  it("kỹ năng khớp JD xếp trước, chỉ gồm kỹ năng ứng viên tự nhập", () => {
    expect(m.derived.matchedSkills.slice(0, 3)).toEqual(expect.arrayContaining(["Facebook Ads", "Google Ads", "GA4"]));
    expect(m.derived.matchedSkills).not.toContain("HubSpot");
    expect(m.skillsOrdered).toContain("Canva");
  });
  it("chọn gạch đầu dòng liên quan nhất, giữ nguyên câu gốc", () => {
    const first = m.experience.find((e) => e.index === 0)!;
    expect(first.bullets).toEqual([0, 1, 2]);
  });
  it("kinh nghiệm gần nhất lên trước", () => {
    expect(m.experience[0].index).toBe(1);
  });
  it("báo cáo độ phủ có tiêu chí thiếu", () => {
    const crm = m.report.criteria.find((c) => c.id === "c4")!;
    expect(crm.covered).toBe(false);
    expect(m.report.criteria.find((c) => c.id === "c3")!.covered).toBe(true);
    expect(m.report.score).toBe(90);
  });
  it("availability chỉ là cờ boolean, không chứa giá trị hồ sơ", () => {
    const json = JSON.stringify(m.availability);
    expect(json).not.toContain("Trần");
    expect(json).not.toContain("Công ty");
    expect(Object.values(m.availability).every((v) => typeof v === "boolean")).toBe(true);
  });
});

describe("số năm đi đúng với thứ nó đếm", () => {
  // Đi làm 9 năm: 7 năm bán hàng rồi 2 năm marketing
  const mixed = profileSchema.parse({
    ...profile,
    fieldIds: ["f1", "f2"],
    experience: [
      {
        company: "Công ty A",
        title: "Nhân viên kinh doanh",
        startDate: "11/2017",
        endDate: "10/2024",
        fieldId: "f2",
        bullets: ["Chăm sóc khách hàng."],
        skills: [],
      },
      {
        company: "Công ty B",
        title: "Nhân viên Marketing",
        startDate: "11/2024",
        isCurrent: true,
        fieldId: "f1",
        bullets: ["Chạy quảng cáo Facebook Ads."],
        skills: ["Facebook Ads"],
      },
    ],
  });
  const twoFields = [...fields, { id: "f2", name: "Kinh doanh", slug: "kinh-doanh" }];
  const untagged = profileSchema.parse({
    ...mixed,
    experience: mixed.experience.map((e) => ({ ...e, fieldId: null })),
  });
  const summaryOf = (p: typeof mixed) => {
    const m = runMatcher(p, twoFields, analysis, manifest, NOW);
    const bp = sanitizeBlueprint(null, {
      analysis,
      manifest,
      tokens,
      availability: m.availability,
      nonEmptySections: nonEmptySections(m),
    });
    return { m, text: buildContent(p, m, bp, "vi", analysis.criteria).summaries };
  };

  it("nói số năm của đúng lĩnh vực, không lấy tổng thời gian đi làm", () => {
    const { m, text } = summaryOf(mixed);
    expect([m.derived.yearsTotal, m.derived.yearsTopField]).toEqual([9, 2]);
    for (const t of text) expect(t).toMatch(/^2 năm kinh nghiệm Digital Marketing\./);
    expect(text.join(" ")).not.toContain("9 năm");
  });

  it("chưa gắn lĩnh vực cho kinh nghiệm thì chỉ nói tổng thời gian đi làm", () => {
    const { m, text } = summaryOf(untagged);
    expect(m.availability["derived.yearsTopField"]).toBe(false);
    for (const t of text) expect(t).toMatch(/^9 năm kinh nghiệm làm việc\./);
    expect(text.join(" ")).not.toContain("kinh nghiệm Digital Marketing");
  });

  // Câu nào của AI có số năm hay thâm niên đều bị loại, dù tách bằng dấu câu hay nói "lĩnh vực này" ở câu sau
  it.each([
    "{{derived.yearsTotal}} năm kinh nghiệm {{derived.topFieldLabel}}.",
    "Hơn {{derived.yearsTotal}} năm kinh nghiệm ({{derived.matchedSkills.0}}, {{derived.matchedSkills.1}}).",
    "{{experience.0.title}}, {{derived.yearsTotal}} năm kinh nghiệm.",
    "{{profile.targetTitle}} · {{derived.yearsTotal}} năm kinh nghiệm",
    "{{derived.yearsTotal}} năm kinh nghiệm marketing.",
    "Chuyên về {{derived.topFieldLabel}}. Có {{derived.yearsTotal}} năm kinh nghiệm trong lĩnh vực này.",
    "{{derived.yearsTopField}} năm kinh nghiệm {{derived.topFieldLabel}}.",
    "{{derived.yearsInField.kinh-doanh}} năm kinh nghiệm marketing.",
    "Nhiều năm kinh nghiệm {{derived.topFieldLabel}}.",
    "Gần một thập kỷ theo đuổi {{derived.topFieldLabel}}.",
    "{{profile.targetTitle}} with many years in {{derived.topFieldLabel}}.",
    "Brings years of experience to {{profile.targetTitle}}.",
  ])("từ chối câu AI nói về số năm: %s", (tpl) => {
    expect(validateTemplateString(tpl, { maxChars: 400, jdTerms: [] }).ok).toBe(false);
  });

  it.each([
    "Thế mạnh {{derived.matchedSkills.0}} và {{derived.matchedSkills.1}}.",
    "{{profile.targetTitle}} có nền tảng {{education.0.major}}, làm việc nhóm tốt.",
    "Có kinh nghiệm thực tế với {{derived.matchedSkills.0}}, hướng tới phát triển lâu dài.",
  ])("chấp nhận câu không nói về số năm: %s", (tpl) => {
    expect(validateTemplateString(tpl, { maxChars: 400, jdTerms: [] })).toEqual({ ok: true });
  });

  it("không đưa biến số năm cho AI", () => {
    const names = Object.keys(runMatcher(mixed, twoFields, analysis, manifest, NOW).availability);
    expect(names).toContain("derived.yearsTotal");
    expect(
      listAllowedVariables(Object.fromEntries(names.map((n) => [n, true]))).filter((n) => /years/.test(n)),
    ).toEqual([]);
  });

  it("câu của AI được hệ thống ghép câu số năm vào đầu; chưa đi làm thì không ghép", () => {
    const run = (availability: Record<string, boolean>) =>
      sanitizeBlueprint(
        {
          sectionOrder: ["summary"],
          headline: "{{profile.targetTitle}}",
          summaryVariants: ["Thế mạnh {{derived.matchedSkills.0}}."],
          sectionTitles: {},
          skillGroups: [],
          design: {
            accentColor: "#1e3a8a",
            fontPairing: "inter",
            density: "normal",
            showPhoto: false,
            headerStyle: "band",
          },
        },
        { analysis, manifest, tokens, availability, nonEmptySections: new Set() },
      ).summaryVariants;
    const m = runMatcher(mixed, twoFields, analysis, manifest, NOW);
    expect(run(m.availability)).toEqual([
      "{{derived.yearsTopField}} năm kinh nghiệm {{derived.topFieldLabel}}. Thế mạnh {{derived.matchedSkills.0}}.",
    ]);
    expect(run({ ...m.availability, "derived.yearsTotal": false, "derived.yearsTopField": false })).toEqual([
      "Thế mạnh {{derived.matchedSkills.0}}.",
    ]);
  });
});

describe("blueprint + render", () => {
  const m = runMatcher(profile, fields, analysis, manifest, NOW);
  const bp = sanitizeBlueprint(
    {
      sectionOrder: ["summary", "experience", "projects", "skills", "education"],
      headline: "{{profile.targetTitle}}",
      summaryVariants: ["Thành thạo Facebook Ads với 10 năm kinh nghiệm.", "Thế mạnh {{derived.matchedSkills.0}}."],
      sectionTitles: { experience: "Kinh nghiệm" },
      skillGroups: [{ title: "Quảng cáo", criteriaIds: ["c1"] }],
      design: { accentColor: "#fde047", fontPairing: "inter", density: "normal", showPhoto: true, headerStyle: "band" },
    },
    { analysis, manifest, tokens, availability: m.availability, nonEmptySections: nonEmptySections(m) },
  );
  it("loại câu bịa, giữ câu hợp lệ, bỏ mục rỗng, thay màu kém tương phản", () => {
    expect(bp.summaryVariants).toHaveLength(1);
    expect(bp.rejected.length).toBeGreaterThan(0);
    expect(bp.sectionOrder).not.toContain("projects");
    expect(bp.design.accentColor).toBe(tokens.defaultAccent);
    expect(bp.design.showPhoto).toBe(false);
  });
  const content = buildContent(profile, m, bp, "vi", analysis.criteria);
  it("nội dung CV chỉ gồm dữ kiện hồ sơ", () => {
    expect(content.summaries[0]).toMatch(/^5 năm kinh nghiệm Digital Marketing\. Thế mạnh (Facebook|Google) Ads\.$/);
    expect(content.skillGroups[0]).toEqual({
      title: "Quảng cáo",
      items: expect.arrayContaining(["Facebook Ads", "Google Ads"]),
    });
  });
  it("render escape HTML và ẩn mục rỗng", () => {
    const evil = { ...content, profile: { ...content.profile, fullName: "<script>alert(1)</script>" } };
    for (const t of DEFAULT_TEMPLATES) {
      const html = renderCvHtml({
        template: t,
        content: evil,
        design: {
          accentColor: "#1e3a8a",
          fontPairing: "inter",
          density: "normal",
          headerStyle: "classic",
          showPhoto: false,
        },
        summaryIndex: 0,
        fonts: { heading: "Inter", body: "Inter" },
      });
      expect(html).not.toContain("<script>alert");
      expect(html).toContain("&lt;script&gt;");
      expect(html.slice(html.indexOf("<body"))).not.toContain("sec-projects");
      expect(html).toContain("Công ty B");
    }
  });
  it("chế độ hiện biến thay giá trị bằng tên biến", () => {
    const v = toVariableView(content, 0);
    expect(v.profile.fullName).toBe("{{profile.fullName}}");
    expect(v.experience[0].company).toBe("{{experience.0.company}}");
    expect(v.summaries[0]).toContain("{{derived.yearsTopField}}");
    expect(JSON.stringify(v)).not.toContain("Trần Thị Bích");
  });
});

describe("template admin - kiểm tra HTML", () => {
  it("chấp nhận mọi mẫu mặc định", () => {
    for (const t of DEFAULT_TEMPLATES) expect(validateTemplateHtml(t.html).ok).toBe(true);
  });
  it.each([
    "<script>alert(1)</script>",
    '<img src=x onerror="alert(1)">',
    "{{{profile.fullName}}}",
    "{{& profile.fullName}}",
    "<iframe src=x>",
    "{{#if}}",
  ])("từ chối: %s", (html) => expect(validateTemplateHtml(`<div>${html}</div>`).ok).toBe(false));
});
