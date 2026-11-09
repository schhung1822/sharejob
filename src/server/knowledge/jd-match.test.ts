import { describe, expect, it } from "vitest";
import {
  confidenceLabel,
  detectJdProvinces,
  matchProvince,
  normalizePlace,
  extractTools,
  extractYears,
  foldVi,
  guessSeniority,
  hasPhrase,
  matchJd,
  normalizedText,
  tokenize,
} from "./jd-match";

const provinces = [
  { id: "p-hn", slug: "ha-noi", name: "Hà Nội", aliases: ["HN", "Hanoi", "Thủ đô"] },
  {
    id: "p-hcm",
    slug: "ho-chi-minh",
    name: "TP. Hồ Chí Minh",
    aliases: ["HCM", "TPHCM", "TP HCM", "Hồ Chí Minh", "Sài Gòn", "Saigon", "Bình Dương"],
  },
  { id: "p-dn", slug: "da-nang", name: "Đà Nẵng", aliases: ["ĐN", "Danang", "Quảng Nam"] },
  { id: "p-vl", slug: "vinh-long", name: "Vĩnh Long", aliases: ["Bến Tre", "Trà Vinh"] },
  { id: "p-na", slug: "nghe-an", name: "Nghệ An", aliases: ["Vinh"] },
  { id: "p-r", slug: "lam-viec-tu-xa", name: "Làm việc từ xa", aliases: ["Remote", "Từ xa", "WFH"], isRemote: true },
];

describe("khu vực làm việc", () => {
  it("normalizePlace bỏ dấu, tiền tố TP/tỉnh, hậu tố Việt Nam", () => {
    expect(normalizePlace("TP. Hồ Chí Minh")).toBe("ho chi minh");
    expect(normalizePlace("Thành phố Đà Nẵng")).toBe("da nang");
    expect(normalizePlace("Tỉnh Nghệ An")).toBe("nghe an");
    expect(normalizePlace("Hanoi, Vietnam")).toBe("hanoi");
  });

  it("matchProvince: tên, viết tắt, tên cũ, chứa trọn tên, toàn quốc, không rõ", () => {
    const pick = (t: string) => {
      const m = matchProvince(provinces, t);
      return m.kind === "province" ? m.province.id : m.kind;
    };
    expect(pick("hcm")).toBe("p-hcm");
    expect(pick("TP.HCM")).toBe("p-hcm");
    expect(pick("Saigon")).toBe("p-hcm");
    expect(pick("binh duong")).toBe("p-hcm");
    expect(pick("Hà Nội")).toBe("p-hn");
    expect(pick("WFH")).toBe("p-r");
    expect(pick("làm việc từ xa")).toBe("p-r");
    expect(pick("Vinh")).toBe("p-na");
    expect(pick("Trà Vinh")).toBe("p-vl");
    expect(pick("văn phòng ở Đà Nẵng")).toBe("p-dn");
    expect(pick("Toàn quốc")).toBe("nationwide");
    expect(pick("bất kỳ")).toBe("nationwide");
    expect(pick("")).toBe("unknown");
    const miss = matchProvince(provinces, "Nam Hà Nội mới");
    expect(miss.kind).toBe("province"); // chứa trọn "Hà Nội"
    const none = matchProvince(provinces, "Long Biên");
    expect(none.kind).toBe("unknown");
  });

  it("detectJdProvinces: ưu tiên nơi làm việc sau cue, che tên dài trước tên ngắn, bỏ viết tắt 2 ký tự", () => {
    const jd = `Tuyển Backend Developer
Công ty có văn phòng tại Hà Nội và TP.HCM.
Địa điểm làm việc: Tòa nhà ABC, Quận 1, TP. Hồ Chí Minh
Ưu tiên ứng viên quê Trà Vinh. HN team hỗ trợ.`;
    const hits = detectJdProvinces(jd, provinces);
    expect(hits[0]).toMatchObject({ province: { id: "p-hcm" }, cue: true });
    expect(hits.map((h) => h.province.id)).toContain("p-hn");
    // "Trà Vinh" chỉ là tên cũ (alias) và không đứng sau cụm địa điểm → không nhận; "Vinh" không bị tính cho Nghệ An
    expect(hits.map((h) => h.province.id)).not.toContain("p-vl");
    expect(hits.map((h) => h.province.id)).not.toContain("p-na");
    expect(hits.find((h) => h.province.id === "p-hn")?.mentions).toBe(1);
    expect(detectJdProvinces("Làm việc remote 100%, lương thoả thuận", provinces)[0].province.id).toBe("p-r");
    expect(detectJdProvinces("Không nêu nơi làm việc.", provinces)).toEqual([]);
  });

  it("detectJdProvinces: tên gọi khác chỉ được nhận khi có cụm chỉ địa điểm", () => {
    // "vinh danh", "vinh dự" không phải Vinh (Nghệ An)
    expect(detectJdProvinces("Được vinh danh nhân viên xuất sắc, vinh dự đóng góp cho công ty.", provinces)).toEqual(
      [],
    );
    expect(detectJdProvinces("Nhà máy ở Bình Dương, ca kíp linh hoạt.", provinces)).toEqual([]);
    expect(detectJdProvinces("Địa điểm làm việc: Bình Dương", provinces)[0]).toMatchObject({
      province: { id: "p-hcm" },
      cue: true,
      fullName: false,
    });
    expect(detectJdProvinces("Làm việc tại Vinh, Nghệ An", provinces)[0].province.id).toBe("p-na");
    expect(detectJdProvinces("Văn phòng Đà Nẵng tuyển gấp", provinces)[0]).toMatchObject({ fullName: true });
  });
});

