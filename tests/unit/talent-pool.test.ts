import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  parsePoolFilter,
  POOL_MAX_FIELDS,
  POOL_MAX_PROVINCES,
  poolDaysLeft,
  poolExpiry,
  poolHref,
  poolState,
  TALENT_POOL_SCOPE,
  talentPoolConsentText,
  talentPoolInputSchema,
  scrubContactText,
} from "@/lib/talent-pool";

const base = { seeking: "ACTIVE", fields: ["cong-nghe-thong-tin"], provinces: [], agree: true, consentHash: "x" };

describe("kho ứng viên: kiểm tra đầu vào", () => {
  it("nhận lựa chọn hợp lệ", () => {
    expect(talentPoolInputSchema.safeParse(base).success).toBe(true);
    expect(talentPoolInputSchema.safeParse({ ...base, seeking: "OPEN", agree: false }).success).toBe(true);
  });

  it("bắt buộc tình trạng và ít nhất một ngành", () => {
    expect(talentPoolInputSchema.safeParse({ ...base, seeking: "" }).success).toBe(false);
    expect(talentPoolInputSchema.safeParse({ ...base, seeking: "CLOSED" }).success).toBe(false);
    expect(talentPoolInputSchema.safeParse({ ...base, fields: [] }).success).toBe(false);
  });

  it("giới hạn số ngành và số nơi làm việc", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => `muc-${i}`);
    expect(talentPoolInputSchema.safeParse({ ...base, fields: many(POOL_MAX_FIELDS) }).success).toBe(true);
    expect(talentPoolInputSchema.safeParse({ ...base, fields: many(POOL_MAX_FIELDS + 1) }).success).toBe(false);
    expect(talentPoolInputSchema.safeParse({ ...base, provinces: many(POOL_MAX_PROVINCES) }).success).toBe(true);
    expect(talentPoolInputSchema.safeParse({ ...base, provinces: many(POOL_MAX_PROVINCES + 1) }).success).toBe(false);
  });

  it("không nhận chữ tự do ở ngành và nơi làm việc", () => {
    expect(talentPoolInputSchema.safeParse({ ...base, fields: ["Nguyễn Văn A"] }).success).toBe(false);
    expect(talentPoolInputSchema.safeParse({ ...base, provinces: ["a@b.vn"] }).success).toBe(false);
    expect(talentPoolInputSchema.safeParse({ ...base, fields: ["0912345678 "] }).success).toBe(false);
  });
});

describe("kho ứng viên: câu đồng ý", () => {
  const text = talentPoolConsentText("Công ty TNHH Ví Dụ", 12);

  it("nêu đủ ai xem, để làm gì, bao lâu và cách rời", () => {
    expect(text).toContain("Công ty TNHH Ví Dụ");
    expect(text).toContain("chuyên viên tuyển dụng của sharejob.vn");
    expect(text).toContain("12 tháng");
    expect(text).toContain("rời kho ứng viên bất cứ lúc nào");
    expect(text).toContain("không gồm ảnh và năm sinh");
    expect(text).toContain("không được gửi cho AI");
    // Nhãn phân loại (F-401) hiện cho chuyên viên ở danh sách kho nên phải có trong câu
    expect(text).toContain("nhãn cấp bậc và nhóm ứng viên của hồ sơ");
    expect(text).toContain("không được chuyển cho nhà tuyển dụng hay cộng tác viên");
  });

  it("số tháng đổi thì câu (và mã băm) đổi", () => {
    expect(talentPoolConsentText("A", 6)).not.toBe(talentPoolConsentText("A", 12));
  });

  it("mã băm của câu hiện tại được ghim: đổi chữ là đổi nội dung đồng ý", () => {
    // Đổi câu thì phải: sửa mã băm này, sửa Chính sách bảo mật cho khớp, và tăng TALENT_POOL_SCOPE nếu mở rộng cách dùng
    expect(createHash("sha256").update(text).digest("hex")).toBe(
      "f21c3f889e00cd6be0d69eb57f55651ecfbb3052661f1fe76aab291acb89f3ca",
    );
    expect(TALENT_POOL_SCOPE).toBe(1);
  });
});

