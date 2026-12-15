import { describe, expect, it } from "vitest";
import { ACCOUNT_ROLES, roleForPath } from "@/lib/account-role";
import {
  SURVEY_CONSENT_LABEL,
  SURVEY_LIMITS,
  SURVEY_NOTICE,
  SURVEY_PATH,
  experienceOptions,
  findForbiddenTopic,
  maskTallies,
  missingRequired,
  optionValueFrom,
  parseStoredChoices,
  parseStoredOptions,
  preferencesFrom,
  prefillAnswers,
  questionKeyFrom,
  salaryOptions,
  surveyFingerprint,
  surveyQuestionInputSchema,
  tallyResponses,
  validateAnswers,
  withOptionValues,
  type SurveyQuestionView,
} from "@/lib/survey";
import { EXPERIENCE_BUCKETS, SALARY_BUCKETS } from "@/lib/jobboard";
import { DEFAULT_SURVEYS } from "@/server/survey/defaults";

const opts = (...labels: string[]) => labels.map((label) => ({ value: label.toLowerCase(), label }));
const single = (over: Partial<SurveyQuestionView> = {}): SurveyQuestionView => ({
  id: "q1",
  key: "stage",
  label: "Bạn đang ở giai đoạn nào?",
  hint: null,
  kind: "SINGLE",
  required: true,
  maxSelect: null,
  source: "CUSTOM",
  options: opts("A", "B", "C"),
  ...over,
});
const multi = (over: Partial<SurveyQuestionView> = {}) =>
  single({ key: "fields", kind: "MULTI", maxSelect: 2, options: opts("x", "y", "z"), ...over });
const url = (over: Partial<SurveyQuestionView> = {}) =>
  single({ key: "link", kind: "URL", required: false, options: [], ...over });

describe("kiểm tra câu hỏi do admin nhập", () => {
  const base = {
    label: "Bạn muốn làm ngành nào?",
    kind: "SINGLE" as const,
    required: false,
    source: "CUSTOM" as const,
    options: [{ label: "A" }, { label: "B" }],
    enabled: true,
  };

  it("nhận câu hỏi hợp lệ", () => {
    expect(surveyQuestionInputSchema.safeParse(base).success).toBe(true);
  });

  it("cần ít nhất 2 đáp án khi tự nhập, và không trùng chữ (không phân biệt dấu, hoa thường)", () => {
    expect(surveyQuestionInputSchema.safeParse({ ...base, options: [{ label: "A" }] }).success).toBe(false);
    const dup = surveyQuestionInputSchema.safeParse({ ...base, options: [{ label: "Hà Nội" }, { label: "ha noi" }] });
    expect(dup.success).toBe(false);
    if (!dup.success) expect(dup.error.issues[0]?.path).toEqual(["options", 1, "label"]);
  });

  it("câu chọn nhiều phải có số đáp án tối đa trong giới hạn", () => {
    expect(surveyQuestionInputSchema.safeParse({ ...base, kind: "MULTI" }).success).toBe(false);
    expect(surveyQuestionInputSchema.safeParse({ ...base, kind: "MULTI", maxSelect: 3 }).success).toBe(true);
    expect(
      surveyQuestionInputSchema.safeParse({ ...base, kind: "MULTI", maxSelect: SURVEY_LIMITS.selectMax + 1 }).success,
    ).toBe(false);
  });

  it("đáp án lấy từ danh mục thì không cần tự nhập; ô đường dẫn không có đáp án", () => {
    expect(surveyQuestionInputSchema.safeParse({ ...base, source: "FIELDS", options: [] }).success).toBe(true);
    expect(surveyQuestionInputSchema.safeParse({ ...base, kind: "URL", options: [] }).success).toBe(true);
    expect(surveyQuestionInputSchema.safeParse({ ...base, kind: "URL", source: "FIELDS", options: [] }).success).toBe(
      false,
    );
  });

  it("từ chối hai đáp án trùng giá trị và giá trị sai dạng", () => {
    expect(
      surveyQuestionInputSchema.safeParse({
        ...base,
        options: [
          { value: "a", label: "A" },
          { value: "a", label: "B" },
        ],
      }).success,
    ).toBe(false);
    expect(
      surveyQuestionInputSchema.safeParse({ ...base, options: [{ value: "A B", label: "A" }, { label: "B" }] }).success,
    ).toBe(false);
  });
});

