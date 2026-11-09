import { describe, expect, it } from "vitest";
import {
  findDiscrimination,
  hasSourceUrl,
  isCompanyContent,
  lintCompanyText,
  lintCriteriaItems,
  lintCriterion,
  publishBlockers,
} from "./lint";

const codes = (issues: Array<{ code: string }>) => issues.map((i) => i.code);

describe("findDiscrimination / lintCriterion", () => {
  it("bắt tiêu chí giới tính, tuổi, ngoại hình, hôn nhân, quê quán, tôn giáo, dân tộc", () => {
    expect(codes(findDiscrimination("Chỉ tuyển nam"))).toContain("gender");
    expect(codes(findDiscrimination("Ưu tiên nữ, ngoại hình ưa nhìn"))).toEqual(
      expect.arrayContaining(["gender", "appearance"]),
    );
    expect(codes(findDiscrimination("Độ tuổi từ 22 đến 28"))).toContain("age");
    expect(codes(findDiscrimination("Dưới 30 tuổi"))).toContain("age");
    expect(codes(findDiscrimination("Cao từ 1m60, cân nặng phù hợp"))).toContain("appearance");
    expect(codes(findDiscrimination("Chưa lập gia đình"))).toContain("marital");
    expect(codes(findDiscrimination("Có hộ khẩu Hà Nội"))).toContain("hometown");
    expect(codes(findDiscrimination("Không theo đạo"))).toContain("religion");
    expect(codes(findDiscrimination("Người dân tộc Kinh"))).toContain("ethnicity");
  });

  it("không báo nhầm nội dung bình thường", () => {
    expect(findDiscrimination("Tối thiểu 2 năm kinh nghiệm chạy quảng cáo")).toEqual([]);
    expect(findDiscrimination("Hiểu thị trường miền Nam và Việt Nam")).toEqual([]);
    expect(findDiscrimination("Quản lý tài khoản khách hàng doanh nghiệp")).toEqual([]);
    expect(findDiscrimination("")).toEqual([]);
  });

  it("lintCriterion xét cả mô tả, cách thể hiện và từ khoá", () => {
    expect(lintCriterion({ label: "Kỹ năng giao tiếp", description: "Ưu tiên ứng viên nữ" })).toHaveLength(1);
    expect(lintCriterion({ label: "Ngoại hình", keywords: ["ngoại hình"] })[0].code).toBe("appearance");
    expect(lintCriterion({ label: "Thành thạo SQL", evidence: "Ghi dự án dùng SQL" })).toEqual([]);
  });

  it("lintCriteriaItems trả về chỉ số tiêu chí lỗi", () => {
    const r = lintCriteriaItems([{ label: "SQL" }, { label: "Độ tuổi 25-30" }, null]);
    expect(r.map((x) => x.index)).toEqual([1]);
  });
});

describe("lintCompanyText", () => {
  it("cảnh báo nhận định tiêu cực", () => {
    expect(codes(lintCompanyText("Nhiều người phản ánh công ty nợ lương"))).toContain("negative_claim");
    expect(lintCompanyText("Công ty bị tố lừa đảo, ép OT")).toHaveLength(2);
  });
  it("không cảnh báo văn bản trung tính", () => {
    expect(lintCompanyText("Quy trình tuyển gồm 3 vòng: hồ sơ, bài test, phỏng vấn.")).toEqual([]);
    expect(lintCompanyText(null)).toEqual([]);
  });
});

describe("publishBlockers", () => {
  it("công ty cần ít nhất 1 nguồn có link", () => {
    expect(publishBlockers("company", { sources: [] })).toHaveProperty("sources");
    expect(publishBlockers("company", { sources: [{ label: "Báo", url: "" }] })).toHaveProperty("sources");
    expect(
      publishBlockers("company", { sources: [{ label: "Trang tuyển dụng", url: "https://example.com/jobs" }] }),
    ).toEqual({});
    expect(hasSourceUrl([{ url: "ftp://x.y" }])).toBe(false);
  });
  it("tiêu chí phân biệt đối xử bị chặn theo đúng dòng", () => {
    const errors = publishBlockers("criteria", {
      title: "Tiêu chí",
      items: [{ label: "SQL" }, { label: "Chỉ tuyển nam" }],
    });
    expect(Object.keys(errors)).toEqual(["items.1.label"]);
    expect(publishBlockers("criteria", { title: "Ưu tiên nữ", items: [] })).toHaveProperty("summary");
  });
  it("vị trí và bố cục không bị chặn", () => {
    expect(publishBlockers("role", { name: "Chỉ tuyển nam" })).toEqual({});
    expect(publishBlockers("guideline", {})).toEqual({});
  });
});

describe("isCompanyContent", () => {
  it("công ty và tiêu chí phạm vi Công ty", () => {
    expect(isCompanyContent("company", {})).toBe(true);
    expect(isCompanyContent("criteria", { scope: "COMPANY" })).toBe(true);
    expect(isCompanyContent("criteria", { scope: "ROLE" })).toBe(false);
    // Từ đợt 3: theo companyId (vị trí + công ty + nơi làm việc cùng lúc)
    expect(isCompanyContent("criteria", { fieldId: "f", roleId: "r", companyId: "c" })).toBe(true);
    expect(isCompanyContent("criteria", { fieldId: "f", roleId: "r", companyId: "" })).toBe(false);
    expect(isCompanyContent("criteria", { fieldId: "f", companyId: null, provinceId: "p" })).toBe(false);
    expect(isCompanyContent("role", {})).toBe(false);
  });
});
