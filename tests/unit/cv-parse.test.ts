import { describe, expect, it } from "vitest";
import { parseCvText, CV_PARSE_MAX_LINES } from "@/lib/cv-parse";
import { PROVINCES } from "../../prisma/seed/provinces";
import { CV_EN, CV_VI, CV_YEAR_ONLY } from "./fixtures/cv-samples";

const provinces = PROVINCES.filter((p) => !p.isRemote).map((p) => ({ name: p.name, aliases: p.aliases }));
const now = new Date("2026-12-30T00:00:00Z");
const parse = (text: string) => parseCvText(text, { provinces, now });

describe("đọc CV tiếng Việt", () => {
  const cv = parse(CV_VI);

  it("lấy họ tên, liên hệ, nơi ở, năm sinh và chức danh", () => {
    expect(cv.lang).toBe("vi");
    expect(cv.fullName).toBe("Nguyễn Thị Minh Anh");
    expect(cv.email).toBe("minhanh.demo@example.com");
    expect(cv.phone).toBe("0912345678");
    expect(cv.city).toBe("Hà Nội");
    expect(cv.birthYear).toBe(1997);
    expect(cv.targetTitle).toBe("Chuyên viên Marketing");
    expect(cv.links.linkedin).toBe("https://linkedin.com/in/minhanh-demo");
  });

  it("tách từng vị trí: công ty, chức danh, thời gian, các ý", () => {
    expect(cv.experience).toHaveLength(2);
    expect(cv.experience[0]).toMatchObject({
      company: "Công ty TNHH Sao Mai",
      title: "Chuyên viên Marketing",
      startDate: "03/2021",
      endDate: "",
      isCurrent: true,
    });
    // Dòng xuống hàng giữa câu được nối lại thành một ý
    expect(cv.experience[0].bullets).toEqual([
      "Lập kế hoạch nội dung cho 3 kênh mạng xã hội, tăng lượt tương tác 40%",
      "Phối hợp với đội thiết kế triển khai 12 chiến dịch quảng cáo mỗi quý",
    ]);
    expect(cv.experience[1]).toMatchObject({
      company: "Công ty Cổ phần Bình Minh",
      title: "Nhân viên Content",
      startDate: "06/2019",
      endDate: "02/2021",
      isCurrent: false,
    });
  });

  it("học vấn, kỹ năng, ngoại ngữ, chứng chỉ", () => {
    expect(cv.education).toEqual([
      {
        schoolName: "Trường Đại học Kinh tế Quốc dân",
        major: "Marketing",
        degree: "",
        startYear: 2015,
        endYear: 2019,
        gpa: "3.4/4",
      },
    ]);
    expect(cv.skills).toEqual([
      "Content Marketing",
      "SEO",
      "Google Analytics",
      "Word",
      "Excel",
      "PowerPoint",
      "Làm việc nhóm",
      "Thuyết trình",
    ]);
    expect(cv.languages).toEqual([
      { name: "Tiếng Anh", level: "IELTS 6.5" },
      { name: "Tiếng Nhật", level: "JLPT N4" },
    ]);
    expect(cv.certificates).toEqual([
      { name: "Google Ads Search Certification", issuer: "Google", year: 2022 },
      { name: "Digital Marketing căn bản", issuer: "Học viện ABC", year: 2020 },
    ]);
  });

  it("không lấy gì từ mục người tham chiếu (dữ liệu của người khác)", () => {
    expect(cv.skippedReferences).toBe(true);
    const all = JSON.stringify(cv);
    expect(all).not.toContain("0987654321");
    expect(all).not.toContain("0987 654 321");
    expect(all).not.toContain("b.tran@example.com");
    expect(all).not.toContain("Trần Văn B");
  });
});