describe("kho ứng viên: hạn và tình trạng", () => {
  it("hạn là đủ số tháng kể từ lúc đồng ý", () => {
    expect(poolExpiry(new Date("2027-01-15T03:00:00.000Z"), 12).toISOString()).toBe("2028-01-15T03:00:00.000Z");
    expect(poolExpiry(new Date("2027-11-30T03:00:00.000Z"), 3).toISOString()).toBe("2028-02-29T03:00:00.000Z");
    // Ngày 31 không nhảy sang tháng kế nữa
    expect(poolExpiry(new Date("2027-01-31T03:00:00.000Z"), 1).toISOString()).toBe("2027-02-28T03:00:00.000Z");
  });

  it("hết hạn thắng mọi tình trạng khác; phạm vi cũ thì phải đồng ý lại", () => {
    const now = new Date("2027-06-01T00:00:00.000Z");
    const later = new Date("2027-07-01T00:00:00.000Z");
    const earlier = new Date("2027-05-01T00:00:00.000Z");
    expect(poolState({ scope: TALENT_POOL_SCOPE, expiresAt: later }, now)).toBe("active");
    expect(poolState({ scope: TALENT_POOL_SCOPE - 1, expiresAt: later }, now)).toBe("reconsent");
    expect(poolState({ scope: TALENT_POOL_SCOPE, expiresAt: earlier }, now)).toBe("expired");
    expect(poolState({ scope: TALENT_POOL_SCOPE, expiresAt: now }, now)).toBe("expired");
  });

  it("số ngày còn lại làm tròn lên và không âm", () => {
    const now = new Date("2027-06-01T00:00:00.000Z");
    expect(poolDaysLeft(new Date("2027-06-01T01:00:00.000Z"), now)).toBe(1);
    expect(poolDaysLeft(new Date("2027-06-11T00:00:00.000Z"), now)).toBe(10);
    expect(poolDaysLeft(new Date("2027-05-01T00:00:00.000Z"), now)).toBe(0);
  });
});

describe("kho ứng viên: bộ lọc của màn quản trị", () => {
  it("chỉ nhận giá trị hợp lệ, phần còn lại bỏ qua", () => {
    expect(parsePoolFilter({ "tinh-trang": "active", nganh: "ke-toan", tinh: "ha-noi" })).toEqual({
      seeking: "ACTIVE",
      field: "ke-toan",
      province: "ha-noi",
      level: null,
      segment: null,
    });
    expect(parsePoolFilter({ "tinh-trang": "x", nganh: "Kế toán", tinh: ["da-nang", "hue"] })).toEqual({
      seeking: null,
      field: null,
      province: "da-nang",
      level: null,
      segment: null,
    });
    expect(parsePoolFilter({})).toEqual({ seeking: null, field: null, province: null, level: null, segment: null });
    // Nhãn phân loại chỉ nhận mã có trong danh sách
    expect(parsePoolFilter({ "cap-bac": "senior", nhom: "technician" })).toMatchObject({
      level: "senior",
      segment: "technician",
    });
    expect(parsePoolFilter({ "cap-bac": "boss", nhom: "vip" })).toMatchObject({ level: null, segment: null });
  });

  it("dựng link giữ bộ lọc, không có thông tin cá nhân", () => {
    const none = { seeking: null, field: null, province: null, level: null, segment: null } as const;
    expect(poolHref(none)).toBe("/admin/kho-ung-vien");
    expect(poolHref({ ...none, seeking: "OPEN", field: "ke-toan" }, 2)).toBe(
      "/admin/kho-ung-vien?tinh-trang=open&nganh=ke-toan&page=2",
    );
    expect(poolHref({ ...none, level: "middle", segment: "pro" })).toBe("/admin/kho-ung-vien?cap-bac=middle&nhom=pro");
  });
});

describe("che liên hệ trong phần nghề nghiệp xem trước", () => {
  it("che email, số điện thoại và đường dẫn trong chữ tự gõ", () => {
    const out = scrubContactText(
      "Liên hệ ha.nguyen@example.com hoặc 0912 345 678, xem github.com/ha-nguyen và https://ha.dev/cv, www.ha.vn",
    );
    expect(out).not.toMatch(/example\.com|0912|github\.com|ha\.dev|ha\.vn/);
    expect(out).toContain("[email]");
    expect(out).toContain("[liên kết]");
  });

  it("không đụng tên công nghệ và con số thành tích", () => {
    for (const s of [
      "Xây giao diện bằng ASP.NET, Node.js và Next.js cho 4 sản phẩm",
      "Đạt 115% chỉ tiêu doanh số năm 2025, quản lý nhóm 8 người",
      "Rút thời gian tải trang từ 4 giây còn 1,5 giây",
    ])
      expect(scrubContactText(s)).toBe(s);
  });
});
