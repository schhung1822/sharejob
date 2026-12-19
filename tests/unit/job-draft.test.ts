import { describe, expect, it } from "vitest";
import { assembleDraft, jobDraftInputSchema, jobDraftOutputSchema, stripLinks } from "@/lib/job-draft";

/* AI viết nháp tin tuyển dụng: đầu vào chỉ là thông tin công việc, đầu ra không được thêm dữ kiện. */

const source = { title: "Kế toán tổng hợp", notes: "Làm sổ sách, khai thuế. Thưởng cuối năm.", experienceYears: "2" };
const out = (o: unknown) => jobDraftOutputSchema.parse(o);

describe("assembleDraft", () => {
  it("dựng đoạn mở đầu và danh sách, bỏ ký hiệu định dạng của AI", () => {
    const d = assembleDraft(
      out({
        intro: "**Phụ trách** kế toán.",
        duties: ["- Làm sổ sách", "1. Khai thuế"],
        requirements: ["Kinh nghiệm 2 năm"],
        benefits: ["Thưởng cuối năm"],
      }),
      source,
    );
    expect(d.description).toBe("Phụ trách kế toán.\n\n- Làm sổ sách\n- Khai thuế");
    expect(d.requirements).toBe("- Kinh nghiệm 2 năm");
    expect(d.benefits).toBe("- Thưởng cuối năm");
  });

  it("bỏ dòng có con số người đăng không nhập, liên hệ, đường dẫn hay yêu cầu phân biệt đối xử", () => {
    const d = assembleDraft(
      out({
        duties: ["Quản lý 15 nhân viên", "Gửi hồ sơ tới [email]", "Xem www.congty.vn", "Đối chiếu công nợ"],
        requirements: ["Chỉ tuyển nữ, dưới 30 tuổi", "Cẩn thận"],
      }),
      source,
    );
    expect(d.description).toBe("- Đối chiếu công nợ");
    expect(d.requirements).toBe("- Cẩn thận");
  });

  it("từ 'hỗ trợ khách hàng' trong ý chính không mở khoá quyền lợi AI tự nghĩ ra", () => {
    const d = assembleDraft(out({ duties: ["Trả lời khách"], benefits: ["Hỗ trợ ăn trưa", "Thưởng quý"] }), {
      ...source,
      notes: "Hỗ trợ khách hàng, có thưởng",
    });
    expect(d.benefits).toBe("- Thưởng quý");
  });

  it("câu hứa quyền lợi chèn vào đoạn mở đầu hay công việc bị bỏ, việc thật vẫn giữ", () => {
    const d = assembleDraft(
      out({
        intro: "Bạn được đóng bảo hiểm và thưởng quý.",
        duties: ["Tính lương tháng cho nhân viên", "Đào tạo người mới", "Được hưởng thu nhập hấp dẫn"],
      }),
      { ...source, notes: "Làm lương, kèm người mới" },
    );
    expect(d.description).toBe("- Tính lương tháng cho nhân viên\n- Đào tạo người mới");
  });

  it("ý chính nói 'không có' thì không mở khoá, và quyền lợi ghép thêm bị bỏ", () => {
    const d = assembleDraft(
      out({ duties: ["Làm sổ"], benefits: ["Bảo hiểm đầy đủ", "Thưởng quý, xe công ty", "Thưởng theo doanh số"] }),
      { ...source, notes: "Không có bảo hiểm, có thưởng" },
    );
    expect(d.benefits).toBe("- Thưởng theo doanh số");
  });

  it("đường dẫn trần bị bỏ, tên công nghệ và email không bị cắt nhầm", () => {
    expect(stripLinks("Xem bit.ly/abc hoặc congty.vn")).toBe("Xem [liên kết] hoặc [liên kết]");
    expect(stripLinks("Node.js, ASP.NET, Socket.IO, a@congty.vn")).toBe("Node.js, ASP.NET, Socket.IO, a@congty.vn");
    const d = assembleDraft(out({ duties: ["Gửi về [liên kết]", "Xem congty.vn", "Viết Node.js"] }), source);
    expect(d.description).toBe("- Viết Node.js");
  });

  it("người đăng không nhắc quyền lợi thì AI không được tự hứa thay", () => {
    const d = assembleDraft(out({ duties: ["Làm sổ sách"], benefits: ["Bảo hiểm đầy đủ"] }), {
      ...source,
      notes: "Làm sổ sách",
    });
    expect(d.benefits).toBe("");
  });
});

describe("đầu vào và đầu ra", () => {
  const input = { title: "Kế toán tổng hợp", level: "junior", type: "full-time" };

  it("từ chối ô ý chính có số CCCD và tên vị trí quá ngắn", () => {
    expect(jobDraftInputSchema.safeParse(input).success).toBe(true);
    expect(jobDraftInputSchema.safeParse({ ...input, notes: "CCCD 012345678901" }).success).toBe(false);
    expect(jobDraftInputSchema.safeParse({ ...input, title: "KT" }).success).toBe(false);
  });

  it("đầu ra không có công việc lẫn yêu cầu thì sai schema (để thử lại hoặc chuyển nhà cung cấp)", () => {
    expect(jobDraftOutputSchema.safeParse({ intro: "Xin chào" }).success).toBe(false);
  });
});