describe("đọc CV tiếng Anh", () => {
  const cv = parse(CV_EN);

  it("liên hệ trên một dòng, số điện thoại +84, liên kết", () => {
    expect(cv.lang).toBe("en");
    expect(cv.fullName).toBe("John Tran");
    expect(cv.phone).toBe("0938111222");
    expect(cv.email).toBe("john.tran.demo@example.com");
    expect(cv.city).toBe("TP. Hồ Chí Minh");
    expect(cv.targetTitle).toBe("Senior Frontend Developer");
    expect(cv.links.github).toBe("https://github.com/johntran-demo");
    expect(cv.links.portfolio).toBe("https://johntran.example.dev");
  });

  it("ngày viết bằng tên tháng, công ty và chức danh trên cùng dòng", () => {
    expect(cv.experience.map((e) => [e.company, e.title, e.startDate, e.endDate, e.isCurrent])).toEqual([
      ["Blue Ocean Software", "Senior Frontend Developer", "01/2021", "", true],
      ["Green Leaf Technologies", "Frontend Developer", "03/2018", "12/2020", false],
    ]);
  });

  it("bằng cấp và ngành, ngoại ngữ, dự án", () => {
    expect(cv.education[0]).toMatchObject({
      schoolName: "University of Science, Ho Chi Minh City",
      degree: "Bachelor",
      major: "Computer Science",
      startYear: 2013,
      endYear: 2017,
    });
    expect(cv.languages).toEqual([
      { name: "English", level: "Fluent" },
      { name: "Vietnamese", level: "Native" },
    ]);
    expect(cv.projects).toEqual([
      {
        name: "Open Dashboard",
        role: "Maintainer",
        link: "https://github.com/johntran-demo/open-dashboard",
        bullets: ["A dashboard toolkit with 1,200 stars."],
      },
    ]);
    expect(cv.skills).toContain("HTML/CSS");
  });
});

describe("không bịa dữ kiện", () => {
  it("tệp chỉ ghi năm thì không tự đặt tháng", () => {
    const cv = parse(CV_YEAR_ONLY);
    expect(cv.experience).toHaveLength(2);
    expect(cv.experience[0]).toMatchObject({
      company: "Công ty TNHH Điện tử Việt Hàn",
      title: "Công nhân lắp ráp",
      startDate: "",
      endDate: "",
      startYear: 2020,
      endYear: 2023,
    });
    expect(cv.city).toBe("Bắc Ninh");
    expect(cv.skills).toEqual(["Lắp ráp", "Kiểm hàng", "Chịu được áp lực"]);
  });

  it("mọi chuỗi trong kết quả đều có trong tệp (trừ tên tỉnh, ngôn ngữ và ngày đã chuẩn hoá)", () => {
    const cv = parse(CV_VI);
    const source = CV_VI.replace(/\s+/g, " ");
    const texts = [
      cv.targetTitle,
      ...cv.experience.flatMap((e) => [e.company, e.title]),
      ...cv.education.flatMap((e) => [e.schoolName, e.major]),
      ...cv.skills,
      ...cv.certificates.flatMap((c) => [c.name, c.issuer]),
    ].filter(Boolean);
    for (const t of texts) expect(source).toContain(t);
  });

  it("tệp không có mục nào nhận ra thì trả về rỗng, không đoán", () => {
    const cv = parse("Xin chào, đây là một đoạn văn bình thường không phải CV.\nKhông có gì để đọc.");
    expect(cv.experience).toEqual([]);
    expect(cv.education).toEqual([]);
    expect(cv.skills).toEqual([]);
    expect(cv.fullName).toBe("");
    expect(cv.phone).toBe("");
  });

  it("bỏ dòng có số giấy tờ tuỳ thân", () => {
    const cv = parse(`Trần Văn Nam\nCCCD: 001099012345\nSĐT: 0912345678\n\nKỹ năng\nExcel, Word`);
    expect(cv.droppedIdNumber).toBe(true);
    expect(JSON.stringify(cv)).not.toContain("001099012345");
    expect(cv.phone).toBe("0912345678");
  });

  it('"Trưởng nhóm" không bị coi là tên trường hay tên công ty', () => {
    const cv = parse(
      `Kinh nghiệm làm việc\n01/2022 - nay\nTrưởng nhóm kinh doanh\nViettel Store\n- Quản lý 8 nhân viên`,
    );
    expect(cv.experience[0]).toMatchObject({ title: "Trưởng nhóm kinh doanh", company: "Viettel Store" });
  });
});