const fields = [
  {
    id: "f-it",
    name: "Công nghệ thông tin",
    slug: "cong-nghe-thong-tin",
    keywords: ["phần mềm", "lập trình", "software"],
  },
  { id: "f-mkt", name: "Marketing", slug: "marketing", keywords: ["quảng cáo", "thương hiệu", "chiến dịch"] },
  { id: "f-acc", name: "Kế toán - Kiểm toán", slug: "ke-toan", keywords: ["kế toán", "báo cáo tài chính", "thuế"] },
];
const roles = [
  {
    id: "r-be",
    name: "Lập trình viên Backend",
    slug: "backend-developer",
    aliases: ["Backend Developer", "Back-end Engineer"],
    keywords: ["Node.js", "Java", "REST API", "microservices", "SQL"],
    fieldId: "f-it",
  },
  {
    id: "r-fe",
    name: "Lập trình viên Frontend",
    slug: "frontend-developer",
    aliases: ["Frontend Developer"],
    keywords: ["React", "JavaScript", "CSS", "HTML"],
    fieldId: "f-it",
  },
  {
    id: "r-dm",
    name: "Chuyên viên Digital Marketing",
    slug: "digital-marketing",
    aliases: ["Digital Marketing Executive"],
    keywords: ["Facebook Ads", "Google Ads", "SEO"],
    fieldId: "f-mkt",
  },
  {
    id: "r-acc",
    name: "Kế toán tổng hợp",
    slug: "ke-toan-tong-hop",
    aliases: ["General Accountant"],
    keywords: ["MISA", "báo cáo tài chính", "thuế GTGT"],
    fieldId: "f-acc",
  },
];
const companies = [
  { id: "c-fpt", name: "FPT Software", slug: "fpt-software", aliases: ["FSoft"] },
  { id: "c-x", name: "AB", slug: "ab", aliases: [] }, // tên quá ngắn - không được khớp
];
const kb = { roles, fields, companies, criteriaKeywords: ["Docker", "CI/CD", "tiếng Anh", "Kubernetes"] };