describe("khoá câu hỏi và giá trị đáp án", () => {
  it("sinh khoá không dấu, không trùng", () => {
    expect(questionKeyFrom("Bạn ở đâu?", new Set())).toBe("ban-o-dau");
    expect(questionKeyFrom("Bạn ở đâu?", new Set(["ban-o-dau"]))).toBe("ban-o-dau-2");
    expect(questionKeyFrom("???", new Set())).toBe("cau-hoi");
  });

  it("đáp án cũ giữ giá trị, đáp án mới sinh từ chữ và không trùng", () => {
    const out = withOptionValues([
      { value: "cu", label: "Đổi chữ" },
      { label: "Khác" },
      { label: "Khác" },
      { label: "Cu" },
    ]);
    expect(out.map((o) => o.value)).toEqual(["cu", "khac", "khac-2", "cu-2"]);
    expect(out[0]?.label).toBe("Đổi chữ");
    expect(optionValueFrom("Ứng viên không đến phỏng vấn hoặc không đi làm", new Set()).length).toBeLessThanOrEqual(40);
  });

  it("đọc cột JSON sai dạng thì bỏ phần tử hỏng thay vì lỗi", () => {
    expect(parseStoredOptions([{ value: "a", label: "A" }, { value: 1 }, null, "x"])).toEqual([
      { value: "a", label: "A" },
    ]);
    expect(parseStoredOptions("không phải mảng")).toEqual([]);
    expect(parseStoredChoices({ a: "x", b: ["y"], c: 3, d: [1] })).toEqual({ a: "x", b: ["y"] });
    expect(parseStoredChoices(null)).toEqual({});
  });
});

describe("kiểm tra câu trả lời", () => {
  it("câu có dấu * để trống thì báo lỗi, câu không bắt buộc thì bỏ qua được", () => {
    const qs = [single(), multi({ required: false })];
    const r = validateAnswers(qs, {});
    expect(Object.keys(r.errors)).toEqual(["stage"]);
    expect(validateAnswers(qs, { stage: "a" }).errors).toEqual({});
  });

  it("chỉ nhận đáp án có trong danh sách hiện tại, bỏ khoá lạ", () => {
    const qs = [single()];
    expect(validateAnswers(qs, { stage: "khong-co" }).errors.stage).toMatch(/không còn/);
    const ok = validateAnswers(qs, { stage: "b", hack: "x" });
    expect(ok.choices).toEqual({ stage: "b" });
    // kiểu sai (mảng cho câu chọn một) coi như chưa trả lời
    expect(validateAnswers(qs, { stage: ["a"] }).errors.stage).toBeDefined();
  });

  it("câu chọn nhiều: bỏ trùng, chặn quá số tối đa, chặn đáp án lạ", () => {
    const q = [multi()];
    expect(validateAnswers(q, { fields: ["x", "x", "y"] }).choices).toEqual({ fields: ["x", "y"] });
    expect(validateAnswers(q, { fields: ["x", "y", "z"] }).errors.fields).toMatch(/tối đa 2/);
    expect(validateAnswers(q, { fields: ["x", "lạ"] }).errors.fields).toBeDefined();
    // giới hạn của câu hỏi không vượt trần hệ thống
    const big = multi({
      maxSelect: 99,
      options: Array.from({ length: 15 }, (_, i) => ({ value: `o${i}`, label: `O${i}` })),
    });
    expect(validateAnswers([big], { fields: big.options.map((o) => o.value) }).errors.fields).toMatch(/tối đa 10/);
  });

  it("đường dẫn: tự thêm https, chặn giao thức lạ, mật khẩu, số giấy tờ và quá dài", () => {
    const q = [url()];
    expect(validateAnswers(q, { link: "linkedin.com/in/ten-ban" }).links).toEqual({
      link: "https://linkedin.com/in/ten-ban",
    });
    for (const bad of [
      "javascript:alert(1)",
      "ftp://x.com/a",
      "https://user:pw@x.com",
      "khong-co-cham",
      "https://x.com/cccd 012345678901",
    ]) {
      expect(validateAnswers(q, { link: bad }).errors.link, bad).toBeDefined();
    }
    expect(validateAnswers(q, { link: `https://x.com/${"a".repeat(SURVEY_LIMITS.url)}` }).errors.link).toMatch(
      /tối đa/,
    );
    expect(validateAnswers(q, { link: "  " }).errors).toEqual({});
    // câu URL không bắt buộc thì không đưa vào choices
    expect(validateAnswers(q, { link: "linkedin.com/in/a" }).choices).toEqual({});
  });
});

