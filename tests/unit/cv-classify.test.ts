import { describe, expect, it } from "vitest";
import {
  DEFAULT_CLASSIFY_WORDS,
  classifyCandidate,
  classifyProfile,
  classifyWords,
  latestTitle,
  segmentForLevel,
  suggestFields,
  type ClassifyRules,
} from "@/lib/cv-classify";
import { JOB_LEVELS } from "@/lib/jobboard";
import { PLAN_IDS } from "@/lib/collaborator";
import { CANDIDATE_SEGMENTS, CAREER_LEVELS } from "@/lib/cv-classify";

const rules: ClassifyRules = {
  juniorMaxYears: 2,
  seniorMinYears: 5,
  internWords: classifyWords(DEFAULT_CLASSIFY_WORDS.internWords),
  seniorWords: classifyWords(DEFAULT_CLASSIFY_WORDS.seniorWords),
  leadWords: classifyWords(DEFAULT_CLASSIFY_WORDS.leadWords),
  managerWords: classifyWords(DEFAULT_CLASSIFY_WORDS.managerWords),
  workerWords: classifyWords(DEFAULT_CLASSIFY_WORDS.workerWords),
  technicianWords: classifyWords(DEFAULT_CLASSIFY_WORDS.technicianWords),
};
const of = (targetTitle: string, current: string, years: number) =>
  classifyCandidate({ targetTitle, titles: current ? [current] : [], years }, rules);

