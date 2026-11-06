import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/server/audit", () => ({ audit: vi.fn() }));

const { hashPassword, verifyPassword } = await import("@/server/auth/password");
const { passwordProblem } = await import("@/server/auth/password-rules");

describe("admin password", () => {
  it("hashes and verifies", async () => {
    const h = await hashPassword("Noti-Admin-2026!");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(h).not.toContain("Noti-Admin");
    expect(await verifyPassword("Noti-Admin-2026!", h)).toBe(true);
    expect(await verifyPassword("noti-admin-2026!", h)).toBe(false);
  });

  it("uses a random salt", async () => {
    expect(await hashPassword("Same-Pass-123")).not.toBe(await hashPassword("Same-Pass-123"));
  });

  it("rejects missing or malformed hashes", async () => {
    expect(await verifyPassword("x", null)).toBe(false);
    expect(await verifyPassword("x", "scrypt$abc")).toBe(false);
    expect(await verifyPassword("x", "scrypt$99999999$8$1$AA$AA")).toBe(false);
  });

  it("enforces strength rules", () => {
    expect(passwordProblem("Short1!")).toMatch(/ít nhất/);
    expect(passwordProblem("alllowercaseletters")).toMatch(/3 trong 4/);
    expect(passwordProblem("MyPassword-2026")).toMatch(/phổ biến/);
    expect(passwordProblem("Thanh-Nguyen-2026", "thanh@noti.vn")).toMatch(/tên email/);
    expect(passwordProblem("Gio-Thieu-Viec-2026")).toBeNull();
  });
});