describe("điền sẵn và câu bắt buộc còn thiếu", () => {
  it("bỏ đáp án đã gỡ khi nạp lại form", () => {
    const qs = [single(), multi(), url()];
    expect(prefillAnswers(qs, { stage: "da-go", fields: ["x", "da-go"] }, { link: "https://a.com/" })).toEqual({
      fields: ["x"],
      link: "https://a.com/",
    });
  });

  it("liệt kê câu bắt buộc chưa có đáp án", () => {
    const qs = [single(), multi({ required: true }), url({ required: true })];
    expect(missingRequired(qs, { stage: "a" }, {})).toEqual(["fields", "link"]);
    expect(missingRequired(qs, { stage: "a", fields: ["x"] }, { link: "https://a.com/" })).toEqual([]);
  });
});

describe("tiêu chí tìm việc từ câu trả lời", () => {
  it("nhận biết theo nguồn đáp án, không theo khoá hay chữ của câu hỏi", () => {
    const qs = [
      multi({ key: "nganh-nao", source: "FIELDS", options: opts("it", "sales") }),
      multi({ key: "o-dau", source: "PROVINCES", options: opts("ha-noi", "da-nang") }),
      single({ key: "nam", source: "EXPERIENCE", options: experienceOptions() }),
      single({ key: "tien", source: "SALARY", options: salaryOptions() }),
      single({ key: "stage" }),
    ];
    expect(
      preferencesFrom(qs, {
        "nganh-nao": ["it", "sales", "da-go"],
        "o-dau": ["ha-noi"],
        nam: "1-2",
        tien: "15-25",
        stage: "a",
      }),
    ).toEqual({ fields: ["it", "sales"], provinces: ["ha-noi"], experience: "1-2", salary: "15-25" });
    expect(preferencesFrom(qs, {})).toEqual({ fields: [], provinces: [] });
  });

  it("mức kinh nghiệm và lương dùng đúng khoá của bộ lọc việc làm", () => {
    expect(experienceOptions().map((o) => o.value)).toEqual(EXPERIENCE_BUCKETS.map((b) => b.key));
    expect(salaryOptions().map((o) => o.value)).toEqual(SALARY_BUCKETS.map((b) => b.key));
  });
});

describe("đường dẫn hồ sơ nghề nghiệp chặt hơn", () => {
  const q = [url()];
  it("bỏ tham số và phần sau # để không lưu kèm mã truy cập", () => {
    expect(validateAnswers(q, { link: "https://linkedin.com/in/ban?token=abc#phan" }).links).toEqual({
      link: "https://linkedin.com/in/ban",
    });
  });

  it("chặn địa chỉ IP, máy nội bộ và đường dẫn tới tệp lưu trữ", () => {
    for (const bad of [
      "http://192.168.1.10/cv",
      "https://127.0.0.1/",
      "http://[::1]/",
      "https://may-chu.local/cv",
      "https://drive.google.com/file/d/abc/view",
      "https://www.dropbox.com/s/abc/cv.pdf",
      "https://docs.google.com/document/d/abc",
      "https://onedrive.live.com/?id=abc",
    ]) {
      expect(validateAnswers(q, { link: bad }).errors.link, bad).toBeDefined();
    }
    // trang hồ sơ công khai bình thường vẫn qua
    expect(validateAnswers(q, { link: "topcv.vn/cv/ten-ban" }).errors).toEqual({});
  });
});

describe("chủ đề không được hỏi", () => {
  it("nhận ra câu hỏi về sức khoẻ, giới tính, hôn nhân, tuổi, tiền án, ngân hàng, giấy tờ", () => {
    for (const text of [
      "Tình trạng sức khoẻ của bạn?",
      "Giới tính",
      "Bạn đã kết hôn chưa?",
      "Bạn bao nhiêu tuổi?",
      "Bạn có tiền án không?",
      "Số tài khoản ngân hàng của bạn",
      "Số CCCD",
      "Chiều cao và cân nặng",
      "Quê quán ở đâu?",
    ])
      expect(findForbiddenTopic([text]), text).not.toBeNull();
  });

  it("câu hỏi bình thường và chữ trùng của ngành nghề không bị chặn", () => {
    for (const text of [
      "Bạn muốn làm ngành nào?",
      "Ngân hàng, Tài chính",
      "Y tế - Chăm sóc sức khoẻ",
      "Công ty có bao nhiêu người?",
      "Mức lương mong muốn?",
      undefined,
      null,
    ])
      expect(findForbiddenTopic([text]), String(text)).toBeNull();
  });

  it("bộ câu hỏi mặc định không vi phạm chính các quy tắc này", () => {
    for (const role of ACCOUNT_ROLES)
      for (const d of DEFAULT_SURVEYS[role])
        expect(findForbiddenTopic([d.label, d.hint]), `${role}/${d.key}`).toBeNull();
  });
});

