import { describe, expect, it } from "vitest";
import { containsIdNumber, findIdNumberPath } from "@/lib/sensitive-id";

describe("phát hiện số CCCD/CMND/hộ chiếu", () => {
  it("bắt CCCD 12 số (liền và có dấu phân cách)", () => {
    for (const t of ["001234567890", "Số: 001 234 567 890", "079-123-456-789", "036.201.234.567"]) {
      expect(containsIdNumber(t), t).toBe(true);
    }
  });

  it("bắt CMND 9 số, số định danh, hộ chiếu khi có từ khoá", () => {
    for (const t of [
      "CMND: 123456789",
      "Số CCCD 0123456789",
      "Hộ chiếu số C1234567",
      "passport no. B7654321",
      "căn cước 012345678",
    ]) {
      expect(containsIdNumber(t), t).toBe(true);
    }
  });

  it("không chặn nhầm số tiền, số điện thoại, năm, chỉ số thành tích", () => {
    for (const t of [
      "Quản lý ngân sách 100.000.000.000 đồng",
      "Doanh thu 125 000 000 000 đồng",
      "Liên hệ 0912 345 678",
      "+84 912 345 678",
      "Giai đoạn 2019 - 2024, tăng 35% khách hàng",
      "Mã số thuế công ty 0312345678",
      "Đạt 1.250.000 lượt xem",
    ]) {
      expect(containsIdNumber(t), t).toBe(false);
    }
  });

  it("trả về đường dẫn ô chứa số giấy tờ, bỏ qua khoá được loại trừ", () => {
    const profile = {
      fullName: "Lê Minh Châu",
      experience: [{ company: "Công ty A", bullets: ["Chạy quảng cáo", "CCCD 001234567890"] }],
      avatar: "data:image/png;base64,001234567890",
    };
    expect(findIdNumberPath(profile, new Set(["avatar"]))).toBe("experience.0.bullets.1");
    expect(findIdNumberPath({ fullName: "A", avatar: "001234567890" }, new Set(["avatar"]))).toBeNull();
  });
});
