import { describe, expect, it } from "vitest";
import { criteriaTarget, knowledgeSlug, lintSampleLine, matchesName, nameKey, pickFreeSlug } from "./write";

describe("knowledgeSlug", () => {
  it("bỏ dấu tiếng Việt và ký tự đặc biệt", () => {
    expect(knowledgeSlug("Nhân viên Kinh doanh B2B")).toBe("nhan-vien-kinh-doanh-b2b");
    expect(knowledgeSlug("  Kế toán tổng hợp / Đối soát ")).toBe("ke-toan-tong-hop-doi-soat");
    expect(knowledgeSlug("UI/UX Designer")).toBe("ui-ux-designer");
  });
  it("giới hạn 80 ký tự và không kết thúc bằng gạch", () => {
    const s = knowledgeSlug(`${"a".repeat(79)} b`);
    expect(s.length).toBeLessThanOrEqual(80);
    expect(s.endsWith("-")).toBe(false);
  });
  it("chuỗi không có chữ/số → rỗng", () => {
    expect(knowledgeSlug("!!! ---")).toBe("");
  });
});

describe("pickFreeSlug", () => {
  it("giữ nguyên khi chưa bị dùng", () => {
    expect(pickFreeSlug("content-writer", [])).toBe("content-writer");
  });
  it("thêm hậu tố -2, -3...", () => {
    expect(pickFreeSlug("content-writer", ["content-writer"])).toBe("content-writer-2");
    expect(pickFreeSlug("content-writer", ["content-writer", "content-writer-2"])).toBe("content-writer-3");
  });
  it("cắt bớt để slug có hậu tố vẫn ≤ 80 ký tự", () => {
    const base = "a".repeat(80);
    const s = pickFreeSlug(base, [base]);
    expect(s.length).toBeLessThanOrEqual(80);
    expect(s.endsWith("-2")).toBe(true);
  });
});

describe("nameKey / matchesName", () => {
  it("so khớp không dấu, không phân biệt hoa thường", () => {
    expect(nameKey("Chuyên viên  Tuyển dụng")).toBe("chuyen vien tuyen dung");
    const role = { name: "Chuyên viên Tuyển dụng", slug: "chuyen-vien-tuyen-dung", aliases: ["Recruiter", "TA"] };
    expect(matchesName(role, new Set([nameKey("chuyen vien tuyen dung")]))).toBe(true);
    expect(matchesName(role, new Set([nameKey("recruiter")]))).toBe(true);
    expect(matchesName(role, new Set([nameKey("chuyen-vien-tuyen-dung")]))).toBe(true);
    expect(matchesName(role, new Set([nameKey("HR Business Partner")]))).toBe(false);
  });
});

describe("criteriaTarget", () => {
  it("chỉ giữ khoá đúng phạm vi", () => {
    expect(criteriaTarget({ scope: "ROLE", fieldId: "f", roleId: "r", companyId: "c" })).toEqual({
      fieldId: null,
      roleId: "r",
      companyId: null,
    });
    expect(criteriaTarget({ scope: "FIELD", fieldId: "f", roleId: "r", companyId: null })).toEqual({
      fieldId: "f",
      roleId: null,
      companyId: null,
    });
    expect(criteriaTarget({ scope: "COMPANY", fieldId: "", roleId: "", companyId: "c" })).toEqual({
      fieldId: null,
      roleId: null,
      companyId: "c",
    });
  });
});

describe("lintSampleLine", () => {
  const codes = (s: string) => lintSampleLine(s).map((w) => w.code);

  it("câu chỉ có chỗ trống → không cảnh báo", () => {
    expect(codes("Phụ trách {{nhiem_vu}}, đạt {{ket_qua}} trong {{thoi_gian}}")).toEqual([]);
    expect(codes("")).toEqual([]);
  });
  it("thiếu chỗ trống", () => {
    expect(codes("Có tinh thần trách nhiệm cao")).toContain("no_placeholder");
  });
  it("chỗ trống viết sai", () => {
    expect(codes("Phụ trách {nhiem_vu}")).toContain("bad_placeholder");
    expect(codes("Đạt {{ket_qua}")).toContain("bad_placeholder");
  });
  it("số phần trăm, năm, con số cụ thể", () => {
    expect(codes("Tăng doanh thu 30% cho {{du_an}}")).toContain("percent");
    expect(codes("Từ 2022 phụ trách {{nhiem_vu}}")).toContain("year");
    expect(codes("Quản lý 15 khách hàng {{loai_khach_hang}}")).toContain("number");
    expect(codes("Tăng doanh thu 30% cho {{du_an}}")).not.toContain("number");
  });
  it("tên riêng viết hoa liên tiếp", () => {
    expect(codes("Làm việc tại Ngân Hàng Ánh Dương về {{mang_viec}}")).toContain("proper_noun");
    expect(codes("Quản lý {{so_luong}} khách hàng")).not.toContain("proper_noun");
  });
  it("số trong chỗ trống không bị tính", () => {
    expect(codes("Đạt {{ket_qua_2}} trong {{thoi_gian}}")).toEqual([]);
  });
});