describe("bằng chứng đồng ý: dấu vân tay nội dung form", () => {
  it("đổi lời giải thích, câu đồng ý, nhãn, đáp án hay bắt buộc thì đổi dấu vân tay", () => {
    const base = surveyFingerprint("CANDIDATE", [single()]);
    expect(surveyFingerprint("CANDIDATE", [single()])).toBe(base);
    expect(surveyFingerprint("EMPLOYER", [single()])).not.toBe(base);
    expect(surveyFingerprint("CANDIDATE", [single({ label: "Bạn đang ở giai đoạn nào vậy?" })])).not.toBe(base);
    expect(surveyFingerprint("CANDIDATE", [single({ required: false })])).not.toBe(base);
    expect(surveyFingerprint("CANDIDATE", [single({ options: opts("A", "B") })])).not.toBe(base);
    expect(surveyFingerprint("CANDIDATE", [single(), multi()])).not.toBe(base);
    expect(surveyFingerprint("CANDIDATE", [])).toContain(SURVEY_CONSENT_LABEL);
    expect(surveyFingerprint("CANDIDATE", [])).toContain(SURVEY_NOTICE.CANDIDATE);
  });

  it("không phụ thuộc khoảng trắng thừa và thứ tự lấy ra", () => {
    const a = surveyFingerprint("CANDIDATE", [single({ label: "Bạn  đang ở \n giai đoạn nào?" })]);
    expect(a).toBe(surveyFingerprint("CANDIDATE", [single({ label: "Bạn đang ở giai đoạn nào?" })]));
  });

  it("đáp án lấy từ danh mục chỉ ghi nguồn: thêm một ngành vào danh mục không làm đổi bằng chứng", () => {
    const withCatalog = (n: number) =>
      multi({
        source: "FIELDS",
        options: Array.from({ length: n }, (_, i) => ({ value: `f${i}`, label: `F${i}` })),
      });
    expect(surveyFingerprint("CANDIDATE", [withCatalog(3)])).toBe(surveyFingerprint("CANDIDATE", [withCatalog(5)]));
  });

  it("lời giải thích mỗi vai trò nêu đủ cam kết và không mâu thuẫn với câu có dấu *", () => {
    for (const role of ACCOUNT_ROLES) {
      const n = SURVEY_NOTICE[role];
      expect(n).toMatch(/không gửi cho AI/);
      expect(n).toMatch(/nhà tuyển dụng/);
      expect(n).toMatch(/Để sau/);
      expect(n).not.toMatch(/không có câu nào bắt buộc/i);
    }
    expect(SURVEY_NOTICE.COLLABORATOR).toMatch(/đường dẫn/);
    expect(SURVEY_NOTICE.EMPLOYER).toMatch(/sắp ra mắt/);
    expect(SURVEY_CONSENT_LABEL).toMatch(/đồng ý/);
  });
});

describe("ẩn số liệu nhóm nhỏ", () => {
  const tallies = () =>
    tallyResponses([single()], [{ stage: "a" }, { stage: "a" }, { stage: "a" }, { stage: "b" }, { stage: "b" }]);

  it("dưới ngưỡng thì ẩn mọi con số của vai trò", () => {
    const m = maskTallies(tallies(), 4, 5);
    expect(m[0]?.answered).toBeNull();
    expect(m[0]?.rows.every((r) => r.count === null)).toBe(true);
  });

  it("đủ ngưỡng thì hiện, nhưng đáp án có ít hơn k người chọn (khác 0) vẫn bị ẩn", () => {
    const m = maskTallies(tallies(), 5, 3);
    expect(m[0]?.answered).toBe(5);
    expect(m[0]?.rows.map((r) => [r.value, r.count])).toEqual([
      ["a", 3],
      ["b", null],
      ["c", 0],
    ]);
  });

  it("câu chỉ có 1-2 người trả lời thì ẩn số người trả lời của câu đó", () => {
    const t = tallyResponses([single(), multi()], [{ stage: "a" }, { stage: "a" }, { stage: "a", fields: ["x"] }]);
    const m = maskTallies(t, 3, 3);
    expect(m[0]?.answered).toBe(3);
    expect(m[1]?.answered).toBeNull();
  });
});

