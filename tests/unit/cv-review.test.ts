import { describe, expect, it } from "vitest";
import { hasMetric, parseWordList, reviewProfile, type ReviewInput } from "@/server/cv/review";
import { settingSchemas } from "@/server/settings";

const cfg = settingSchemas.cvReview.parse({});
const rules = { resultWords: parseWordList(cfg.resultWords), weakStarters: parseWordList(cfg.weakStarters) };

const empty: ReviewInput = {
  targetTitle: "",
  fieldIds: [],
  education: [],
  experience: [],
  projects: [],
  skills: [],
  certificates: [],
  activities: [],
};

const job = (bullets: string[]): ReviewInput["experience"][number] => ({
  company: "Công ty A",
  title: "Nhân viên kinh doanh",
  startDate: "01/2023",
  endDate: "",
  isCurrent: true,
  location: "",
  fieldId: null,
  bullets,
  skills: ["Excel"],
});

const strong: ReviewInput = {
  ...empty,
  targetTitle: "Nhân viên kinh doanh B2B",
  fieldIds: ["f1"],
  experience: [
    job([
      "Tăng doanh số khu vực phía Bắc thêm 30% trong 6 tháng",
      "Đạt 120 khách hàng doanh nghiệp mới trong năm đầu tiên",
      "Rút ngắn thời gian báo giá từ 3 ngày xuống 1 ngày",
    ]),
  ],
  skills: ["Excel", "Đàm phán", "Báo giá", "CRM", "Doanh số"].map((name) => ({ name, level: 3 })),
};

const weak: ReviewInput = {
  ...strong,
  experience: [job(["Phụ trách bán hàng", "Tôi tham gia các công việc được giao"])],
};

const scoreOf = (p: ReviewInput, key: string) => reviewProfile(p, rules).criteria.find((c) => c.key === key)!.score;

describe("chấm CV theo 6 tiêu chí", () => {
  it("luôn trả đủ 6 tiêu chí, điểm trong khoảng 0-100", () => {
    for (const p of [empty, weak, strong]) {
      const r = reviewProfile(p, rules);
      expect(r.criteria.map((c) => c.key)).toEqual([
        "position",
        "relevance",
        "evidence",
        "outcome",
        "positioning",
        "language",
      ]);
      for (const c of r.criteria) expect(c.score >= 0 && c.score <= 100).toBe(true);
    }
  });

  it("hồ sơ trống được 0 điểm và có hướng dẫn", () => {
    const r = reviewProfile(empty, rules);
    expect(r.total).toBe(0);
    expect(r.criteria.every((c) => c.tips.length > 0)).toBe(true);
  });

  it("dòng có số liệu và kết quả được điểm cao hơn dòng chung chung", () => {
    expect(reviewProfile(strong, rules).total).toBeGreaterThan(reviewProfile(weak, rules).total);
    expect(scoreOf(strong, "evidence")).toBe(100);
    expect(scoreOf(strong, "outcome")).toBe(100);
    expect(scoreOf(weak, "evidence")).toBe(0);
    expect(scoreOf(weak, "language")).toBe(0);
  });

  it("năm không được tính là số liệu", () => {
    expect(hasMetric("Làm việc tại công ty từ 2021 đến 2023")).toBe(false);
    expect(hasMetric("Quản lý 12 đại lý từ 2021")).toBe(true);
  });

  it("gợi ý viết lại giữ ý của ứng viên và chỉ thêm chỗ trống để tự điền", () => {
    const line = reviewProfile(weak, rules).lines.find((l) => l.line === "Phụ trách bán hàng")!;
    expect(line.suggestion).toContain("bán hàng");
    expect(line.suggestion).toContain("[");
    // Bỏ phần trong ngoặc vuông thì không còn con số nào được thêm vào
    expect(line.suggestion.replace(/\[[^\]]*\]/g, "")).not.toMatch(/\d/);
  });

  it("không bỏ chữ chỉ vai trò: hỗ trợ vẫn là hỗ trợ", () => {
    const helper = { ...weak, experience: [{ ...weak.experience[0]!, bullets: ["Hỗ trợ trưởng nhóm lập kế hoạch"] }] };
    const [line] = reviewProfile(helper, rules).lines;
    expect(line!.suggestion.startsWith("Hỗ trợ trưởng nhóm lập kế hoạch")).toBe(true);
  });

  it("so với tin tuyển dụng thì lấy độ khớp và nêu tiêu chí còn thiếu", () => {
    const r = reviewProfile(strong, rules, {
      title: "Sales B2B",
      report: {
        score: 40,
        covered: 1,
        total: 2,
        criteria: [
          { id: "a", label: "Đàm phán", weight: 0.4, mustHave: true, covered: true, evidence: 1 },
          { id: "b", label: "Tiếng Nhật", weight: 0.6, mustHave: true, covered: false, evidence: 0 },
        ],
      },
    });
    const relevance = r.criteria.find((c) => c.key === "relevance")!;
    expect(relevance.score).toBe(40);
    expect(relevance.tips.join(" ")).toContain("Tiếng Nhật");
  });

  it("không dùng tuổi, nơi ở hay thông tin định danh làm tín hiệu", () => {
    const extra = { ...strong, fullName: "Nguyễn Văn A", birthYear: 1970, city: "Thanh Hoá", phone: "0900000000" };
    expect(reviewProfile(extra, rules)).toEqual(reviewProfile(strong, rules));
  });
});
