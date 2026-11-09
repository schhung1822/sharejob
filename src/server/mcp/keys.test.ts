import { beforeEach, describe, expect, it, vi } from "vitest";

/** Cache xác thực key MCP (bộ nhớ tiến trình, không Redis): vô hiệu hoá không bị request đang chạy ghi đè. */

const db = vi.hoisted(() => ({ mcpKey: { findUnique: vi.fn(), findMany: vi.fn() } }));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/server/queue", () => ({ redisConnection: () => null }));
vi.mock("@/server/settings", () => ({
  getSetting: vi.fn(async () => ({ enabled: true, requireEmailVerified: true, requirePhoneVerified: true })),
}));

import { hashKey, invalidateKeyCache, resolveKey } from "./keys";

const KEY = "mcp_ZyXwVuTsRqPoNmLkJiHgFeDcBa987654";
const row = (status: string) => ({
  id: "key-1",
  userId: "user-1",
  status,
  expiresAt: null,
  dailyLimit: null,
  perMinuteLimit: null,
  user: { status: "ACTIVE", emailVerifiedAt: new Date(), phoneVerifiedAt: new Date() },
});

beforeEach(() => {
  vi.clearAllMocks();
  db.mcpKey.findMany.mockResolvedValue([{ keyHash: hashKey(KEY) }]);
});

describe("resolveKey + invalidateKeyCache", () => {
  it("cache 60 giây; vô hiệu hoá → đọc lại DB ngay", async () => {
    db.mcpKey.findUnique.mockResolvedValue(row("ACTIVE"));
    expect((await resolveKey(KEY)).ok).toBe(true);
    expect((await resolveKey(KEY)).ok).toBe(true);
    expect(db.mcpKey.findUnique).toHaveBeenCalledTimes(1);

    db.mcpKey.findUnique.mockResolvedValue(row("REVOKED"));
    await invalidateKeyCache({ keyId: "key-1" });
    expect(await resolveKey(KEY)).toMatchObject({ ok: false, reason: "revoked" });
  });

  it("request đọc DB TRƯỚC khi thu hồi không ghi lại trạng thái cũ vào cache sau khi vô hiệu hoá", async () => {
    await invalidateKeyCache({ keyId: "key-1" }); // dọn cache của test trước
    await new Promise((r) => setTimeout(r, 0));
    let release!: (v: unknown) => void;
    db.mcpKey.findUnique.mockImplementationOnce(() => new Promise((r) => (release = r)));
    const inflight = resolveKey(KEY);
    await vi.waitFor(() => expect(db.mcpKey.findUnique).toHaveBeenCalledTimes(1));
    // Admin thu hồi + vô hiệu cache trong lúc request trên đang chờ DB
    await invalidateKeyCache({ keyId: "key-1" });
    release(row("ACTIVE"));
    expect((await inflight).ok).toBe(true);
    // Request kế tiếp phải đọc DB (thấy REVOKED), không dùng giá trị ACTIVE cũ
    db.mcpKey.findUnique.mockResolvedValue(row("REVOKED"));
    expect(await resolveKey(KEY)).toMatchObject({ ok: false, reason: "revoked" });
  });

  it("key sai định dạng không chạm DB", async () => {
    expect(await resolveKey("mcp_short")).toMatchObject({ ok: false, reason: "invalid_key" });
    expect(await resolveKey("")).toMatchObject({ ok: false, reason: "missing_key" });
    expect(db.mcpKey.findUnique).not.toHaveBeenCalled();
  });
});
