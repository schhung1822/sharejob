import { describe, expect, it } from "vitest";
import { BRIEF_MAX } from "@/lib/headhunt";
import { assembleBrief, dropCompanyName, dropPersonLines, jobBriefOutputSchema, titleForScrub } from "@/lib/job-brief";
import { checkStatusNote } from "@/lib/job-application";
import { scrubSourceText } from "@/server/jobposting/source-page";

const out = (o: Record<string, unknown>) => jobBriefOutputSchema.parse({ mustHave: ["Biết lập trình Java"], ...o });
const SOURCE = "Yêu cầu 3 năm kinh nghiệm Java. Lương thưởng theo dự án.";

describe("ghi chú tuyển do AI viết nháp", () => {
  it("dựng thành các mục, bỏ ký hiệu định dạng", () => {
    expect(
      assembleBrief(out({ mustHave: ["**3 năm** Java"], askCandidate: ["- Bạn đã làm Java mấy năm?"] }), SOURCE),
    ).toBe("Tiêu chí quan trọng nhất:\n- 3 năm Java\n\nNên hỏi ứng viên:\n- Bạn đã làm Java mấy năm?");
  });

  it("bỏ con số lạ, liên hệ, đường dẫn, tên người, phân biệt đối xử và thu tiền", () => {
    const text = assembleBrief(
      out({
        pitch: ["Lương 40 triệu", "Gọi 0912 345 678", "Xem congty.vn/tuyen-dung", "Gặp anh Nguyễn Văn Nam"],
        niceToHave: ["Chỉ tuyển nam", "Ứng viên đặt cọc trước khi nhận việc"],
      }),
      SOURCE,
    );
    expect(text).toBe("Tiêu chí quan trọng nhất:\n- Biết lập trình Java");
  });

  it("bản nháp luôn lưu được: không quá dài, qua kiểm tra của ô ghi chú", () => {
    const long = Array.from({ length: 5 }, () => "Tiêu chí rất dài ".repeat(20));
    const text = assembleBrief(
      out({ mustHave: long, niceToHave: long, whereToLook: long, askCandidate: long, pitch: long }),
      SOURCE,
    );
    expect(text.length).toBeLessThanOrEqual(BRIEF_MAX);
    expect(checkStatusNote(text)).toBeNull();
  });

  it("AI trả thiếu tiêu chí chính thì coi là hỏng", () => {
    expect(jobBriefOutputSchema.safeParse({ pitch: ["x"] }).success).toBe(false);
  });

  it("tên công ty bị bỏ khỏi nội dung gửi AI, kể cả ký tự đặc biệt", () => {
    expect(dropCompanyName("Làm tại ABC (Việt Nam) và abc (việt nam)", "ABC (Việt Nam)")).toBe(
      "Làm tại công ty và công ty",
    );
  });

  it.each([
    ["Công ty TNHH Sao Mai", "Sao Mai là nơi làm việc", "Sao Mai"],
    ["Công ty CP Sao Mai Corp (SMC)", "SMC tuyển dụng, Sao Mai mở rộng", "SMC"],
    ["Công ty TNHH Sao Mai".normalize("NFD"), "Vào Sao Mai làm", "Sao Mai"],
    ["Công ty TNHH Sao Mai", "Vào Sao\u00a0Mai và Sao  Mai và Sao\u200b Mai", "Mai"],
    ["Công ty TNHH Sao Mai", "Xem saomai.io hoặc tuyendung.saomai.net", "saomai"],
  ])("bỏ cả tên gọi tắt, tên miền và cách viết khác: %s", (company, text, leak) => {
    expect(dropCompanyName(text, company)).not.toContain(leak);
  });

  it("tên công ty ngắn không xoá nhầm chữ thường", () => {
    expect(dropCompanyName("Giữ an toàn, đan len", "Công ty An")).toBe("Giữ an toàn, đan len");
    expect(dropCompanyName("Viết unit test, ASP.NET, Node.js", "Công ty IT")).toBe("Viết unit test, ASP.NET, Node.js");
  });

  it.each([
    "Được đóng bảo hiểm đầy đủ, thưởng tháng lương thứ mười ba",
    "Thu nhập lên tới vài chục triệu",
    "Công ty hàng đầu Việt Nam",
    "Thưởng 3 tháng lương",
    "Tìm nhân sự đang làm ở FPT, Viettel",
    "Liên hệ Nguyễn Văn Nam",
    "Bạn đã có gia đình chưa?",
    "Bạn bao nhiêu tuổi?",
    "Bạn quê ở đâu?",
    "Bạn có đang mang thai không?",
    "Xin số CCCD của ứng viên",
    "Gặp chị Lan để hỏi thêm".normalize("NFD"),
  ])("bỏ dữ kiện tin không nêu và câu hỏi riêng tư: %s", (line) => {
    for (const key of ["whereToLook", "askCandidate", "pitch"])
      expect(assembleBrief(out({ [key]: [line] }), SOURCE)).toBe("Tiêu chí quan trọng nhất:\n- Biết lập trình Java");
  });

  it("giữ dòng hữu ích có nguồn trong tin", () => {
    const text = assembleBrief(
      out({ whereToLook: ["Cộng đồng Java Developer tại Việt Nam"], pitch: ["Có thưởng theo dự án"] }),
      `${SOURCE} Làm việc tại Việt Nam.`,
    );
    expect(text).toContain("Cộng đồng Java Developer");
    expect(text).toContain("thưởng theo dự án");
  });

  it("bỏ dòng có tên người không kèm kính ngữ, giữ TP. Hồ Chí Minh; giữ được tên vị trí có gạch nối", () => {
    expect(dropPersonLines("Báo cáo cho Nguyễn Văn Nam\nLàm ở Hồ Chí Minh")).toBe("Làm ở Hồ Chí Minh");
    for (const title of ["Trợ lý Giám đốc - Hà Nội", "Lập trình viên Mobile – Flutter", "Key Account - Miền Bắc"])
      expect(scrubSourceText(titleForScrub(title))).toContain(title.split(/ [-–] /)[1]);
  });
});