describe("phân loại hồ sơ bằng quy tắc", () => {
  it("dùng đúng mã cấp bậc của trang việc làm và mã nhóm phí tuyển hộ", () => {
    expect(CAREER_LEVELS).toEqual(JOB_LEVELS);
    expect([...CANDIDATE_SEGMENTS].sort()).toEqual([...PLAN_IDS].sort());
  });

  it("cấp bậc theo số năm kinh nghiệm", () => {
    expect(of("Chuyên viên Marketing", "", 0).level).toBe("fresher");
    expect(of("Chuyên viên Marketing", "Nhân viên Content", 1).level).toBe("junior");
    expect(of("Chuyên viên Marketing", "Nhân viên Content", 2).level).toBe("junior");
    expect(of("Chuyên viên Marketing", "Nhân viên Content", 3).level).toBe("middle");
    expect(of("Chuyên viên Marketing", "Nhân viên Content", 5).level).toBe("senior");
  });

  it("chức danh quản lý, trưởng nhóm, thực tập thắng số năm", () => {
    expect(of("Trưởng phòng Kinh doanh", "", 2).level).toBe("manager");
    expect(of("Team Leader", "Nhân viên", 1).level).toBe("lead");
    expect(of("Thực tập sinh Marketing", "", 0).level).toBe("intern");
    // Đã đi làm từ 1 năm thì không còn là thực tập dù chức danh cũ có chữ đó
    expect(of("Intern", "Intern", 2).level).toBe("junior");
    expect(of("Senior Developer", "Developer", 3).level).toBe("senior");
  });

  it("từng thực tập ở vị trí cũ không làm hồ sơ thành thực tập sinh", () => {
    const k = classifyProfile(
      {
        targetTitle: "Lập trình viên",
        experience: [
          { title: "Thực tập sinh", startDate: "01/2019", endDate: "06/2019" },
          { title: "Lập trình viên", startDate: "07/2019", endDate: "", isCurrent: true },
        ],
      },
      4,
      rules,
    );
    expect(k).toMatchObject({ level: "middle", levelSelf: false, segment: "pro" });
  });

  it("nhóm ứng viên theo nghề và cấp bậc", () => {
    expect(of("Công nhân lắp ráp", "Công nhân may", 5).segment).toBe("worker");
    // Lao động phổ thông không xếp theo thang chuyên viên, trừ khi chức danh là tổ trưởng / quản lý
    expect(of("Công nhân lắp ráp", "Công nhân may", 5).level).toBe("junior");
    expect(of("Công nhân lắp ráp", "Công nhân may", 0).level).toBe("junior");
    expect(of("Kỹ thuật viên bảo trì", "", 3).segment).toBe("technician");
    expect(of("Chuyên viên Marketing", "", 0).segment).toBe("early");
    expect(of("Chuyên viên Marketing", "", 3).segment).toBe("pro");
  });

  it("ứng viên tự chọn cấp bậc thì giữ đúng lựa chọn, nhóm theo nghề không đổi", () => {
    const base = { targetTitle: "Chuyên viên Marketing", experience: [] };
    expect(classifyProfile(base, 0, rules, { level: "middle" })).toMatchObject({
      level: "middle",
      levelSelf: true,
      segment: "pro",
      segmentSelf: false,
      off: false,
    });
    expect(classifyProfile(base, 6, rules, { level: "fresher" })).toMatchObject({ level: "fresher", segment: "early" });
    // Tự chọn nhóm thì giữ đúng nhóm đó, kể cả khi chức danh cho ra nhóm khác
    expect(classifyProfile(base, 6, rules, { segment: "technician" })).toMatchObject({
      level: "senior",
      levelSelf: false,
      segment: "technician",
      segmentSelf: true,
    });
    expect(classifyProfile(base, 6, rules, { level: "", segment: "" })).toMatchObject({
      levelSelf: false,
      segmentSelf: false,
    });
    expect(segmentForLevel("worker", "manager")).toBe("worker");
    expect(segmentForLevel("technician", "intern")).toBe("technician");
  });

  it("từ một nghĩa không rõ chỉ khớp khi chức danh bắt đầu bằng từ đó", () => {
    // Trước đây "phổ thông", "bảo vệ", "bảo trì", "cơ điện", "quản lý", "lead" khớp ở bất cứ đâu trong chức danh
    expect(of("Giáo viên trung học phổ thông", "", 4).segment).toBe("pro");
    expect(of("Chuyên viên bảo vệ dữ liệu", "", 4).segment).toBe("pro");
    expect(of("Kỹ sư bảo trì phần mềm", "", 4).segment).toBe("pro");
    expect(of("Kỹ sư cơ điện", "", 4).segment).toBe("pro");
    expect(of("Nhân viên quản lý đơn hàng", "", 3).level).toBe("middle");
    expect(of("Lead Generation Specialist", "", 3).level).toBe("middle");
    expect(of("Bảo vệ", "", 3).segment).toBe("worker");
    expect(of("Nhân viên bảo vệ toà nhà", "", 3).segment).toBe("worker");
    expect(of("Quản lý cửa hàng", "", 3).level).toBe("manager");
    expect(of("Giám sát bán hàng", "", 3).level).toBe("lead");
    expect(of("Thợ bảo trì", "", 3).segment).toBe("technician");
    expect(classifyWords("^Quản lý, Trưởng phòng ; ^quản lý")).toEqual(["^quan ly", "truong phong"]);
  });

  it("vị trí hiện tại, không có thì vị trí kết thúc gần nhất", () => {
    expect(
      latestTitle([
        { title: "A", startDate: "01/2018", endDate: "12/2019" },
        { title: "B", startDate: "01/2020", endDate: "12/2022" },
      ]),
    ).toBe("B");
    expect(
      latestTitle([
        { title: "A", startDate: "01/2018", endDate: "", isCurrent: true },
        { title: "B", startDate: "01/2020", endDate: "12/2022" },
      ]),
    ).toBe("A");
    expect(latestTitle([])).toBe("");
  });

  it("từ nhận diện không khớp giữa chừng một từ khác", () => {
    // "lead" không khớp trong "leadership", "intern" không khớp trong "international"
    expect(of("Leadership Coach", "", 3).level).toBe("middle");
    expect(of("International Sales", "", 0).level).toBe("fresher");
  });

  it("danh sách từ trong Cài đặt: bỏ dấu, bỏ mục rỗng và trùng", () => {
    expect(classifyWords("Thực tập, thuc tap,  , Intern;trainee\nHọc việc")).toEqual([
      "thuc tap",
      "intern",
      "trainee",
      "hoc viec",
    ]);
  });
});

describe("gợi ý lĩnh vực theo từ khoá danh mục", () => {
  const fields = [
    { id: "mkt", name: "Marketing", keywords: ["thương hiệu", "truyền thông"] },
    { id: "dev", name: "Lập trình", keywords: ["developer", "react", "typescript"] },
    { id: "ai", name: "AI Agent", keywords: ["ai", "llm"] },
  ];

  it("chức danh tính nặng hơn kỹ năng, không có từ khoá thì không gợi ý", () => {
    expect(suggestFields({ titles: ["Chuyên viên Marketing"], skills: ["React"] }, fields)).toEqual(["mkt", "dev"]);
    expect(suggestFields({ titles: ["Kế toán tổng hợp"], skills: ["Excel"] }, fields)).toEqual([]);
  });

  it("từ khoá 2 ký tự chỉ tính trong chức danh", () => {
    expect(suggestFields({ titles: ["Nhân viên kho"], skills: ["AI"] }, fields)).toEqual([]);
    expect(suggestFields({ titles: ["AI Engineer"], skills: [] }, fields)).toEqual(["ai"]);
  });
});
