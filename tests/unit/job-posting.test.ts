import { describe, expect, it } from "vitest";
import { encrypt } from "@/lib/crypto";
import { jobPostingJsonLd, jobToJdText, jsonForScript } from "@/lib/job-export";
import { safeResumePath } from "@/lib/resume-path";
import {
  EMPTY_POSTING_FORM,
  findPostingWarnings,
  jobPostingInputSchema,
  normalizeTaxCode,
  parseCoordinates,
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
  applyEmail: "tuyendung@vidu.vn",
  confirmed: true,
  publicConsent: true,
};

/** Tin nhận hồ sơ qua sharejob.vn: đủ cam kết, mã số thuế và tên pháp lý */
const accepting = {
  acceptApplications: true,
  receiverDuty: true,
  taxCode: "0101234567",
  legalName: "Công ty TNHH Ví Dụ",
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

  it("bắt buộc có cách nộp hồ sơ", () => {
    expect(errorsOf({ ...valid, applyEmail: "", applyUrl: "" })).toContain("applyEmail");
    expect(errorsOf({ ...valid, applyEmail: "", applyUrl: "https://vidu.vn/nop" })).toEqual([]);
  });

  it("nhận hồ sơ qua sharejob.vn thì không cần email hay đường dẫn; mặc định là không nhận", () => {
    expect(jobPostingInputSchema.parse(valid).acceptApplications).toBe(false);
    expect(errorsOf({ ...valid, ...accepting, applyEmail: "", applyUrl: "" })).toEqual([]);
    expect(errorsOf({ ...valid, applyEmail: "", applyUrl: "", acceptApplications: false })).toContain("applyEmail");
  });

  it("nhận hồ sơ qua sharejob.vn thì bắt buộc cam kết xử lý hồ sơ ứng viên; không nhận thì không cần", () => {
    expect(jobPostingInputSchema.parse(valid).receiverDuty).toBe(false);
    expect(errorsOf({ ...valid, ...accepting, receiverDuty: false })).toContain("receiverDuty");
    expect(errorsOf({ ...valid, ...accepting, receiverDuty: undefined })).toContain("receiverDuty");
    expect(errorsOf({ ...valid, ...accepting })).toEqual([]);
    expect(errorsOf({ ...valid, acceptApplications: false, receiverDuty: false })).toEqual([]);
  });

  it("nhận hồ sơ qua sharejob.vn thì phải khai mã số thuế doanh nghiệp (10 hoặc 13 số) và tên pháp lý", () => {
    expect(errorsOf({ ...valid, ...accepting, taxCode: "", legalName: "" })).toEqual(["taxCode", "legalName"]);
    expect(errorsOf({ ...valid, ...accepting, taxCode: "0101234567", legalName: "Cty" })).toContain("legalName");
    for (const ok of ["0101234567", "0101234567-001", "0101 234 567", "0101234567 001"])
      expect(errorsOf({ ...valid, ...accepting, taxCode: ok })).toEqual([]);
    // Mã số thuế cá nhân trùng số CCCD (12 số) và các giá trị lạ đều bị từ chối
    for (const bad of ["012345678901", "123", "abc0101234567", "0101234567-0011", "01012345678"])
      expect(errorsOf({ ...valid, ...accepting, taxCode: bad })).toContain("taxCode");
    // Không nhận hồ sơ qua sharejob.vn thì có thể bỏ trống, nhưng đã khai thì phải đúng dạng
    expect(errorsOf({ ...valid, taxCode: "", legalName: "" })).toEqual([]);
    expect(errorsOf({ ...valid, taxCode: "012345678901" })).toContain("taxCode");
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
    expect(errorsOf({ ...valid, applyUrl: "javascript:alert(1)" })).toContain("applyUrl");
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
  createdAt: new Date("2026-12-01T00:00:00Z"),
  updatedAt: new Date("2026-12-02T00:00:00Z"),
  ...patch,
});

describe("tin đã duyệt hiển thị trên trang việc làm", () => {
  it("chuyển thành tin hiển thị, giải mã email nhận hồ sơ", () => {
    const job = postingToJob(row(), catalog)!;
    expect(job.company.name).toBe("Công ty Ví Dụ");
    expect(job.requirements).toEqual(["Giao tiếp tốt", "Biết dùng Excel"]);
    expect(job.apply).toEqual({ email: "tuyendung@vidu.vn", url: null });
    expect(job.location).toBeNull();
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
    expect(postingToForm(row({ acceptApplications: true })).acceptApplications).toBe(true);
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
    expect(form.applyEmail).toBe("tuyendung@vidu.vn");
    expect(jobPostingInputSchema.safeParse({ ...form, confirmed: true, publicConsent: true }).success).toBe(true);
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
