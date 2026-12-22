import { describe, expect, it } from "vitest";
import { encrypt } from "@/lib/crypto";
import { jobPostingJsonLd, jobToJdText, jsonForScript } from "@/lib/job-export";
import { safeResumePath } from "@/lib/resume-path";
import { blocksToLines } from "@/lib/rich-text";
import {
  EMPTY_POSTING_FORM,
  checkDescription,
  descriptionLength,
  findPostingWarnings,
  jobPostingInputSchema,
  normalizeTaxCode,
  parseCoordinates,
  parsePostingInput,
  splitLines,
  splitSkills,
} from "@/lib/job-posting";
import { toSummary } from "@/server/jobboard/query";
import { postingToForm, postingToJob, type PostingRow } from "@/server/jobposting/map";

const valid = {
  ...EMPTY_POSTING_FORM,
  companyName: "Công ty Ví Dụ",
  companyWebsite: "https://vidu.vn",
  title: "Nhân viên kinh doanh",
  headcount: "2",
  salaryMin: "12",
  salaryMax: "18",
  fieldSlug: "sales",
  provinceSlugs: ["ha-noi"],
  // Mọi tin nhận hồ sơ qua sharejob.vn: đủ cam kết, mã số thuế và tên pháp lý
  receiverDuty: true,
  taxCode: "0101234567",
  legalName: "Công ty TNHH Ví Dụ",
  confirmed: true,
  publicConsent: true,
};

const errorsOf = (input: unknown) => {
  const r = jobPostingInputSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};

describe("form đăng tin", () => {
  it("nhận tin chỉ có thông tin chính, đổi chuỗi số thành số", () => {
    const v = jobPostingInputSchema.parse(valid);
    expect(v.headcount).toBe(2);
    expect(v.salaryMin).toBe(12);
    expect(v.requirements).toBe("");
  });

  it("nhận số lẻ viết kiểu Việt Nam", () => {
    expect(jobPostingInputSchema.parse({ ...valid, salaryMin: "7,5" }).salaryMin).toBe(7.5);
  });

  it("không còn email hay đường dẫn nhận hồ sơ riêng: dữ liệu gửi lên có các trường đó cũng bị bỏ qua", () => {
    const parsed = jobPostingInputSchema.parse({
      ...valid,
      applyEmail: "ai-do@vidu.vn",
      applyUrl: "https://vidu.vn/nop",
    });
    expect(parsed).not.toHaveProperty("applyEmail");
    expect(parsed).not.toHaveProperty("applyUrl");
    expect(parsed).not.toHaveProperty("acceptApplications");
    expect(errorsOf(valid)).toEqual([]);
  });

  it("bắt buộc cam kết xử lý hồ sơ ứng viên (mọi tin đều nhận hồ sơ qua sharejob.vn)", () => {
    expect(EMPTY_POSTING_FORM.receiverDuty).toBe(false);
    expect(errorsOf({ ...valid, receiverDuty: false })).toContain("receiverDuty");
    expect(errorsOf({ ...valid, receiverDuty: undefined })).toContain("receiverDuty");
    expect(errorsOf(valid)).toEqual([]);
  });

  it("bắt buộc khai mã số thuế doanh nghiệp (10 hoặc 13 số) và tên pháp lý", () => {
    expect(errorsOf({ ...valid, taxCode: "", legalName: "" })).toEqual(["taxCode", "legalName"]);
    expect(errorsOf({ ...valid, taxCode: "0101234567", legalName: "Cty" })).toContain("legalName");
    for (const ok of ["0101234567", "0101234567-001", "0101 234 567", "0101234567 001"])
      expect(errorsOf({ ...valid, taxCode: ok })).toEqual([]);
    // Mã số thuế cá nhân trùng số CCCD (12 số) và các giá trị lạ đều bị từ chối
    for (const bad of ["012345678901", "123", "abc0101234567", "0101234567-0011", "01012345678"])
      expect(errorsOf({ ...valid, taxCode: bad })).toContain("taxCode");
  });

  it("normalizeTaxCode chuẩn hoá về 10 số hoặc 10 số-3 số", () => {
    expect(normalizeTaxCode("0101234567")).toBe("0101234567");
    expect(normalizeTaxCode(" 0101 234 567 - 001 ")).toBe("0101234567-001");
    expect(normalizeTaxCode("0101.234.567")).toBe("0101234567");
    expect(normalizeTaxCode("012345678901")).toBeNull();
    expect(normalizeTaxCode("")).toBeNull();
  });

  it("form sửa tin điền sẵn mã số thuế và tên pháp lý đã khai", () => {
    const form = postingToForm(
      row({ employer: { slug: "x", name: "X", taxCode: "0101234567", legalName: "Công ty X", verifiedAt: null } }),
    );
    expect(form.taxCode).toBe("0101234567");
    expect(form.legalName).toBe("Công ty X");
    expect(postingToForm(row()).taxCode).toBe("");
  });

  it("tin nhận hồ sơ qua sharejob.vn chỉ hiện nút ứng tuyển khi doanh nghiệp đã xác minh", () => {
    const catalog2 = catalog;
    const verified = { slug: "x", name: "X", taxCode: "0101234567", legalName: "Công ty X", verifiedAt: new Date() };
    expect(postingToJob(row({ acceptApplications: true, employer: verified }), catalog2)?.acceptApplications).toBe(
      true,
    );
    expect(
      postingToJob(row({ acceptApplications: true, employer: { ...verified, verifiedAt: null } }), catalog2)
        ?.acceptApplications,
    ).toBe(false);
    expect(postingToJob(row({ acceptApplications: false, employer: verified }), catalog2)?.acceptApplications).toBe(
      false,
    );
  });

  it("form sửa tin không tích sẵn cam kết: mỗi lần gửi phải xác nhận lại", () => {
    expect(postingToForm(row({ acceptApplications: true })).receiverDuty).toBe(false);
  });

  it("cần mức lương hoặc chọn Thoả thuận; mức thấp không vượt mức cao", () => {
    expect(errorsOf({ ...valid, salaryMin: "", salaryMax: "" })).toContain("salaryMin");
    expect(errorsOf({ ...valid, salaryMin: "", salaryMax: "", negotiable: true })).toEqual([]);
    expect(errorsOf({ ...valid, salaryMin: "20", salaryMax: "10" })).toContain("salaryMax");
  });

  it("chỉ nhận đường dẫn http(s) - chặn javascript:", () => {
    expect(errorsOf({ ...valid, companyWebsite: "javascript:alert(1)" })).toContain("companyWebsite");
    expect(errorsOf({ ...valid, sourceUrl: "data:text/html,x" })).toContain("sourceUrl");
  });

  it("phải tích ô xác nhận", () => {
    expect(errorsOf({ ...valid, confirmed: false })).toContain("confirmed");
    expect(errorsOf({ ...valid, publicConsent: false })).toContain("publicConsent");
  });

  it("tách dòng và kỹ năng", () => {
    expect(splitLines("- Một\n\n• Hai\n1. Ba\n- Một")).toEqual(["Một", "Hai", "Ba"]);
    expect(splitSkills("Excel, đàm phán; Excel")).toEqual(["Excel", "đàm phán"]);
  });
});

