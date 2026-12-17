import { beforeEach, describe, expect, it, vi } from "vitest";

/* Server action lưu việc: phải đăng nhập, kiểm tra dữ liệu vào, hạn mức, rồi mới ghi. */

const m = vi.hoisted(() => ({
  assertUser: vi.fn(),
  saveJob: vi.fn(),
  unsaveJob: vi.fn(),
  hit: vi.fn(),
  getSetting: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/session", () => ({ assertUser: m.assertUser }));
vi.mock("@/server/rate-limit", () => ({ hitRateLimit: m.hit }));
vi.mock("@/server/settings", () => ({ getSetting: m.getSetting }));
vi.mock("@/server/savedjob/repo", () => ({ saveJob: m.saveJob, unsaveJob: m.unsaveJob }));

import { setSavedJobAction } from "@/server/savedjob/actions";

beforeEach(() => {
  vi.resetAllMocks();
  m.assertUser.mockResolvedValue({ id: "u1" });
  m.hit.mockResolvedValue({ ok: true });
  m.getSetting.mockResolvedValue({ savedJobsMax: 50 });
});

describe("setSavedJobAction", () => {
  it("lưu theo giới hạn trong cài đặt", async () => {
    const r = await setSavedJobAction({ postingId: "p1", saved: true });
    expect(r.ok).toBe(true);
    expect(m.saveJob).toHaveBeenCalledWith("u1", "p1", 50);
  });

  it("bỏ lưu không cần kiểm tra giới hạn", async () => {
    const r = await setSavedJobAction({ postingId: "p1", saved: false });
    expect(r.ok).toBe(true);
    expect(m.unsaveJob).toHaveBeenCalledWith("u1", "p1");
    expect(m.saveJob).not.toHaveBeenCalled();
  });

  it("chưa đăng nhập thì không ghi gì", async () => {
    m.assertUser.mockRejectedValue(new Error("unauthenticated"));
    const r = await setSavedJobAction({ postingId: "p1", saved: true });
    expect(r.ok).toBe(false);
    expect(m.saveJob).not.toHaveBeenCalled();
  });

  it("từ chối dữ liệu vào sai kiểu", async () => {
    for (const bad of [
      null,
      {},
      { postingId: "", saved: true },
      { postingId: "p1", saved: "yes" },
      { postingId: "x".repeat(50), saved: true },
    ]) {
      const r = await setSavedJobAction(bad);
      expect(r.ok).toBe(false);
    }
    expect(m.saveJob).not.toHaveBeenCalled();
    expect(m.unsaveJob).not.toHaveBeenCalled();
  });

  it("quá hạn mức trong ngày thì từ chối", async () => {
    m.hit.mockResolvedValue({ ok: false });
    const r = await setSavedJobAction({ postingId: "p1", saved: true });
    expect(r.ok).toBe(false);
    expect(m.saveJob).not.toHaveBeenCalled();
  });
});