describe("chuẩn hoá", () => {
  it("bỏ dấu và tách từ, giữ ký hiệu công nghệ", () => {
    expect(foldVi("Kế toán Đà Nẵng")).toBe("ke toan da nang");
    expect(tokenize("Thành thạo C#, C++ và Node.js. Biết .NET.")).toEqual([
      "thanh",
      "thao",
      "c#",
      "c++",
      "va",
      "node.js",
      "biet",
      ".net",
    ]);
    const n = normalizedText("Kinh nghiệm REST API, SQL.");
    expect(hasPhrase(n, "rest api")).toBe(true);
    expect(hasPhrase(n, "SQL")).toBe(true);
    expect(hasPhrase(n, "API Gateway")).toBe(false);
    expect(hasPhrase(normalizedText("JavaScript"), "Java")).toBe(false);
  });
});

describe("cấp bậc & số năm", () => {
  it("ưu tiên từ khoá ở tiêu đề", () => {
    expect(guessSeniority("Senior Backend Developer (Node.js)\nYêu cầu 2 năm kinh nghiệm")?.level).toBe("senior");
    expect(guessSeniority("Tuyển Thực tập sinh Marketing\nKhông yêu cầu kinh nghiệm")?.level).toBe("intern");
    expect(guessSeniority("Trưởng nhóm kinh doanh\n...")?.level).toBe("lead");
    expect(guessSeniority("Kế toán trưởng / Trưởng phòng kế toán")?.level).toBe("manager");
    expect(guessSeniority("TUYỂN DỤNG\nJunior Frontend Developer\nYêu cầu 4 năm kinh nghiệm")?.level).toBe("junior");
  });

  it("dùng số năm kinh nghiệm khi tiêu đề không có cấp", () => {
    expect(extractYears("Yêu cầu: tối thiểu 3 năm kinh nghiệm làm backend")).toBe(3);
    expect(extractYears("At least 5+ years of experience with Java")).toBe(5);
    expect(extractYears("Có 1-2 năm kinh nghiệm")).toBe(1);
    expect(extractYears("Thành lập năm 2010, hơn 500 nhân sự")).toBeNull();
    const s = guessSeniority("Backend Developer\nYêu cầu: tối thiểu 3 năm kinh nghiệm Node.js");
    expect(s?.level).toBe("middle");
    expect(s?.reason).toContain("3 năm");
    expect(guessSeniority("Nhân viên bán hàng\nChăm chỉ, nhiệt tình")).toBeNull();
  });

  it("chữ 'quản lý' (động từ) trong thân JD không biến thành cấp quản lý", () => {
    expect(guessSeniority("Nhân viên kho\nQuản lý xuất nhập hàng hoá hằng ngày")).toBeNull();
  });
});

describe("công cụ / kỹ năng", () => {
  it("lấy tên công cụ tiếng Anh, giữ nguyên cách viết, bỏ viết tắt tiếng Việt", () => {
    const tools = extractTools(
      "Thành thạo Spring Boot, PostgreSQL, AWS và Docker. Biết C# là lợi thế. Đóng BHXH đầy đủ. Làm việc tại TP HCM.",
    );
    expect(tools).toEqual(expect.arrayContaining(["Spring Boot", "PostgreSQL", "AWS", "Docker", "C#"]));
    expect(tools).not.toContain("Spring");
    expect(tools).not.toContain("BHXH");
    expect(tools).not.toContain("HCM");
  });

  it("không lặp lại tên tài khoản / mã liên hệ mà redact bỏ sót", () => {
    const jd = [
      "Thành thạo Node.js, C#, AWS, ES6 và Facebook Ads.",
      "Skype: thao.nguyen92",
      "Telegram: HR_LinhTran",
      "Zalo - TranVanBinh",
      "fb: NguyenThao.HR",
      "ID: AB12CD",
      "MST: VN0312345",
      "Liên hệ qua Instagram @LinhTranHR hoặc github ThaoNguyen1990",
      "Tài khoản v1.2 portal",
    ].join("\n");
    const tools = extractTools(jd);
    expect(tools).toEqual(expect.arrayContaining(["Node.js", "C#", "AWS", "ES6", "Facebook Ads"]));
    for (const leaked of [
      "thao.nguyen92",
      "nguyen92",
      "HR_LinhTran",
      "LinhTran",
      "TranVanBinh",
      "NguyenThao.HR",
      "NguyenThao",
      "AB12CD",
      "VN0312345",
      "LinhTranHR",
      "ThaoNguyen1990",
      "v1.2",
    ]) {
      expect(tools.join(" | ")).not.toContain(leaked);
    }
  });

  it("nhãn liên hệ không dấu / có dấu, hoa thường đều được nhận", () => {
    expect(extractTools("SKYPE : JohnDoeHR")).toEqual([]);
    expect(extractTools("Zálo: MinhAnhHR")).toEqual([]);
    expect(extractTools("Dùng JavaScript hằng ngày")).toEqual(["JavaScript"]);
  });
});

