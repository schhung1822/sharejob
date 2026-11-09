import { describe, expect, it } from "vitest";
import { fillUrl, keyState, maskedConnectionUrl, URL_PLACEHOLDER, usagePercent } from "./key-view";

describe("keyState", () => {
  const now = new Date("2026-11-09T03:00:00Z");
  it("theo status + hạn", () => {
    expect(keyState({ status: "ACTIVE", expiresAt: null }, now)).toBe("active");
    expect(keyState({ status: "ACTIVE", expiresAt: new Date(now.getTime() + 1) }, now)).toBe("active");
    expect(keyState({ status: "ACTIVE", expiresAt: new Date(now.getTime() - 1) }, now)).toBe("expired");
    expect(keyState({ status: "SUSPENDED", expiresAt: null }, now)).toBe("suspended");
    expect(keyState({ status: "REVOKED", expiresAt: new Date(now.getTime() - 1) }, now)).toBe("revoked");
  });
});

describe("maskedConnectionUrl", () => {
  it("chỉ lộ phần đầu khoá", () => {
    const u = maskedConnectionUrl("https://cv.example.com/mcp", "mcp_ab12cd34");
    expect(u.startsWith("https://cv.example.com/mcp?key=mcp_ab12cd34")).toBe(true);
    expect(u).toContain("•");
  });
});

describe("usagePercent", () => {
  it("giới hạn 0-100", () => {
    expect(usagePercent(0, 300)).toBe(0);
    expect(usagePercent(150, 300)).toBe(50);
    expect(usagePercent(400, 300)).toBe(100);
    expect(usagePercent(1, 0)).toBe(100);
  });
});

describe("fillUrl", () => {
  it("thay mọi <URL>", () => {
    expect(fillUrl('a "<URL>" b <URL>', "https://x/mcp?key=k")).toBe('a "https://x/mcp?key=k" b https://x/mcp?key=k');
    expect(fillUrl("<URL>", null)).toBe(URL_PLACEHOLDER);
  });
});