describe("không bịa và không lấy dữ liệu của người khác", () => {
  it("số giấy tờ viết giãn, viết nhóm hoặc tách nhãn và số ra hai dòng đều bị bỏ", () => {
    const cv = parse(
      [
        "Lê Thị Hoa",
        "KINH NGHIỆM LÀM VIỆC",
        "01/2020 - 12/2022 | Công ty TNHH An Phát | Nhân viên kế toán",
        "- Lập báo cáo thuế hằng tháng",
        "- CCCD: 0010 9901 2345",
        "- CCCD 0 0 1 0 9 9 0 1 2 3 4 5",
        "- CMND: 123 456 789",
        "Số CMND",
        "123456789",
        "Hộ chiếu:",
        "B1234567",
        "- Đối chiếu công nợ 2.500.000.000 đồng",
      ].join("\n"),
    );
    expect(cv.droppedIdNumber).toBe(true);
    const all = JSON.stringify(cv);
    for (const leaked of ["0010", "9901", "123 456", "123456789", "B1234567", "CMND", "Hộ chiếu"])
      expect(all).not.toContain(leaked);
    // Dòng thường có số tiền vẫn được giữ
    expect(cv.experience[0].bullets).toEqual(["Lập báo cáo thuế hằng tháng", "Đối chiếu công nợ 2.500.000.000 đồng"]);
  });

  it("mục người tham chiếu viết kiểu khác vẫn bị bỏ, liên hệ của họ không thành liên hệ của ứng viên", () => {
    for (const heading of [
      "THÔNG TIN NGƯỜI THAM CHIẾU",
      "Người tham chiếu: Ông Lê Văn B - 0987654321 - b.le@example.com",
      "Reference: Mr. Le Van B - 0987654321 - b.le@example.com",
      "Người liên hệ khẩn cấp",
    ]) {
      const cv = parse(
        ["Lê Thị Hoa", "KỸ NĂNG", "Excel, Word", heading, "Bà Trần Thị C - 0987654321 - c.tran@example.com"].join("\n"),
      );
      expect(cv.skippedReferences).toBe(true);
      expect(cv.phone).toBe("");
      expect(cv.email).toBe("");
      expect(cv.skills).toEqual(["Excel", "Word"]);
      expect(JSON.stringify(cv)).not.toContain("0987654321");
    }
  });

  it("số điện thoại, email trong mục kinh nghiệm không được coi là liên hệ của ứng viên", () => {
    const cv = parse(
      [
        "Lê Thị Hoa",
        "KINH NGHIỆM LÀM VIỆC",
        "01/2020 - 12/2022 | Công ty TNHH An Phát | Nhân viên kế toán",
        "- Quản lý trực tiếp: anh Nam, 0987654321, nam@example.com",
      ].join("\n"),
    );
    expect(cv.phone).toBe("");
    expect(cv.email).toBe("");
  });

  it("không tự sinh ngoại ngữ từ chữ giống tên kỳ thi hay tên ngôn ngữ", () => {
    const skills = (lines: string[]) => parse(["Lê Thị Hoa", "KỸ NĂNG", ...lines].join("\n")).languages;
    expect(skills(["Delegation, Leadership"])).toEqual([]);
    expect(skills(["Muay Thai, Bơi lội"])).toEqual([]);
    expect(skills(["Thái độ làm việc tốt"])).toEqual([]);
    expect(skills(["Tin học văn phòng - Đại học Thái Nguyên 2020"])).toEqual([]);
    // Ghi rõ tên ngôn ngữ, hoặc kỳ thi kèm điểm số, thì vẫn nhận
    expect(skills(["Tiếng Anh giao tiếp"]).map((l) => l.name)).toEqual(["Tiếng Anh"]);
    expect(skills(["IELTS 6.5"]).map((l) => l.name)).toEqual(["Tiếng Anh"]);
    const inSection = parse(["Lê Thị Hoa", "NGOẠI NGỮ", "Thái độ làm việc tốt", "Tiếng Nhật: N3"].join("\n"));
    expect(inSection.languages.map((l) => l.name)).toEqual(["Tiếng Nhật"]);
    // CV tiếng Anh ghi "Thai" trong mục Languages thì vẫn là tiếng Thái
    const en = parse(["John Tran", "LANGUAGES", "English: fluent", "Thai: basic"].join("\n"));
    expect(en.languages.map((l) => l.name)).toEqual(["English", "Thai"]);
  });

  it("họ tên trùng tên tỉnh vẫn là họ tên; tỉnh cũ đổi theo danh mục thì ghi lại tên trong tệp", () => {
    const named = parse(["Trần Khánh Hòa", "Hà Nội | 0912345678", "KỸ NĂNG", "Excel"].join("\n"));
    expect(named.fullName).toBe("Trần Khánh Hòa");
    expect(named.city).toBe("Hà Nội");
    expect(named.cityAlias).toBe("");
    const moved = parse(["Lê Thị Hoa", "Địa chỉ: Thuận An, Bình Dương", "KỸ NĂNG", "Excel"].join("\n"));
    expect(moved.city).toBe("TP. Hồ Chí Minh");
    expect(moved.cityAlias).toBe("Bình Dương");
    // Cách viết khác của cùng một tên thì không coi là đổi
    expect(parse(["Lê Thị Hoa", "Địa chỉ: Q.1, HCM", "KỸ NĂNG", "Excel"].join("\n")).cityAlias).toBe("");
    expect(parse(["Lê Thị Hoa", "Hà Nội", "KỸ NĂNG", "Excel"].join("\n")).fullName).toBe("Lê Thị Hoa");
  });

  it("chức danh mục tiêu lấy từ kinh nghiệm thì được đánh dấu là suy ra", () => {
    const cv = parse(
      ["Lê Thị Hoa", "KINH NGHIỆM LÀM VIỆC", "01/2020 - nay | Công ty TNHH An Phát | Nhân viên kế toán"].join("\n"),
    );
    expect(cv.targetTitle).toBe("Nhân viên kế toán");
    expect(cv.targetTitleInferred).toBe(true);
    expect(parse(CV_VI).targetTitleInferred).toBe(false);
  });
});