describe("thống kê kết quả", () => {
  it("đếm theo đáp án, tính cả đáp án đã gỡ, số người trả lời tính một lần cho mỗi người", () => {
    const qs = [single(), multi()];
    const t = tallyResponses(qs, [
      { stage: "a", fields: ["x", "y"] },
      { stage: "a", fields: ["y"] },
      { stage: "gone" },
      {},
    ]);
    expect(t[0]).toMatchObject({ key: "stage", answered: 3 });
    expect(t[0]?.rows).toEqual([
      { value: "a", label: "A", count: 2, removed: false },
      { value: "b", label: "B", count: 0, removed: false },
      { value: "c", label: "C", count: 0, removed: false },
      { value: "gone", label: "gone", count: 1, removed: true },
    ]);
    expect(t[1]).toMatchObject({ answered: 2 });
    expect(t[1]?.rows.find((r) => r.value === "y")?.count).toBe(2);
  });

  it("câu đường dẫn không được thống kê giá trị", () => {
    expect(tallyResponses([url()], [{}])[0]).toMatchObject({ answered: 0, rows: [] });
  });
});

describe("bộ câu hỏi mặc định", () => {
  const SENSITIVE = /giới tính|hôn nhân|quê quán|sức khoẻ|sức khỏe|tôn giáo|dân tộc|cccd|cmnd|hộ chiếu|lương hiện tại/i;

  it("mỗi vai trò có câu hỏi, khoá không trùng, câu hỏi hợp lệ theo schema", () => {
    for (const role of ACCOUNT_ROLES) {
      const list = DEFAULT_SURVEYS[role];
      expect(list.length, role).toBeGreaterThan(0);
      expect(list.length).toBeLessThanOrEqual(SURVEY_LIMITS.questionsPerRole);
      expect(new Set(list.map((q) => q.key)).size, role).toBe(list.length);
      for (const q of list) {
        const parsed = surveyQuestionInputSchema.safeParse({
          label: q.label,
          hint: q.hint,
          kind: q.kind,
          required: q.required ?? false,
          maxSelect: q.maxSelect ?? null,
          source: q.source ?? "CUSTOM",
          options: (q.options ?? []).map((label) => ({ label })),
          enabled: true,
        });
        expect(parsed.success, `${role}.${q.key}`).toBe(true);
        expect(q.key).toMatch(/^[a-z0-9][a-z0-9-]*$/);
        expect(`${q.label} ${q.hint ?? ""} ${(q.options ?? []).join(" ")}`).not.toMatch(SENSITIVE);
        // giá trị đáp án sinh ra phải khác nhau
        const values = withOptionValues((q.options ?? []).map((label) => ({ label }))).map((o) => o.value);
        expect(new Set(values).size).toBe(values.length);
      }
    }
  });

  it("ứng viên có đủ câu ngành, nơi làm, kinh nghiệm, lương lấy từ danh mục để gợi ý việc", () => {
    const sources = DEFAULT_SURVEYS.CANDIDATE.map((q) => q.source);
    for (const s of ["FIELDS", "PROVINCES", "EXPERIENCE", "SALARY"]) expect(sources).toContain(s);
  });

  it("câu hỏi tuyển dụng không hỏi quá 3 ngành, cộng tác viên có ô đường dẫn không bắt buộc", () => {
    expect(DEFAULT_SURVEYS.EMPLOYER.find((q) => q.key === "fields")?.maxSelect).toBe(3);
    const link = DEFAULT_SURVEYS.COLLABORATOR.find((q) => q.kind === "URL");
    expect(link?.required ?? false).toBe(false);
  });

  it("dịch vụ chưa mở được ghi rõ là sắp ra mắt", () => {
    const services = DEFAULT_SURVEYS.EMPLOYER.find((q) => q.key === "services");
    expect(services?.options?.filter((o) => /trả phí|số lượng lớn/.test(o)).every((o) => /sắp ra mắt/.test(o))).toBe(
      true,
    );
  });
});

describe("đường dẫn trang khảo sát", () => {
  it("nằm trong đúng khu của vai trò", () => {
    for (const role of ACCOUNT_ROLES) expect(roleForPath(SURVEY_PATH[role]), role).toBe(role);
  });
});
