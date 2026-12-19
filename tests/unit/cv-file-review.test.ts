import { describe, expect, it } from "vitest";
import { parseWordList, reviewCvText } from "@/server/cv/review";
import { suggestFor } from "@/server/jobboard/query";
import type { Job } from "@/lib/jobboard";

const rules = { resultWords: parseWordList("tăng, giảm, đạt"), weakStarters: parseWordList("phụ trách, tham gia") };
const GOOD = [
  "Nguyễn Văn A",
  "a@example.com · 0912 345 678",
  "Mục tiêu",
  "Kinh nghiệm làm việc",
  "• Tăng doanh số khu vực miền Bắc 30% trong 6 tháng",
  "• Đạt 120 hợp đồng mới nhờ quy trình chăm sóc khách",
  "• Phụ trách nhóm 5 nhân viên bán hàng và báo cáo tuần",
  "Học vấn",
  "Kỹ năng",
].join("\n");

describe("reviewCvText - chấm tệp CV", () => {
  it("thấy liên hệ, đủ mục, chấm từng dòng và gợi ý không tự thêm số liệu", () => {
    const r = reviewCvText(GOOD, rules, 1);
    const score = (key: string) => r.criteria.find((c) => c.key === key)?.score;
    expect(score("contact")).toBe(100);
    expect(score("sections")).toBe(100);
    expect(r.lineCount).toBe(3);
    const weak = r.lines.find((l) => l.line.startsWith("Phụ trách"));
    expect(weak?.issues).toContain("Mở đầu chung chung");
    expect(weak?.suggestion).toContain("[");
    expect(r.total).toBeGreaterThan(50);
  });

  it("tệp thiếu mục và liên hệ bị trừ điểm, có lời nhắc", () => {
    const r = reviewCvText("Tôi là người chăm chỉ và luôn muốn học hỏi thêm mỗi ngày", rules, null);
    expect(r.criteria.find((c) => c.key === "contact")).toMatchObject({ score: 0 });
    expect(r.criteria.find((c) => c.key === "sections")?.tips[0]).toContain("Học vấn");
  });
});

describe("suggestFor - việc gần với CV", () => {
  const now = new Date("2026-12-19T00:00:00Z");
  const job = (slug: string, patch: Partial<Job> = {}) =>
    ({
      id: slug,
      slug,
      title: "Nhân viên lễ tân",
      company: { slug: "c", name: "Công ty", fieldName: "" },
      field: { slug: "khac", name: "Khác" },
      provinces: [],
      skills: [],
      deadline: "2027-01-31T00:00:00Z",
      acceptApplications: true,
      ...patch,
    }) as unknown as Job;
  const jobs = [
    job("khong-lien-quan", { skills: ["Lái xe"] }),
    job("ke-toan", { title: "Kế toán tổng hợp", skills: ["Excel", "Thuế"], field: { slug: "tai-chinh", name: "" } }),
    job("phan-tich", { title: "Chuyên viên phân tích", skills: ["Excel"] }),
    job("het-han", { title: "Kế toán tổng hợp", skills: ["Excel"], deadline: "2026-01-01T00:00:00Z" }),
  ];
  const input = { title: "Kế toán tổng hợp", skills: ["excel", "thuế"], fields: ["tai-chinh"] };

  it("xếp theo kỹ năng, chức danh, ngành; bỏ tin hết hạn và tin không liên quan", () => {
    expect(suggestFor(jobs, input, 3, now).map((j) => j.slug)).toEqual(["ke-toan", "phan-tich"]);
  });

  it("chỉ có chữ của tệp CV cũng gợi ý được; không khớp gì thì không gợi ý", () => {
    const empty = { title: "", skills: [], fields: [] };
    expect(suggestFor(jobs, { ...empty, text: "Thành thạo Excel và thuế" }, 3, now)[0]?.slug).toBe("ke-toan");
    expect(suggestFor(jobs, empty, 3, now)).toEqual([]);
  });
});
