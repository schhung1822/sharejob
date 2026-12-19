import { describe, expect, it } from "vitest";
import {
  DEFAULT_REJECT_REASONS,
  REJECT_REASON_MAX,
  checkScreeningQuestion,
  findPersonalTopic,
  hiringDocsReady,
  hiringView,
  offerLabels,
  parseOfferInput,
  parseOfferStored,
  parseRejectReasons,
  parseScreening,
  responseStats,
  responseTimeLabel,
  sameOffer,
  serializeOffer,
} from "@/lib/hiring";
import { findPostingWarnings } from "@/lib/job-posting";
import { findForbiddenTopic } from "@/lib/survey";
import { settingSchemas } from "@/server/settings";

const NOW = new Date("2026-12-19T03:00:00.000Z"); // 10:00 ngày 19/12 giờ Việt Nam
const HOUR = 3_600_000;
const ago = (hours: number) => new Date(NOW.getTime() - hours * HOUR);

describe("hiringDocsReady", () => {
  it("cần cả Điều khoản và Chính sách bảo mật từ 1.7.0", () => {
    expect(hiringDocsReady({ termsVersion: "1.7.0", privacyVersion: "1.7.0" })).toBe(true);
    expect(hiringDocsReady({ termsVersion: "2.0.0", privacyVersion: "1.10.0" })).toBe(true);
    expect(hiringDocsReady({ termsVersion: "1.6.0", privacyVersion: "1.7.0" })).toBe(false);
    expect(hiringDocsReady({ termsVersion: "1.7.0", privacyVersion: "" })).toBe(false);
  });
});

describe("lý do từ chối", () => {
  it("mỗi dòng một lý do, bỏ dòng trống, dòng quá dài và dòng trùng", () => {
    const long = "a".repeat(REJECT_REASON_MAX + 1);
    expect(parseRejectReasons(`  Một \n\nHai\r\nMột\n${long}\n`)).toEqual(["Một", "Hai"]);
    expect(parseRejectReasons("")).toEqual([]);
  });

  it("bộ mặc định không đụng tới chủ đề nhạy cảm (tuổi, giới tính, sức khoẻ...)", () => {
    expect(DEFAULT_REJECT_REASONS.length).toBeGreaterThan(0);
    for (const reason of DEFAULT_REJECT_REASONS) {
      expect(findForbiddenTopic([reason]), reason).toBeNull();
      expect(reason.length).toBeLessThanOrEqual(REJECT_REASON_MAX);
    }
  });
});

describe("checkScreeningQuestion", () => {
  it("nhận câu hỏi về công việc", () => {
    expect(checkScreeningQuestion("Bạn đã dùng phần mềm kế toán MISA bao lâu?")).toBeNull();
    expect(checkScreeningQuestion("Bạn có thể đi làm từ ngày nào?")).toBeNull();
  });

  it.each([
    ["quá ngắn", "MISA"],
    ["quá dài", "a".repeat(201)],
    ["có đường dẫn", "Làm bài test tại https://example.com rồi trả lời nhé?"],
    ["hỏi số CCCD", "Số CCCD của bạn là 012345678901 đúng không?"],
    ["chủ đề nhạy cảm", "Tình trạng hôn nhân của bạn thế nào?"],
    ["hỏi giới tính", "Bạn có phải nam giới không?"],
    ["hỏi tuổi", "Bạn sinh năm bao nhiêu?"],
    ["hỏi hôn nhân", "Bạn đã lập gia đình chưa?"],
    ["thu tiền", "Bạn đồng ý đặt cọc 500.000đ trước khi phỏng vấn chứ?"],
  ])("từ chối câu hỏi %s", (_name, question) => {
    expect(checkScreeningQuestion(question)).toEqual(expect.any(String));
  });
});

describe("chủ đề cá nhân trong câu hỏi sàng lọc và lý do từ chối", () => {
  it.each([
    "Bạn quê ở đâu?",
    "Bạn theo đạo gì?",
    "Khi nào bạn định sinh con?",
    "Bạn có bệnh mãn tính không?",
    "Bạn có hình xăm không?",
    "Bạn từng đi tù chưa?",
  ])("chặn: %s", (question) => {
    expect(findPersonalTopic(question)).toEqual(expect.any(String));
  });

  it.each([
    "Bạn đi từ nhà đến chi nhánh mất bao lâu?",
    "Bạn đã từng đi tư vấn khách hàng tại nhà chưa?",
    "Bạn có theo đào tạo nội bộ 2 tuần được không?",
    "Bạn đã chăm sóc bệnh nhân sau mổ bao lâu?",
    "Bạn đã làm việc ở bệnh viện nào?",
    "Bạn có chứng chỉ đỡ sinh không?",
  ])("không chặn nhầm: %s", (question) => {
    expect(findPersonalTopic(question), question).toBeNull();
  });

  it("Admin không lưu được lý do từ chối nhắc tới chủ đề cá nhân", () => {
    const save = (rejectReasons: string) => settingSchemas.jobs.safeParse({ rejectReasons });
    expect(save("Kỹ năng chưa phù hợp\nĐộ tuổi trên 30 chưa phù hợp").success).toBe(false);
    expect(save("Chúng tôi chỉ tuyển nam cho vị trí này").success).toBe(false);
    expect(save("Kỹ năng chưa phù hợp").success).toBe(true);
  });
});

describe("parseScreening", () => {
  it("đọc cặp câu hỏi và câu trả lời, dữ liệu hỏng thì trả rỗng", () => {
    expect(parseScreening(JSON.stringify([{ question: "Hỏi?", answer: "Đáp" }]))).toEqual([
      { question: "Hỏi?", answer: "Đáp" },
    ]);
    for (const bad of [null, "", "không phải json", "{}", JSON.stringify([{ question: 1 }])])
      expect(parseScreening(bad)).toEqual([]);
  });
});