describe("matchJd", () => {
  it("đoán đúng vị trí, ngành, cấp bậc, công ty và từ khoá", () => {
    const jd = `Senior Backend Developer - FPT Software
Mô tả công việc:
- Thiết kế và phát triển REST API bằng Node.js, microservices
- Làm việc với SQL, Docker, CI/CD
Yêu cầu: 5 năm kinh nghiệm phát triển phần mềm, tiếng Anh đọc hiểu tài liệu.
Liên hệ: [email]`;
    const r = matchJd(jd, kb);
    expect(r.roles[0].role.slug).toBe("backend-developer");
    expect(r.roles[0].confidence).toBeGreaterThanOrEqual(0.6);
    expect(confidenceLabel(r.roles[0].confidence)).toBe("cao");
    expect(r.field?.field.slug).toBe("cong-nghe-thong-tin");
    expect(r.seniority?.level).toBe("senior");
    expect(r.years).toBe(5);
    expect(r.companies.map((c) => c.slug)).toEqual(["fpt-software"]);
    expect(r.keywords).toEqual(expect.arrayContaining(["Docker", "CI/CD", "tiếng Anh", "Node.js", "REST API"]));
    expect(r.keywords).not.toContain("Kubernetes");
    // công cụ không trùng từ khoá đã liệt kê
    expect(r.tools).not.toContain("Docker");
    expect(r.roles.length).toBeLessThanOrEqual(3);
  });

  it("nhận vị trí qua tên tiếng Việt không dấu và từ khoá", () => {
    const r = matchJd(
      "Tuyen Ke toan tong hop\nSu dung thanh thao MISA, lap bao cao tai chinh, quyet toan thue GTGT. 2 nam kinh nghiem.",
      kb,
    );
    expect(r.roles[0].role.slug).toBe("ke-toan-tong-hop");
    expect(r.field?.field.slug).toBe("ke-toan");
    expect(r.seniority?.level).toBe("junior");
  });

  it("phân biệt marketing với IT", () => {
    const r = matchJd(
      "Digital Marketing Executive\nChạy chiến dịch Facebook Ads, Google Ads; tối ưu SEO website; đo lường bằng Google Analytics.",
      kb,
    );
    expect(r.roles[0].role.slug).toBe("digital-marketing");
    expect(r.field?.field.slug).toBe("marketing");
    expect(r.tools).toContain("Google Analytics");
  });

  it("JD không khớp gì: không vị trí, không công ty, vẫn không lỗi", () => {
    const r = matchJd("Tuyển đầu bếp nhà hàng\nNấu món Âu, chăm chỉ, chịu áp lực.", kb);
    expect(r.roles).toEqual([]);
    expect(r.field).toBeNull();
    expect(r.companies).toEqual([]);
    expect(r.keywords).toEqual([]);
    expect(r.seniority).toBeNull();
  });

  it("kho rỗng vẫn trả kết quả hợp lệ", () => {
    const r = matchJd("Senior Java Developer, 5 years of experience with Kubernetes", {
      roles: [],
      fields: [],
      companies: [],
    });
    expect(r.roles).toEqual([]);
    expect(r.seniority?.level).toBe("senior");
    expect(r.tools).toEqual(expect.arrayContaining(["Java", "Kubernetes"]));
  });
});
