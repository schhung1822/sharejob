import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATES } from "@/server/cv/templates";
import { renderCvHtml, validateTemplateHtml } from "@/server/cv/renderer";
import { SAMPLE_CONTENT } from "@/server/cv/sample";
import { designTokensSchema, templateManifestSchema, type CvContent, type CvDesignState } from "@/server/cv/types";

const fonts = { heading: "Inter", body: "Inter" };

function render(slug: string, content: CvContent, design: Partial<CvDesignState> = {}) {
  const t = DEFAULT_TEMPLATES.find((x) => x.slug === slug)!;
  return renderCvHtml({
    template: t,
    content,
    design: {
      accentColor: t.designTokens.defaultAccent,
      fontPairing: t.designTokens.defaultFont,
      density: "normal",
      headerStyle: t.designTokens.headerStyles[0],
      showPhoto: t.manifest.supportsPhoto,
      ...design,
    },
    summaryIndex: 0,
    fonts,
  });
}

/** Hồ sơ tối thiểu: chỉ tên, liên hệ, 1 trường học. */
const MINIMAL: CvContent = {
  ...SAMPLE_CONTENT,
  profile: { ...SAMPLE_CONTENT.profile, links: { linkedin: "", portfolio: "", github: "" }, avatar: "" },
  headline: "",
  summaries: [],
  experience: [],
  projects: [],
  skillGroups: [],
  languages: [],
  certificates: [],
  activities: [],
  education: [{ school: "Trường Đại học Mẫu", major: "", degree: "", period: "", gpa: "", honors: "" }],
};

/** Hồ sơ dài: nhiều kinh nghiệm, nhiều dòng mô tả. */
const LONG: CvContent = {
  ...SAMPLE_CONTENT,
  experience: Array.from({ length: 8 }, (_, i) => ({
    company: `Công ty Mẫu số ${i + 1} - Chi nhánh Thành phố Hồ Chí Minh`,
    title: `Chuyên viên cấp ${i + 1}`,
    period: `0${(i % 9) + 1}/20${10 + i} - 0${(i % 9) + 1}/20${11 + i}`,
    location: "TP. Hồ Chí Minh",
    bullets: Array.from(
      { length: 5 },
      (_, j) => `Mô tả công việc dài số ${j + 1} để kiểm tra ngắt trang và xuống dòng tự nhiên.`,
    ),
  })),
  skillGroups: Array.from({ length: 5 }, (_, i) => ({
    title: `Nhóm ${i + 1}`,
    items: ["Kỹ năng A", "Kỹ năng B", "Kỹ năng C", "Kỹ năng D"],
  })),
};

describe("thư viện mẫu CV", () => {
  it("có ít nhất 70 mẫu, slug duy nhất, đủ 4 nhóm", () => {
    expect(DEFAULT_TEMPLATES.length).toBeGreaterThanOrEqual(70);
    expect(new Set(DEFAULT_TEMPLATES.map((t) => t.slug)).size).toBe(DEFAULT_TEMPLATES.length);
    expect(new Set(DEFAULT_TEMPLATES.map((t) => t.name)).size).toBe(DEFAULT_TEMPLATES.length);
    const cats = new Set(DEFAULT_TEMPLATES.map((t) => t.manifest.category));
    expect(cats).toEqual(new Set(["vietnam", "international", "industry", "level"]));
    expect(DEFAULT_TEMPLATES.filter((t) => t.manifest.category === "international").length).toBeGreaterThanOrEqual(8);
  });

  it("50 mẫu theo cấp bậc, đủ 6 cấp, mỗi cấp ≥ 8 mẫu", () => {
    const lv = DEFAULT_TEMPLATES.filter((t) => t.manifest.category === "level");
    expect(lv.length).toBe(50);
    for (const level of ["intern", "junior", "senior", "lead", "manager", "expert"]) {
      expect(lv.filter((t) => t.manifest.level === level).length).toBeGreaterThanOrEqual(8);
    }
    // Intern đưa học vấn lên trước kinh nghiệm; Manager ngược lại
    const intern = lv.find((t) => t.manifest.level === "intern")!;
    expect(intern.manifest.leadSections).toContain("education");
    const manager = lv.find((t) => t.manifest.level === "manager")!;
    expect(manager.manifest.leadSections).toContain("experience");
  });

  for (const t of DEFAULT_TEMPLATES) {
    describe(t.slug, () => {
      it("manifest, designTokens và HTML hợp lệ", () => {
        expect(templateManifestSchema.safeParse(t.manifest).success).toBe(true);
        expect(designTokensSchema.safeParse(t.designTokens).success).toBe(true);
        expect(t.designTokens.fonts).toContain(t.designTokens.defaultFont);
        expect(validateTemplateHtml(t.html)).toEqual({ ok: true });
        expect(t.manifest.standardNote.length).toBeGreaterThan(10);
      });

      it("render hồ sơ đầy đủ với mọi kiểu đầu trang và mật độ", () => {
        for (const headerStyle of t.designTokens.headerStyles)
          for (const density of t.designTokens.densities) {
            const html = render(t.slug, SAMPLE_CONTENT, { headerStyle, density });
            expect(html).toContain(SAMPLE_CONTENT.profile.fullName);
            expect(html).toContain(SAMPLE_CONTENT.experience[0].company);
            expect(html).toContain(SAMPLE_CONTENT.education[0].school);
            expect(html.slice(html.indexOf("<body"))).not.toMatch(/\{\{|\}\}/);
          }
      });

      it("hồ sơ tối thiểu: ẩn mục rỗng, không ảnh", () => {
        const html = render(t.slug, MINIMAL, { showPhoto: true });
        expect(html).toContain("Trường Đại học Mẫu");
        for (const title of ["Kinh nghiệm làm việc", "Dự án", "Kỹ năng", "Ngoại ngữ", "Chứng chỉ", "Hoạt động"]) {
          expect(html).not.toContain(`>${title}<`);
        }
        expect(html).not.toContain("<img");
        expect(html.slice(html.indexOf("<body"))).not.toMatch(/\{\{|\}\}/);
      });

      it("hồ sơ dài vẫn render đủ nội dung", () => {
        const html = render(t.slug, LONG);
        expect(html).toContain("Công ty Mẫu số 8");
      });

      it("ảnh chỉ hiện khi mẫu hỗ trợ và bật", () => {
        const html = render(t.slug, SAMPLE_CONTENT, { showPhoto: true });
        expect(html.includes("<img")).toBe(t.manifest.supportsPhoto && /<img/.test(t.html));
      });
    });
  }
});
