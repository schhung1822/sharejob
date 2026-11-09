import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/server/settings", () => ({ getSetting: vi.fn() }));

import {
  attemptsLeft,
  cooldownRemainingSec,
  generateOtp,
  isOtpExpired,
  isVietnamMobile,
  normalizeOtpInput,
  otpHash,
  otpMatches,
  otpTarget,
} from "./otp";
import { normalizePhone } from "@/lib/crypto";

describe("generateOtp", () => {
  it("đúng độ dài, chỉ gồm chữ số", () => {
    for (const len of [4, 6, 8]) {
      for (let i = 0; i < 200; i++) {
        const code = generateOtp(len);
        expect(code).toMatch(new RegExp(`^\\d{${len}}$`));
      }
    }
  });

  it("giới hạn độ dài trong khoảng 4-8", () => {
    expect(generateOtp(2)).toHaveLength(4);
    expect(generateOtp(12)).toHaveLength(8);
  });

  it("không lặp lại một mã duy nhất (ngẫu nhiên)", () => {
    const codes = new Set(Array.from({ length: 50 }, () => generateOtp(6)));
    expect(codes.size).toBeGreaterThan(40);
  });
});

describe("otpHash / otpMatches", () => {
  it("đúng mã + đúng id → khớp", () => {
    const h = otpHash("abc", "123456");
    expect(otpMatches("abc", "123456", h)).toBe(true);
  });

  it("sai mã hoặc sai id → không khớp", () => {
    const h = otpHash("abc", "123456");
    expect(otpMatches("abc", "123457", h)).toBe(false);
    expect(otpMatches("abd", "123456", h)).toBe(false);
  });

  it("hash không chứa mã gốc và khác nhau theo id", () => {
    const h = otpHash("abc", "123456");
    expect(h).not.toContain("123456");
    expect(otpHash("xyz", "123456")).not.toBe(h);
  });

  it("hash lỗi định dạng → không khớp, không ném lỗi", () => {
    expect(otpMatches("abc", "123456", "deadbeef")).toBe(false);
    expect(otpMatches("abc", "123456", "")).toBe(false);
  });
});

describe("hết hạn & số lần thử", () => {
  const now = new Date("2026-11-09T03:00:00Z");

  it("isOtpExpired", () => {
    expect(isOtpExpired(new Date(now.getTime() + 1000), now)).toBe(false);
    expect(isOtpExpired(now, now)).toBe(true);
    expect(isOtpExpired(new Date(now.getTime() - 1), now)).toBe(true);
  });

  it("attemptsLeft", () => {
    expect(attemptsLeft(0, 5)).toBe(5);
    expect(attemptsLeft(4, 5)).toBe(1);
    expect(attemptsLeft(5, 5)).toBe(0);
    expect(attemptsLeft(9, 5)).toBe(0);
  });
});

describe("cooldownRemainingSec", () => {
  const now = new Date("2026-11-09T03:00:00Z");

  it("chưa gửi lần nào → 0", () => {
    expect(cooldownRemainingSec(null, 60, now)).toBe(0);
  });

  it("vừa gửi → còn chờ, làm tròn lên", () => {
    expect(cooldownRemainingSec(new Date(now.getTime() - 10_500), 60, now)).toBe(50);
    expect(cooldownRemainingSec(now, 60, now)).toBe(60);
  });

  it("đã qua thời gian chờ → 0", () => {
    expect(cooldownRemainingSec(new Date(now.getTime() - 61_000), 60, now)).toBe(0);
  });
});

describe("SĐT & mã nhập", () => {
  it("chỉ nhận số di động VN 10 số đầu 03/05/07/08/09", () => {
    for (const ok of ["0912345678", "0312345678", "0512345678", "0712345678", "0812345678"])
      expect(isVietnamMobile(ok)).toBe(true);
    for (const bad of ["0212345678", "091234567", "09123456789", "1912345678", "0412345678", ""])
      expect(isVietnamMobile(bad)).toBe(false);
  });

  it("chuẩn hoá +84 trước khi kiểm tra", () => {
    expect(isVietnamMobile(normalizePhone("+84 912 345 678"))).toBe(true);
  });

  it("otpTarget chuẩn hoá theo kênh", () => {
    expect(otpTarget("EMAIL", "  Ten@Mail.COM ").value).toBe("ten@mail.com");
    expect(otpTarget("ZNS", "+84 912-345-678").value).toBe("0912345678");
    expect(otpTarget("ZNS", "0912345678").hash).toBe(otpTarget("ZNS", "84912345678").hash);
  });

  it("normalizeOtpInput bỏ khoảng trắng/ký tự lạ", () => {
    expect(normalizeOtpInput(" 123 456 ")).toBe("123456");
    expect(normalizeOtpInput("12-34-56")).toBe("123456");
  });
});