describe("cảnh báo nội dung tin", () => {
  const keys = (requirements: string) =>
    findPostingWarnings({ title: "Nhân viên", requirements, description: "", benefits: "" }).map((w) => w.key);

  it.each([
    ["Chỉ tuyển nam, chịu được áp lực", "gender"],
    ["Giới tính: Nữ", "gender"],
    ["Độ tuổi từ 22 đến 30", "age"],
    ["Ứng viên dưới 35 tuổi", "age"],
    ["Có hộ khẩu Hà Nội", "hometown"],
    ["Ngoại hình ưa nhìn", "appearance"],
    ["Ưu tiên người chưa lập gia đình", "family"],
    ["Ứng viên đặt cọc 500.000đ khi nhận việc", "fee"],
  ])("cảnh báo: %s", (text, key) => {
    expect(keys(text)).toContain(key);
  });

  it.each([
    "Tuyển nam/nữ, có 2 năm kinh nghiệm",
    "Tuyển nam hoặc nữ",
    "Am hiểu thị trường miền Nam và Việt Nam",
    "Đủ 18 tuổi trở lên",
    "Có 5 năm kinh nghiệm quản lý đội 20 người",
  ])("không cảnh báo nhầm: %s", (text) => {
    expect(keys(text)).toEqual([]);
  });

  it.each([
    "Gửi CV về tuyen.dung@vidu.vn",
    "Gọi 0912 345 678 để hẹn",
    "Liên hệ chị Lan phòng nhân sự",
    "Email: lan (at) vidu.com",
  ])("nhắc khi nội dung tin có thông tin liên hệ: %s", (text) => {
    expect(keys(text)).toContain("contact");
  });

  it.each([
    ["Chỉ tuyển **nam**, chịu được áp lực", "gender"],
    ["Độ tuổi từ **22** đến 30", "age"],
    ["- Ngoại hình *ưa nhìn*", "appearance"],
    ["### Lưu ý\n\n- Ứng viên đặt **cọc** 500.000đ khi nhận việc", "fee"],
  ])("cảnh báo kể cả khi chữ được in đậm hay nghiêng: %s", (text, key) => {
    expect(keys(text)).toContain(key);
  });

  it("nhắc khi lương lệch với cấp bậc", () => {
    const warn = findPostingWarnings({
      title: "Trưởng phòng",
      requirements: "",
      description: "",
      benefits: "",
      level: "manager",
      salaryMax: 5,
    });
    expect(warn.map((w) => w.key)).toContain("salary-low");
  });
});

