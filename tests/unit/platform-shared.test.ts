import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/server/messaging/transactional", () => ({ sendTransactional: vi.fn() }));
vi.mock("@/server/privacy/erase", () => ({ scheduleErase: vi.fn() }));
vi.mock("@/server/tracking/retention", () => ({ purgeOldAnalytics: vi.fn() }));

import { Markdown } from "@/components/markdown";
import { sanitizeAuditMeta, AUDIT_META_MAX_CHARS } from "@/server/audit";
import { parseSettingValue } from "@/server/settings";
import { warnedBeforeDeletion } from "@/server/maintenance";
import { isDayKey, startOfVnDay, toDateInputValue, vnDayEnd, vnDayStart } from "@/lib/format";
import { errorSummary, foldVi, isNextNavigationError, slugify } from "@/lib/utils";

describe("Markdown - không chạy HTML/URL nguy hiểm", () => {
  const html = (md: string) => renderToStaticMarkup(createElement(Markdown, { content: md }));

  it("không render HTML thô", () => {
    const out = html('<script>alert(1)</script><img src=x onerror="alert(1)">');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<img");
  });

  it("bỏ link javascript:/data:, giữ https/mailto", () => {
    const out = html("[a](javascript:alert(1)) [b](data:text/html,x) [c](https://noti.vn) [d](mailto:a@b.vn)");
    expect(out).not.toMatch(/javascript:/i);
    expect(out).not.toMatch(/href="data:/i);
    expect(out).toContain('href="https://noti.vn"');
    expect(out).toContain('href="mailto:a@b.vn"');
  });
});

describe("sanitizeAuditMeta", () => {
  it("BigInt → chuỗi, bỏ undefined, Error → message", () => {
    expect(sanitizeAuditMeta({ n: BigInt(5), u: undefined, e: new Error("x"), ok: 1 })).toEqual({
      n: "5",
      e: "x",
      ok: 1,
    });
  });
  it("meta quá lớn bị thay bằng tóm tắt", () => {
    const r = sanitizeAuditMeta({ big: "a".repeat(AUDIT_META_MAX_CHARS + 10) }) as Record<string, unknown>;
    expect(r.truncated).toBe(true);
    expect(r.keys).toEqual(["big"]);
  });
  it("vòng tham chiếu không làm ném lỗi", () => {
    const a: Record<string, unknown> = {};
    a.self = a;
    expect(sanitizeAuditMeta(a)).toEqual({ invalidMeta: true, keys: ["self"] });
  });
  it("undefined → undefined", () => expect(sanitizeAuditMeta(undefined)).toBeUndefined());
});

describe("parseSettingValue - trường sai chỉ về mặc định trường đó", () => {
  it("giữ mcp.enabled khi logRetentionDays vượt giới hạn mới", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const v = parseSettingValue("mcp", { enabled: true, dailyLimit: 50, logRetentionDays: 400 });
    expect(v.enabled).toBe(true);
    expect(v.dailyLimit).toBe(50);
    expect(v.logRetentionDays).toBe(30);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("logRetentionDays"));
    warn.mockRestore();
  });
  it("giá trị rỗng / không phải object → mặc định", () => {
    expect(parseSettingValue("features", undefined).allowSignup).toBe(true);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(parseSettingValue("features", "rác").allowSignup).toBe(true);
    warn.mockRestore();
  });
});

describe("warnedBeforeDeletion - chỉ xoá khi đã cảnh báo ≥ 30 ngày, sau lần đăng nhập cuối", () => {
  const now = new Date("2026-11-09T00:00:00Z");
  const day = (n: number) => new Date(now.getTime() - n * 86_400_000);
  it("cảnh báo 40 ngày trước, đăng nhập cuối 800 ngày trước → xoá", () => {
    expect(
      warnedBeforeDeletion({ lastLoginAt: day(800), createdAt: day(900), messageLogs: [{ createdAt: day(40) }] }, now),
    ).toBe(true);
  });
  it("cảnh báo mới 10 ngày → chưa xoá", () => {
    expect(
      warnedBeforeDeletion({ lastLoginAt: day(800), createdAt: day(900), messageLogs: [{ createdAt: day(10) }] }, now),
    ).toBe(false);
  });
  it("cảnh báo cũ TRƯỚC lần đăng nhập gần nhất → không xoá (phải cảnh báo lại)", () => {
    expect(
      warnedBeforeDeletion({ lastLoginAt: day(35), createdAt: day(900), messageLogs: [{ createdAt: day(60) }] }, now),
    ).toBe(false);
  });
  it("chưa từng cảnh báo → không xoá; chưa đăng nhập thì so với ngày tạo", () => {
    expect(warnedBeforeDeletion({ lastLoginAt: null, createdAt: day(900), messageLogs: [] }, now)).toBe(false);
    expect(
      warnedBeforeDeletion({ lastLoginAt: null, createdAt: day(900), messageLogs: [{ createdAt: day(31) }] }, now),
    ).toBe(true);
  });
});

describe("format - mốc ngày giờ VN", () => {
  it("startOfVnDay", () => {
    expect(startOfVnDay(new Date("2026-11-09T16:59:59Z")).toISOString()).toBe("2026-11-08T17:00:00.000Z");
    expect(startOfVnDay(new Date("2026-11-09T17:00:00Z")).toISOString()).toBe("2026-11-09T17:00:00.000Z");
    expect(toDateInputValue(new Date("2026-11-09T17:00:00Z"))).toBe("2026-11-10");
  });
  it("vnDayStart / vnDayEnd / isDayKey", () => {
    expect(vnDayStart("2026-11-09")?.toISOString()).toBe("2026-11-08T17:00:00.000Z");
    expect(vnDayEnd("2026-11-09")?.toISOString()).toBe("2026-11-09T16:59:59.999Z");
    expect(vnDayStart("2026-02-30")).toBeNull();
    expect(vnDayEnd("abc")).toBeNull();
    expect(isDayKey("2024-02-29")).toBe(true);
    expect(isDayKey("2025-02-29")).toBe(false);
    expect(isDayKey(20261109)).toBe(false);
  });
});

describe("utils", () => {
  it("foldVi / slugify", () => {
    expect(foldVi("Đặng Thị Ánh")).toBe("dang thi anh");
    expect(slugify("  Kỹ sư phần mềm (Senior)! ")).toBe("ky-su-phan-mem-senior");
    expect(slugify("Công nghệ thông tin", 9)).toBe("cong-nghe");
    expect(slugify("a b", 2)).toBe("a");
  });
  it("isNextNavigationError", () => {
    expect(isNextNavigationError({ digest: "NEXT_REDIRECT;push;/app;307;" })).toBe(true);
    expect(isNextNavigationError({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" })).toBe(true);
    expect(isNextNavigationError(new Error("x"))).toBe(false);
    expect(isNextNavigationError(null)).toBe(false);
  });
  it("errorSummary chỉ lấy dòng đầu có nội dung (không lộ tham số truy vấn Prisma)", () => {
    const e = Object.assign(new Error('\nInvalid `prisma.user.create()` invocation:\n{ data: { email: "a@b.vn" } }'), {
      code: "P2002",
    });
    const s = errorSummary(e);
    expect(s).toBe("Error P2002: Invalid `prisma.user.create()` invocation:");
    expect(s).not.toContain("a@b.vn");
    expect(errorSummary("x")).toBe("string");
  });
});
