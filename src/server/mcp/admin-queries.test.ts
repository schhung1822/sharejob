import { describe, expect, it } from "vitest";
import { settingSchemas } from "@/server/settings";
import {
  effectiveLimit,
  isExpired,
  isSuspicious,
  normalizeKeyLimits,
  parseKeySort,
  parseKeyStatus,
  shortHash,
  vnDayKey,
  zodIssuesToVi,
} from "./admin-queries";

describe("nghi lạm dụng", () => {
  it("chỉ cảnh báo khi vượt ngưỡng (không tính bằng)", () => {
    expect(isSuspicious(15, 15)).toBe(false);
    expect(isSuspicious(16, 15)).toBe(true);
    expect(isSuspicious(0, 1)).toBe(false);
  });
});

describe("hạn mức & hết hạn", () => {
  it("hạn mức riêng ưu tiên, null thì theo cài đặt", () => {
    expect(effectiveLimit(null, 300)).toBe(300);
    expect(effectiveLimit(undefined, 300)).toBe(300);
    expect(effectiveLimit(50, 300)).toBe(50);
  });
  it("isExpired", () => {
    const now = new Date("2026-11-09T10:00:00Z");
    expect(isExpired(null, now)).toBe(false);
    expect(isExpired("2026-11-09T09:59:59Z", now)).toBe(true);
    expect(isExpired(new Date("2026-11-10T00:00:00Z"), now)).toBe(false);
  });
  it("vnDayKey theo giờ Việt Nam", () => {
    expect(vnDayKey(new Date("2026-11-09T17:30:00Z"))).toBe("2026-11-10");
    expect(vnDayKey(new Date("2026-11-09T16:59:00Z"))).toBe("2026-11-09");
  });
});

describe("normalizeKeyLimits", () => {
  const now = new Date("2026-11-09T03:00:00Z"); // 10:00 giờ VN

  it("ô trống → null (theo cài đặt), chuỗi số → số", () => {
    const r = normalizeKeyLimits({ id: "k1", dailyLimit: "", perMinuteLimit: " 20 ", expiresAt: "" }, now);
    expect(r).toEqual({ ok: true, data: { id: "k1", dailyLimit: null, perMinuteLimit: 20, expiresAt: null } });
  });

  it("ngày hết hạn → 23:59:59 giờ VN của ngày đó; hôm nay vẫn hợp lệ", () => {
    const r = normalizeKeyLimits({ id: "k1", dailyLimit: 100, perMinuteLimit: null, expiresAt: "2026-11-09" }, now);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.expiresAt?.toISOString()).toBe("2026-11-09T16:59:59.999Z");
  });

  it("từ chối ngày đã qua", () => {
    const r = normalizeKeyLimits({ id: "k1", dailyLimit: null, perMinuteLimit: null, expiresAt: "2026-11-08" }, now);
    expect(r).toEqual({ ok: false, fieldErrors: { expiresAt: "Ngày hết hạn phải từ hôm nay trở đi." } });
  });

  it("lỗi tiếng Việt theo trường", () => {
    const r = normalizeKeyLimits({ id: "k1", dailyLimit: "0", perMinuteLimit: "1.5", expiresAt: "09/11/2026" }, now);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fieldErrors.dailyLimit).toBe("Tối thiểu 1 lượt/ngày.");
      expect(r.fieldErrors.perMinuteLimit).toBe("Cần nhập số nguyên.");
      expect(r.fieldErrors.expiresAt).toBe("Ngày hết hạn chưa đúng định dạng.");
    }
  });

  it("chữ không phải số", () => {
    const r = normalizeKeyLimits({ id: "k1", dailyLimit: "abc", perMinuteLimit: null, expiresAt: null }, now);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.dailyLimit).toBe("Cần nhập số nguyên.");
  });
});

describe("zodIssuesToVi với schema Cài đặt", () => {
  it("dịch lỗi số, chuỗi rỗng, regex tên prompt", () => {
    const r = settingSchemas.mcp.safeParse({
      maxKeysPerUser: 11,
      dailyLimit: 0,
      perMinuteLimit: null,
      serverName: "",
      prompts: [{ name: "Sai Ten", title: "x", content: "y" }],
    });
    expect(r.success).toBe(false);
    if (r.success) return;
    const e = zodIssuesToVi(r.error.issues);
    expect(e.maxKeysPerUser).toBe("Tối đa 10.");
    expect(e.dailyLimit).toBe("Tối thiểu 1.");
    expect(e.perMinuteLimit).toBe("Cần nhập số nguyên.");
    expect(e.serverName).toBe("Không được để trống.");
    expect(e["prompts.0.name"]).toBe("Tên chỉ gồm chữ thường a-z, số, - và _ (2-40 ký tự).");
  });

  it("độ dài chuỗi", () => {
    const r = settingSchemas.mcp.safeParse({ prompts: [{ name: "ok", title: "t".repeat(81), content: "c" }] });
    expect(r.success).toBe(false);
    if (!r.success) expect(zodIssuesToVi(r.error.issues)["prompts.0.title"]).toBe("Tối đa 80 ký tự.");
  });
});

describe("tham số URL", () => {
  it("sort / status lạ → mặc định", () => {
    expect(parseKeySort("nhieu-luot")).toBe("nhieu-luot");
    expect(parseKeySort("drop table")).toBe("moi-tao");
    expect(parseKeyStatus("EXPIRED")).toBe("EXPIRED");
    expect(parseKeyStatus("active")).toBeUndefined();
  });
  it("shortHash chỉ lộ 6 ký tự", () => {
    expect(shortHash("abcdef123456")).toBe("abcdef");
    expect(shortHash(null)).toBe("-");
  });
});