describe("đề nghị làm việc", () => {
  it("cả hai ô trống thì không có đề nghị", () => {
    expect(parseOfferInput("", "", null, NOW)).toEqual({ offer: null, errors: {} });
  });

  it("nhận số có dấu phẩy, đơn vị triệu đồng", () => {
    const { offer, errors } = parseOfferInput("18,5", "2027-01-04", null, NOW);
    expect(errors).toEqual({});
    expect(offer).toEqual({ salary: 18.5, startDate: "2027-01-04" });
  });

  it.each(["0", "-3", "1001", "rất cao", "18.500.000"])("từ chối mức lương %s", (salary) => {
    expect(parseOfferInput(salary, "", null, NOW).errors.offerSalary).toEqual(expect.any(String));
  });

  it("từ chối ngày sai dạng, quá xa; ngày đã lưu thì giữ được dù đã qua lâu", () => {
    for (const date of ["04/01/2027", "2026-02-31", "2020-01-01", "2030-01-01"])
      expect(parseOfferInput("", date, null, NOW).errors.offerStartDate, date).toEqual(expect.any(String));
    const stored = { salary: null, startDate: "2025-01-02" };
    expect(parseOfferInput("", "2025-01-02", stored, NOW)).toEqual({ offer: stored, errors: {} });
  });

  it("lưu rồi đọc lại được; so sánh hai đề nghị", () => {
    const offer = { salary: 20, startDate: null };
    expect(parseOfferStored(serializeOffer(offer))).toEqual(offer);
    expect(serializeOffer(null)).toBeNull();
    expect(parseOfferStored("hỏng")).toBeNull();
    expect(sameOffer(offer, { salary: 20, startDate: null })).toBe(true);
    expect(sameOffer(offer, null)).toBe(false);
    expect(sameOffer(null, null)).toBe(true);
  });

  it("nhãn tiếng Việt và giá trị cho form", () => {
    expect(offerLabels(null)).toEqual({ salary: null, startDate: null });
    const view = hiringView({ offer: { salary: 18.5, startDate: "2027-01-04" }, rejectReason: null });
    expect(view.offerSalary).toBe("18,5");
    expect(view.offerSalaryLabel).toContain("18,5");
    expect(view.offerStartLabel).toBe("04/01/2027");
    expect(view.rejectReason).toBe("");
    expect(view.screening).toEqual([]);
  });
});

describe("responseStats", () => {
  const rows = (...list: [created: number, responded: number | null][]) =>
    list.map(([c, r]) => ({ createdAt: ago(c), firstResponseAt: r === null ? null : ago(r) }));

  it("hồ sơ mới nộp chưa quá 48 giờ và chưa được trả lời thì chưa tính", () => {
    // Hồ sơ nộp 20 giờ trước dù đã trả lời cũng chưa tính: trả lời nhanh không đẩy tỉ lệ lên trước hạn
    const stats = responseStats(rows([10, null], [20, 5], [100, null], [100, 90], [120, 100]), NOW, {
      graceHours: 48,
      min: 3,
    });
    expect(stats).toMatchObject({ total: 3, responded: 2 });
    expect(stats?.rate).toBeCloseTo(2 / 3);
    expect(stats?.medianHours).toBe(15); // trung vị của 10 giờ và 20 giờ
  });

  it("ít hơn số hồ sơ tối thiểu thì không có số liệu", () => {
    expect(responseStats(rows([100, 90]), NOW, { graceHours: 48, min: 5 })).toBeNull();
    expect(responseStats([], NOW, { graceHours: 48, min: 0 })).toBeNull();
  });

  it("chưa trả lời hồ sơ nào: 0% và không có thời gian", () => {
    const stats = responseStats(rows([100, null], [200, null]), NOW, { graceHours: 48, min: 1 });
    expect(stats).toMatchObject({ rate: 0, medianHours: null });
  });

  it("thời gian phản hồi ghi theo ngày, làm tròn lên, ít nhất 1 ngày", () => {
    expect(responseTimeLabel(0.4)).toBe("trong 1 ngày");
    expect(responseTimeLabel(72)).toBe("trong 3 ngày");
    expect(responseTimeLabel(73)).toBe("trong 4 ngày");
  });
});

describe("cảnh báo lệch cấp bậc, lương, kinh nghiệm", () => {
  const posting = { title: "Kế toán", description: "", requirements: "", benefits: "" };
  const keys = (patch: Record<string, unknown>, t?: Parameters<typeof findPostingWarnings>[1]) =>
    findPostingWarnings({ ...posting, ...patch }, t).map((w) => w.key);

  it("tin không nêu số năm kinh nghiệm thì không cảnh báo theo kinh nghiệm", () => {
    expect(keys({ level: "senior" })).not.toContain("experience-level");
  });

  it("ngưỡng lấy từ cài đặt", () => {
    const strict = { seniorMinSalary: 8, internMaxSalary: 20, entryMaxExperience: 1, seniorMinExperience: 3 };
    const base = findPostingWarnings({ ...posting, level: "senior", experienceYears: 2 } as never, strict);
    expect(base.map((w) => w.key)).toContain("experience-level");
    const loose = findPostingWarnings({ ...posting, level: "senior", experienceYears: 2 } as never, {
      ...strict,
      seniorMinExperience: 1,
    });
    expect(loose.map((w) => w.key)).not.toContain("experience-level");
    expect(keys({})).toEqual([]);
  });
});