describe("toạ độ người duyệt nhập", () => {
  it("nhận toạ độ trong Việt Nam, để trống thì không có", () => {
    expect(parseCoordinates("21.0285, 105.8542")).toEqual({ lat: 21.0285, lng: 105.8542 });
    expect(parseCoordinates("  ")).toBeNull();
  });
  it("từ chối chuỗi sai hoặc ngoài Việt Nam", () => {
    expect(parseCoordinates("Hà Nội")).toBeUndefined();
    expect(parseCoordinates("48.85, 2.35")).toBeUndefined();
  });
});

const catalog = {
  provinces: [{ slug: "ha-noi", name: "Hà Nội", region: "NORTH" as const, isRemote: false }],
  fields: [{ slug: "sales", name: "Kinh doanh" }],
};

const row = (patch: Partial<PostingRow> = {}): PostingRow => ({
  screeningQuestions: [],
  aiAssisted: false,
  id: "p1",
  employerId: "e1",
  employer: { slug: "cong-ty-vi-du", name: "Công ty Ví Dụ", taxCode: null, legalName: null, verifiedAt: null },
  slug: "nhan-vien-kinh-doanh-abc",
  status: "PUBLISHED",
  title: "Nhân viên kinh doanh",
  companyWebsite: "https://vidu.vn",
  headcount: 2,
  salaryMin: 12,
  salaryMax: 18,
  fieldSlug: "sales",
  provinceSlugs: ["ha-noi"],
  address: "",
  level: "junior",
  type: "full-time",
  experienceYears: 1,
  requirements: "Giao tiếp tốt\nBiết dùng Excel",
  description: "Tìm khách hàng mới",
  benefits: "",
  workingTime: "",
  skills: ["Excel"],
  sourceUrl: "",
  applyEmailEnc: encrypt("tuyendung@vidu.vn"),
  applyUrl: null,
  lat: null,
  lng: null,
  confirmedAt: new Date("2026-12-01T00:00:00Z"),
  reviewedById: "admin",
  reviewedAt: new Date("2026-12-02T00:00:00Z"),
  rejectReason: null,
  publishedAt: new Date("2026-12-02T00:00:00Z"),
  deadline: new Date("2027-01-01T00:00:00Z"),
  logoAt: null,
  acceptApplications: false,
  lastApplicationNoticeAt: null,
  expiryNoticeAt: null,
  createdAt: new Date("2026-12-01T00:00:00Z"),
  updatedAt: new Date("2026-12-02T00:00:00Z"),
  ...patch,
});

