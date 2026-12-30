import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  draftChanges,
  draftCounts,
  draftHasContent,
  draftIsEmpty,
  guessSchool,
  matchSchool,
  mergeDraft,
  toProfileDraft,
  type ProfileDraft,
} from "@/lib/cv-import";
import { parseCvText } from "@/lib/cv-parse";
import { CV_VI, CV_YEAR_ONLY } from "./fixtures/cv-samples";

const now = new Date("2026-12-30T00:00:00Z");
const schools = [
  { id: "neu", name: "Đại học Kinh tế Quốc dân", shortName: "NEU" },
  { id: "hust", name: "Đại học Bách khoa Hà Nội", shortName: "HUST" },
];
const empty: ProfileDraft = {
  fullName: "",
  workEmail: "",
  phone: "",
  city: "",
  birthYear: "",
  targetTitle: "",
  fieldIds: [],
  links: { linkedin: "", portfolio: "", github: "" },
  education: [
    { schoolId: null, schoolName: "", major: "", degree: "", startYear: "", endYear: "", gpa: "", honors: "" },
  ],
  experience: [],
  projects: [],
  skills: [],
  languages: [],
  certificates: [],
  activities: [],
};

describe("bản nháp hồ sơ từ tệp CV", () => {
  it("khớp trường với danh mục: bỏ chữ Trường, không phân biệt dấu, hoặc tên viết tắt", () => {
    expect(matchSchool("Trường Đại học Kinh tế Quốc dân", schools)?.id).toBe("neu");
    expect(matchSchool("DAI HOC BACH KHOA HA NOI", schools)?.id).toBe("hust");
    expect(matchSchool("Đại học Bách khoa Hà Nội (HUST)", schools)?.id).toBe("hust");
    // Không khớp gần đúng: sai trường là sai dữ kiện
    expect(matchSchool("Đại học Kinh tế", schools)).toBeNull();
    expect(matchSchool("", schools)).toBeNull();
  });

  it("không gắn nhầm trường chỉ vì tên viết tắt nằm lẫn trong chữ khác", () => {
    const list = [
      ...schools,
      { id: "hue", name: "Đại học Huế", shortName: "HUE" },
      { id: "nova", name: "Đại học Nova", shortName: "NOVA" },
    ];
    // "Huế" trong tên một trường khác, "nova" trong một từ dài hơn: không phải trường trong danh mục
    expect(matchSchool("Cao đẳng Y tế Huế", list)).toBeNull();
    expect(matchSchool("Innovation Hub Academy", list)).toBeNull();
    expect(matchSchool("NEU", list)).toBeNull();
    // Gợi ý (chỉ cho mục "Cần xem lại") cần đúng tên viết tắt viết HOA đứng riêng
    expect(guessSchool("ĐH NEU", list)?.id).toBe("neu");
    expect(guessSchool("Cao đẳng Y tế Huế", list)).toBeNull();
    expect(guessSchool("Innovation Hub Academy", list)).toBeNull();
    expect(guessSchool("neu", list)).toBeNull();
  });

  it("trường chỉ đoán được thì không tự gắn, chỉ ghi chú để ứng viên chọn", () => {
    const parsed = parseCvText(CV_VI, { now });
    parsed.education[0].schoolName = "ĐH NEU";
    const { draft, notes } = toProfileDraft(parsed, { schools, fieldIds: [] });
    expect(draft.education[0].schoolId).toBeNull();
    expect(draft.education[0].schoolName).toBe("ĐH NEU");
    expect(notes.some((n) => n.where.startsWith("Học vấn") && n.text.includes("Đại học Kinh tế Quốc dân"))).toBe(true);
  });

  it("chuyển kết quả đọc sang hình dạng của form, ghi chú chỗ cần xem lại", () => {
    const { draft, notes } = toProfileDraft(parseCvText(CV_VI, { now }), { schools, fieldIds: ["mkt"] });
    expect(draft.fullName).toBe("Nguyễn Thị Minh Anh");
    expect(draft.fieldIds).toEqual(["mkt"]);
    expect(draft.education[0]).toMatchObject({
      schoolId: "neu",
      schoolName: "Đại học Kinh tế Quốc dân",
      startYear: "2015",
    });
    expect(draft.experience[0].bulletsText.split("\n")).toHaveLength(2);
    expect(notes.find((n) => n.where.startsWith("Học vấn"))).toBeUndefined();
    expect(draftIsEmpty(draft)).toBe(false);
    expect(draftCounts(draft).find((c) => c.label === "Kinh nghiệm")?.count).toBe(2);
  });

  it('tệp chỉ ghi năm: để "/YYYY" và nhắc điền tháng, không tự đặt tháng', () => {
    const { draft, notes } = toProfileDraft(parseCvText(CV_YEAR_ONLY, { now }), { schools, fieldIds: [] });
    expect(draft.experience[0]).toMatchObject({ startDate: "/2020", endDate: "/2023" });
    expect(notes.some((n) => n.where === "Kinh nghiệm 1" && n.text.includes("tháng"))).toBe(true);
    // Trường không có trong danh mục: giữ tên trong tệp, nhắc chọn lại
    expect(draft.education[0]).toMatchObject({ schoolId: null, schoolName: "THPT Thuận Thành 1" });
    expect(notes.some((n) => n.where === "Học vấn 1")).toBe(true);
  });

  it('"Điền ô còn trống" không ghi đè thứ ứng viên đã nhập', () => {
    const { draft } = toProfileDraft(parseCvText(CV_VI, { now }), { schools, fieldIds: ["mkt"] });
    const current: ProfileDraft = {
      ...empty,
      fullName: "Tên tôi tự gõ",
      skills: ["SEO", "Viết bài"],
      experience: [
        {
          company: "Công ty cũ",
          title: "Nhân viên",
          startDate: "01/2018",
          endDate: "12/2018",
          isCurrent: false,
          location: "",
          fieldId: null,
          bulletsText: "",
          skillsText: "",
        },
      ],
    };
    const merged = mergeDraft(current, draft, "fill");
    expect(merged.fullName).toBe("Tên tôi tự gõ");
    expect(merged.experience).toEqual(current.experience);
    expect(merged.phone).toBe("0912345678");
    // Form mới chỉ có một dòng học vấn trống: coi như trống
    expect(merged.education[0].schoolName).toBe("Đại học Kinh tế Quốc dân");
    // Kỹ năng luôn gộp, không trùng (không phân biệt hoa thường)
    expect(merged.skills.slice(0, 2)).toEqual(["SEO", "Viết bài"]);
    expect(merged.skills.filter((s) => s.toLowerCase() === "seo")).toHaveLength(1);
    expect(merged.skills).toContain("Google Analytics");
  });

  it("dòng vừa thêm mà chưa gõ gì được coi là trống, dòng đang gõ dở thì không", () => {
    const { draft } = toProfileDraft(parseCvText(CV_VI, { now }), { schools, fieldIds: [] });
    const blankRow = {
      company: "",
      title: "",
      startDate: "",
      endDate: "",
      isCurrent: false,
      location: "",
      fieldId: null,
      bulletsText: "",
      skillsText: "",
    };
    expect(draftHasContent({ ...empty, experience: [blankRow] })).toBe(false);
    expect(mergeDraft({ ...empty, experience: [blankRow] }, draft, "fill").experience).toHaveLength(2);
    // Mới gõ một ô (kể cả ô bản nháp không có, như GPA): giữ nguyên
    const typing = { ...empty, education: [{ ...empty.education[0], gpa: "3.4" }] };
    expect(draftHasContent(typing)).toBe(true);
    expect(mergeDraft(typing, draft, "fill").education).toEqual(typing.education);
  });

  it("báo đúng những phần vừa đổi; không đổi gì thì danh sách rỗng", () => {
    const { draft } = toProfileDraft(parseCvText(CV_VI, { now }), { schools, fieldIds: ["mkt"] });
    const first = mergeDraft(empty, draft, "fill");
    const changed = draftChanges(empty, first);
    expect(changed).toEqual(
      expect.arrayContaining(["Liên hệ", "Chức danh", "Lĩnh vực", "Học vấn", "Kinh nghiệm", "Kỹ năng"]),
    );
    expect(changed).not.toContain("Dự án");
    // Điền lần hai vào form đã đầy: không còn gì để điền
    expect(draftChanges(first, mergeDraft(first, draft, "fill"))).toEqual([]);
  });

  it("kỹ năng ứng viên tự thêm không mất khi thay bằng nội dung từ tệp", () => {
    const { draft } = toProfileDraft(parseCvText(CV_VI, { now }), { schools, fieldIds: ["mkt"] });
    const merged = mergeDraft({ ...empty, skills: ["Kỹ năng riêng"], fieldIds: ["dev"] }, draft, "replace");
    expect(merged.skills[0]).toBe("Kỹ năng riêng");
    expect(merged.skills).toContain("Google Analytics");
    // Lĩnh vực trong bản nháp chỉ là gợi ý: không thay lĩnh vực đã chọn
    expect(merged.fieldIds).toEqual(["dev"]);
  });

  it('"Thay bằng nội dung từ tệp" chỉ thay phần tệp có dữ liệu', () => {
    const { draft } = toProfileDraft(parseCvText(CV_VI, { now }), { schools, fieldIds: [] });
    const current: ProfileDraft = {
      ...empty,
      fullName: "Tên cũ",
      fieldIds: ["dev"],
      projects: [{ name: "Dự án riêng", role: "", link: "", bulletsText: "", skillsText: "" }],
    };
    const merged = mergeDraft(current, draft, "replace");
    expect(merged.fullName).toBe("Nguyễn Thị Minh Anh");
    expect(merged.experience).toHaveLength(2);
    // Tệp không có dự án và không gợi ý được lĩnh vực: giữ nguyên, không xoá
    expect(merged.projects).toEqual(current.projects);
    expect(merged.fieldIds).toEqual(["dev"]);
  });
});

