import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  BUSINESS_TYPES,
  IDENTITY_MIN_DOC_VERSION,
  collaboratorIdConsentText,
  householdIdConsentText,
  idNumberField,
  identityClosedMessage,
  maskIdNumber,
  normalizeIdNumber,
} from "@/lib/identity-id";
import { containsIdNumber } from "@/lib/sensitive-id";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

describe("normalizeIdNumber - số CCCD 12 số", () => {
  it("nhận 12 số bắt đầu bằng 0, bỏ khoảng trắng, dấu chấm, gạch ngang", () => {
    expect(normalizeIdNumber("012345678901")).toBe("012345678901");
    expect(normalizeIdNumber(" 012 345 678 901 ")).toBe("012345678901");
    expect(normalizeIdNumber("012.345.678.901")).toBe("012345678901");
    expect(normalizeIdNumber("012-345-678-901")).toBe("012345678901");
  });

  it("từ chối CMND 9 số, hộ chiếu, số sai độ dài, chữ lẫn vào, số không bắt đầu bằng 0", () => {
    for (const bad of ["123456789", "B1234567", "01234567890", "0123456789012", "01234567890a", "112345678901", ""])
      expect(normalizeIdNumber(bad)).toBeNull();
  });
});

describe("maskIdNumber", () => {
  it("chỉ còn 3 số cuối, không lộ phần đầu", () => {
    const m = maskIdNumber("012345678901");
    expect(m.endsWith("901")).toBe(true);
    expect(m).not.toMatch(/\d{4}/);
    expect(m).toHaveLength(12);
  });
});

describe("idNumberField", () => {
  it("để trống được (nơi dùng quyết định có bắt buộc không); sai định dạng thì báo lỗi tiếng Việt", () => {
    expect(idNumberField.safeParse("").success).toBe(true);
    expect(idNumberField.safeParse("012 345 678 901").success).toBe(true);
    const bad = idNumberField.safeParse("123");
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.error.issues[0]!.message).toContain("12 chữ số");
  });
});

describe("câu đồng ý", () => {
  it("hộ kinh doanh: nêu tên pháp nhân và số ngày lưu tối đa, và nói rõ những gì KHÔNG làm", () => {
    const t = householdIdConsentText("Công ty Ví Dụ", 30);
    expect(t).toContain("Công ty Ví Dụ");
    expect(t).toContain("30 ngày");
    expect(t).toMatch(/Chỉ chủ sở hữu hệ thống xem được/);
    expect(t).toMatch(/không gửi cho AI hay nhà tuyển dụng, không dùng cho tin quảng cáo/);
  });

  it("đổi số ngày hay tên pháp nhân thì câu và mã băm đều đổi (người dùng phải đồng ý lại)", () => {
    expect(householdIdConsentText("A", 30)).not.toBe(householdIdConsentText("A", 31));
    expect(householdIdConsentText("A", 30)).not.toBe(householdIdConsentText("B", 30));
    expect(sha(householdIdConsentText("A", 30))).not.toBe(sha(householdIdConsentText("A", 31)));
  });

  it("đổi số tháng lưu của cộng tác viên thì câu và mã băm đều đổi", () => {
    expect(collaboratorIdConsentText("A", 12)).not.toBe(collaboratorIdConsentText("A", 13));
    expect(sha(collaboratorIdConsentText("A", 12))).not.toBe(sha(collaboratorIdConsentText("A", 13)));
  });

  it("cộng tác viên: nêu tên pháp nhân, người xem, quyền xoá, và nói rõ những gì KHÔNG làm", () => {
    const t = collaboratorIdConsentText("Công ty Ví Dụ", 12);
    expect(t).toContain("Công ty Ví Dụ");
    expect(t).toMatch(/sau tối đa 12 tháng/);
    expect(t).toMatch(/mã băm một chiều/);
    expect(t).toMatch(/Chỉ chủ sở hữu hệ thống xem được/);
    expect(t).toMatch(/tôi xoá được bất cứ lúc nào/);
    expect(t).toMatch(/không gửi cho AI hay nhà tuyển dụng, không dùng cho tin quảng cáo/);
  });

  // Mã băm của câu đang hiển thị được lưu làm bằng chứng đồng ý. Test này GHIM câu hiện tại: sửa chữ là đổi nội dung đồng ý -
  // phải cân nhắc người dùng đồng ý lại, sửa Chính sách bảo mật cho khớp (xem CLAUDE.md mục 7), rồi mới cập nhật mã băm ở đây.
  it("ghim mã băm câu đồng ý hiện hành (đổi chữ = đổi nội dung đồng ý)", () => {
    expect(sha(householdIdConsentText("Công ty Ví Dụ", 30))).toBe(
      "dc8c545831de02dfa6bb0293c0f9859f9c192f2eeebfda4fc3f27d91f4d2a6b2",
    );
    expect(sha(collaboratorIdConsentText("Công ty Ví Dụ", 12))).toBe(
      "f210a1378cc18fede235031292bfb9ad9e923b5fa78ac2584f96555fb742ad3e",
    );
  });
});

describe("hằng số và lời báo", () => {
  it("chỉ hai loại hình; bản văn bản tối thiểu là 1.6.0", () => {
    expect([...BUSINESS_TYPES]).toEqual(["COMPANY", "HOUSEHOLD"]);
    expect(IDENTITY_MIN_DOC_VERSION).toBe("1.6.0");
  });

  it("lời báo khi bước đóng có đủ ba lý do và đều bằng tiếng Việt", () => {
    for (const r of ["disabled", "docs", "company"] as const) expect(identityClosedMessage(r)).toMatch(/quay lại sau/);
  });

  it("ô văn bản tự do vẫn chặn số CCCD: ngoại lệ chỉ ở hai ô chuyên dụng", () => {
    expect(containsIdNumber("số của tôi là 012345678901")).toBe(true);
  });
});