describe("tin đã duyệt hiển thị trên trang việc làm", () => {
  it("chuyển thành tin hiển thị, không mang email nhận hồ sơ cũ của tin gửi trước 16/12/2026", () => {
    const job = postingToJob(row(), catalog)!;
    expect(job.company.name).toBe("Công ty Ví Dụ");
    // Tin cũ viết "mỗi ý một dòng" vẫn hiện thành một danh sách như trước
    expect(job.requirements).toHaveLength(1);
    expect(job.requirements[0]?.type).toBe("ul");
    expect(blocksToLines(job.requirements)).toEqual(["Giao tiếp tốt", "Biết dùng Excel"]);
    expect(job).not.toHaveProperty("apply");
    expect(JSON.stringify(job)).not.toContain("tuyendung@vidu.vn");
    expect(job.location).toBeNull();
  });

  it("nội dung soạn bằng ô định dạng thành đoạn, tiêu đề, danh sách và chữ đậm", () => {
    const job = postingToJob(
      row({
        description: "Phụ trách **khách hàng lớn**.\n\n### Nhiệm vụ\n\n- Chào hàng\n- Chăm sóc sau bán",
        requirements: "1. Tốt nghiệp đại học\n2. Biết dùng *Excel*",
      }),
      catalog,
    )!;
    expect(job.description.map((b) => b.type)).toEqual(["p", "h", "ul"]);
    expect(job.description[0]).toMatchObject({
      type: "p",
      inline: [{ text: "Phụ trách " }, { text: "khách hàng lớn", bold: true }, { text: "." }],
    });
    expect(job.requirements.map((b) => b.type)).toEqual(["ol"]);
    // Mã HTML hay đường dẫn gõ vào ô chỉ là chữ thường, không bao giờ thành thẻ
    const raw = postingToJob(row({ benefits: "<script>alert(1)</script> [x](https://x.vn)" }), catalog)!;
    expect(blocksToLines(raw.benefits).join(" ")).toBe("<script>alert(1)</script> [x](https://x.vn)");
  });

  it("form sửa tin nhận lại đúng văn bản đã lưu, không biến đổi", () => {
    const text = "### Nhiệm vụ\n\n- **Chào hàng**\n- Chăm sóc";
    expect(postingToForm(row({ description: text })).description).toBe(text);
  });

  it("tin không tải logo thì không có logo (chỉ tin nhập sẵn mới có logo mặc định)", () => {
    expect(postingToJob(row(), catalog)!.company.logo).toBeNull();
    // Tin người khác đăng dưới tên một công ty đã nhập sẵn cũng không được mượn logo của công ty đó
    expect(
      postingToJob(
        row({
          employer: { slug: "techcombank", name: "Techcombank", taxCode: null, legalName: null, verifiedAt: null },
          slug: "tin-gia-mao-abc",
        }),
        catalog,
      )!.company.logo,
    ).toBeNull();
  });

  it("tin có logo người đăng tải lên thì dùng ảnh phục vụ qua route logo, địa chỉ kèm phiên bản", () => {
    const logoAt = new Date("2026-12-05T03:04:05Z");
    const job = postingToJob(row({ logoAt }), catalog)!;
    expect(job.company.logo).toBe(`/api/viec-lam/logo/nhan-vien-kinh-doanh-abc?v=${logoAt.getTime()}`);
  });

  it("tin chưa duyệt thì không hiển thị", () => {
    expect(postingToJob(row({ publishedAt: null, deadline: null }), catalog)).toBeNull();
  });

  it("cờ nhận hồ sơ qua sharejob.vn đi từ tin sang tin hiển thị và form sửa, nhưng không vào bản rút gọn của danh sách", () => {
    expect(postingToJob(row(), catalog)!.acceptApplications).toBe(false);
    const verified = { slug: "x", name: "X", taxCode: "0101234567", legalName: "Công ty X", verifiedAt: new Date() };
    const job = postingToJob(row({ acceptApplications: true, employer: verified }), catalog)!;
    expect(job.acceptApplications).toBe(true);
    expect(postingToForm(row({ acceptApplications: true }))).not.toHaveProperty("acceptApplications");
    expect("acceptApplications" in toSummary(job)).toBe(false);
  });

  it("danh sách tin không mang thông tin nhận hồ sơ", () => {
    const summary = toSummary(postingToJob(row(), catalog)!);
    expect(JSON.stringify(summary)).not.toContain("tuyendung@vidu.vn");
  });

  it("JD điền sẵn đủ dài để tạo CV và không kèm email nhận hồ sơ", () => {
    const text = jobToJdText(postingToJob(row(), catalog)!);
    expect(text.length).toBeGreaterThanOrEqual(80);
    expect(text).toContain("Biết dùng Excel");
    expect(text).not.toContain("tuyendung@vidu.vn");
  });

  it("dữ liệu có cấu trúc đúng đơn vị lương và không thể đóng thẻ script", () => {
    const job = postingToJob(row({ title: "Sales </script><script>alert(1)</script>" }), catalog)!;
    const data = jobPostingJsonLd(job);
    expect(data.baseSalary).toMatchObject({ currency: "VND", value: { minValue: 12_000_000, maxValue: 18_000_000 } });
    expect(jsonForScript(data)).not.toContain("</script>");
  });

  it("form sửa tin không tích sẵn ô xác nhận", () => {
    const form = postingToForm(row());
    expect(form.confirmed).toBe(false);
    expect(form).not.toHaveProperty("applyEmail");
    // Mỗi lần gửi lại phải xác nhận lại cam kết xử lý hồ sơ; mã số thuế và tên pháp lý chưa khai thì phải khai
    expect(jobPostingInputSchema.safeParse({ ...form, confirmed: true, publicConsent: true }).success).toBe(false);
    expect(
      jobPostingInputSchema.safeParse({
        ...form,
        confirmed: true,
        publicConsent: true,
        receiverDuty: true,
        taxCode: "0101234567",
        legalName: "Công ty TNHH Ví Dụ",
      }).success,
    ).toBe(true);
  });
});