describe("đọc tệp CV không dùng AI và không lưu gì", () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  const FILES = [
    "src/lib/cv-parse.ts",
    "src/lib/cv-classify.ts",
    "src/lib/cv-import.ts",
    "src/server/cv/import.ts",
    "src/server/cv/import-gate.ts",
    "src/server/cv/import-actions.ts",
    "src/server/profile/classify.ts",
    "src/app/app/ho-so/cv-import-box.tsx",
  ];

  it("không tệp nào nhập mã AI, gọi mạng hay ghi log", () => {
    for (const file of FILES) {
      const src = read(file);
      expect(src, file).not.toMatch(/from "@\/server\/ai/);
      expect(src, file).not.toMatch(/\bfetch\(/);
      expect(src, file).not.toMatch(/console\.(log|info|warn|error|debug)/);
      expect(src, file).not.toMatch(/callAi|buildAiSafeInput/);
    }
  });

  it("đọc tệp không ghi gì vào cơ sở dữ liệu", () => {
    const src = read("src/server/cv/import.ts") + read("src/server/cv/import-actions.ts");
    expect(src).not.toMatch(/\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\(/);
    expect(src).not.toMatch(/\$executeRaw|\$transaction/);
  });

  it("action kiểm tra đăng nhập, cổng mở, hạn mức rồi mới đọc tệp", () => {
    const src = read("src/server/cv/import-actions.ts");
    const at = (needle: string) => {
      const i = src.indexOf(needle);
      expect(i, needle).toBeGreaterThan(-1);
      return i;
    };
    const order = [
      "assertUser()",
      "loadCvImportGate()",
      "gate.open",
      "assertFileReadQuota(",
      "assertImageReadQuota(",
      "importCvFiles(",
    ].map(at);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("ghi nhãn cho hồ sơ cũ chỉ với người đã đồng ý bản Điều khoản có mục phân loại, và bỏ qua người đã chọn không phân loại", () => {
    const src = read("src/server/profile/classify.ts");
    expect(src).toMatch(/CV_IMPORT_MIN_TERMS_VERSION/);
    expect(src).toMatch(/consents: \{ some: \{ type: "TERMS", granted: true/);
    expect(src).toMatch(/status: "ACTIVE"/);
    expect(src).toMatch(/classifyOff: false/);
  });

  it("việc phân loại mặc định tắt; tắt thì Kho ứng viên không lọc và không trả nhãn", () => {
    const settings = read("src/server/settings.ts");
    const group = settings.slice(settings.indexOf("cvImport: z.object("), settings.indexOf("talentPool: z.object("));
    expect(group).toMatch(/classifyEnabled: z\.boolean\(\)\.default\(false\)/);
    const data = read("src/server/talentpool/data.ts");
    expect(data).toMatch(/const level = labels \? filter\.level : null/);
    expect(data).toMatch(/const shown = labels && p && !p\.classifyOff/);
    expect(read("src/app/admin/kho-ung-vien/page.tsx")).toMatch(/await poolLabelsOn\(\)/);
    // Cùng điều kiện văn bản với việc ghi nhãn
    expect(read("src/server/talentpool/gate.ts")).toMatch(/cfg\.classifyEnabled && cvImportDocsReady\(/);
    expect(read("src/server/cv/import-gate.ts")).toMatch(/cvImportDocsReady\(/);
  });

  it("mã AI không đọc nhãn phân loại hay bộ đọc CV", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(name) ? [p] : [];
      });
    for (const file of walk(join(process.cwd(), "src/server/ai"))) {
      const src = readFileSync(file, "utf8");
      expect(src, file).not.toMatch(/cv-parse|cv-import|cv-classify|classifiedAt|levelSelf/);
    }
  });

  it("nhãn phân loại không nằm trong hồ sơ dùng để tạo CV", () => {
    const schema = read("src/server/profile/schema.ts");
    expect(schema).not.toMatch(/levelSelf|segment|classifiedAt|classifyOff/);
    // getProfile (nguồn dữ kiện của CV) không trả nhãn
    const repo = read("src/server/profile/repo.ts");
    const getProfile = repo.slice(
      repo.indexOf("export async function getProfile"),
      repo.indexOf("export async function saveProfile"),
    );
    expect(getProfile).not.toMatch(/level|segment/);
  });

  it("ghi nhãn cho hồ sơ cũ không đổi mốc cập nhật của hồ sơ", () => {
    const src = read("src/server/profile/classify.ts");
    expect(src).toMatch(/\$executeRaw/);
    expect(src).not.toMatch(/candidateProfile\.update/);
    expect(src).toMatch(/gate\.classify/);
  });
});
