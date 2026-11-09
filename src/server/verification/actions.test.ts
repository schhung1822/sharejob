import { beforeEach, describe, expect, it, vi } from "vitest";

/** sendPhoneOtp không được làm lộ việc 1 SĐT đã xác minh ở tài khoản khác (dò SĐT). */

const db = vi.hoisted(() => ({
  user: { findFirst: vi.fn() },
  consentRecord: { findFirst: vi.fn() },
}));
const issueOtp = vi.hoisted(() => vi.fn());
const deliverOtp = vi.hoisted(() => vi.fn());

vi.mock("@/lib/db", () => ({ db }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/session", () => ({
  assertUser: vi.fn(async () => ({ id: "user-1", email: "a@example.test" })),
}));
vi.mock("@/server/audit", () => ({ audit: vi.fn() }));
vi.mock("@/server/mcp/keys", () => ({ invalidateKeyCache: vi.fn() }));
vi.mock("@/server/legal", () => ({ getPublishedDoc: vi.fn(async () => null), recordConsent: vi.fn() }));
vi.mock("@/server/settings", () => ({ getSetting: vi.fn(async () => ({ enabled: true })) }));
vi.mock("./otp", async (orig) => ({ ...(await orig<typeof import("./otp")>()), issueOtp, discardOtp: vi.fn() }));
vi.mock("./deliver", () => ({ deliverOtp }));

import { sendPhoneOtp } from "./actions";

beforeEach(() => {
  vi.clearAllMocks();
  db.consentRecord.findFirst.mockResolvedValue({ granted: true });
  issueOtp.mockResolvedValue({ id: "otp-1", code: "123456", expiresAt: new Date(), ttlMinutes: 5, cooldownSec: 60 });
  deliverOtp.mockResolvedValue(undefined);
});

describe("sendPhoneOtp", () => {
  it("chỉ kiểm tra SĐT của chính tài khoản - không truy vấn / báo SĐT của tài khoản khác", async () => {
    db.user.findFirst.mockResolvedValue(null);
    const r = await sendPhoneOtp({ phone: "0912345678", consent: true });
    expect(r.ok).toBe(true);
    for (const [arg] of db.user.findFirst.mock.calls) expect(arg.where.id).toBe("user-1");
    expect(issueOtp).toHaveBeenCalledWith(expect.objectContaining({ userId: "user-1", channel: "ZNS" }));
  });

  it("SĐT đã xác minh cho chính tài khoản → báo lỗi, không gửi mã", async () => {
    db.user.findFirst.mockResolvedValue({ id: "user-1" });
    const r = await sendPhoneOtp({ phone: "0912345678", consent: true });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("cho tài khoản của bạn") });
    expect(issueOtp).not.toHaveBeenCalled();
  });
});