describe("quay lại sau đăng nhập", () => {
  it.each([
    "/app/tin-tuyen-dung/moi",
    "/app/tao-cv?viec=ke-toan-1a2b3c4d",
    "/app/tao-cv",
    "/app/cham-cv",
    "/app/ung-tuyen/ke-toan-1a2b3c4d",
    // link trong email hồ sơ ứng tuyển
    "/app/ung-tuyen",
    "/app/tin-tuyen-dung/cmxk5bwyf000t6s28vxyvanwq/ho-so",
  ])("nhận đích hợp lệ: %s", (path) => {
    expect(safeResumePath(path)).toBe(path);
  });

  it.each([
    "https://vidu.vn",
    "//vidu.vn",
    "/admin",
    "/app/tao-cv?viec=a&tiep=//vidu.vn",
    "/app/tin-tuyen-dung/moi/../../../admin",
    "/app/tao-cv?tiep=//vidu.vn",
    "/app/cham-cv/../../admin",
    "/app/ung-tuyen/",
    "/app/ung-tuyen?tiep=//vidu.vn",
    "/app/tin-tuyen-dung/abc/ho-so",
    "/app/tin-tuyen-dung/cmxk5bwyf000t6s28vxyvanwq/ho-so/",
    "/app/tin-tuyen-dung/cmxk5bwyf000t6s28vxyvanwq/ho-so?trang-thai=HIRED",
    "/app/tin-tuyen-dung/cmxk5bwyf000t6s28vxyvanwq/../../../admin/ho-so",
    "/app/tin-tuyen-dung/CMXK5BWYF000T6S28VXYVANWQ/ho-so",
    "/app/tin-tuyen-dung/cmxk5bwyf000t6s28vxyvanwq",
    "/app/ung-tuyen/ke-toan/../../admin",
    "/app/ung-tuyen/a?tiep=//vidu.vn",
    "",
    undefined,
  ])("từ chối đích khác: %s", (path) => {
    expect(safeResumePath(path)).toBeNull();
  });
});

describe("mô tả công việc tối thiểu", () => {
  const long = "Phụ trách tìm kiếm và chăm sóc khách hàng doanh nghiệp, báo giá, theo dõi hợp đồng và phối hợp với bộ phận kỹ thuật.";

  it("đo số ký tự chữ, bỏ ký hiệu định dạng, đầu dòng danh sách và khoảng trắng thừa", () => {
    expect(descriptionLength("")).toBe(0);
    expect(descriptionLength("**Phụ trách** khách hàng")).toBe("Phụ trách khách hàng".length);
    expect(descriptionLength("- Chào hàng\n- Chăm sóc sau bán")).toBe("Chào hàng Chăm sóc sau bán".length);
    expect(descriptionLength("1. Một ý\n2. Ý hai")).toBe("Một ý Ý hai".length);
    expect(descriptionLength("  a \n\n\n  b  ")).toBe(3);
  });

  it("ngắn hơn mức tối thiểu thì có lời nhắc, đủ hoặc tắt (0) thì không", () => {
    expect(checkDescription("", 100)).toMatch(/Viết mô tả công việc/);
    expect(checkDescription("Bán hàng", 100)).toMatch(/cần ít nhất 100 ký tự, bạn mới viết 8/);
    expect(checkDescription(long, 100)).toBeNull();
    expect(checkDescription("", 0)).toBeNull();
  });

  it("parsePostingInput báo lỗi ở ô mô tả và gộp chung với các lỗi khác", () => {
    const fieldsOf = (input: unknown) => {
      try {
        parsePostingInput(input, 100);
        return [];
      } catch (e) {
        return (e as import("zod").ZodError).issues.map((i) => i.path.join("."));
      }
    };
    expect(fieldsOf({ ...valid, description: "" })).toEqual(["description"]);
    expect(fieldsOf({ ...valid, description: "Ngắn quá" })).toEqual(["description"]);
    expect(fieldsOf({ ...valid, description: long })).toEqual([]);
    // Còn lỗi khác (thiếu tên công ty) thì thấy cả hai một lượt
    expect(fieldsOf({ ...valid, companyName: "", description: "" }).sort()).toEqual(["companyName", "description"]);
  });

  it("mô tả quá ngắn bị từ chối, tắt yêu cầu bằng 0 thì nhận như trước", () => {
    expect(() => parsePostingInput({ ...valid, description: "" }, 100)).toThrow();
    expect(parsePostingInput({ ...valid, description: "" }, 0).description).toBe("");
    expect(parsePostingInput({ ...valid, description: long }, 100).description).toBe(long);
  });
});