describe("chịu được tệp bất thường", () => {
  it("tiêu đề giãn chữ vẫn nhận ra", () => {
    const cv = parse(`Lê Thị Hoa\n\nK Ỹ N Ă N G\nExcel, Word`);
    expect(cv.sections).toContain("skills");
    expect(cv.skills).toEqual(["Excel", "Word"]);
  });

  it("chữ dài, lặp lại không làm treo bộ đọc", () => {
    const hostile = [
      "KINH NGHIỆM LÀM VIỆC",
      `${"2019 - ".repeat(60)}2020`,
      `${"a.".repeat(190)}`,
      `${"- ".repeat(190)}`,
      `${"01/2020 - 02/2021 | ".repeat(18)}`,
      `${"@".repeat(390)}`,
      `${"0".repeat(390)}`,
      `${"thang ".repeat(60)}`,
      ...Array.from({ length: 3000 }, (_, i) => `Dòng ${i} ${"x ".repeat(150)}`),
    ].join("\n");
    const started = Date.now();
    const cv = parse(hostile);
    expect(Date.now() - started).toBeLessThan(2000);
    expect(cv.experience.length).toBeLessThanOrEqual(12);
  });

  it("chỉ đọc số dòng có hạn", () => {
    const text = Array.from({ length: CV_PARSE_MAX_LINES + 500 }, (_, i) => `Kỹ năng ${i}`).join("\n");
    expect(() => parse(text)).not.toThrow();
  });
});
