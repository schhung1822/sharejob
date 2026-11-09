import { beforeEach, describe, expect, it, vi } from "vitest";

/** Chống race trong server action MCP: đổi trạng thái key có điều kiện, tạo key có khoá theo user. */

const db = vi.hoisted(() => ({
  mcpKey: { findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  $transaction: vi.fn(),
}));
const tx = vi.hoisted(() => ({
  $executeRaw: vi.fn(),
  mcpKey: { count: vi.fn(), create: vi.fn() },
}));
const auditMock = vi.hoisted(() => vi.fn());
const calls = vi.hoisted(() => [] as string[]);

vi.mock("@/lib/db", () => ({ db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/audit", () => ({ audit: auditMock }));
vi.mock("@/server/auth/session", () => ({
  assertAdmin: vi.fn(async () => ({ id: "admin-1", admin: { role: "owner" } })),
  assertReauth: vi.fn(async () => undefined),
  assertUser: vi.fn(async () => ({ id: "user-1", email: "a@example.test" })),
}));
vi.mock("@/server/settings", () => ({
  getSetting: vi.fn(async () => ({ maxKeysPerUser: 1, keyExpiryDays: 0 })),
  setSetting: vi.fn(),
  settingSchemas: {},
}));
vi.mock("@/server/mcp/url", () => ({
  mcpEndpointUrl: vi.fn(async () => "https://cv.example.test/mcp"),
  mcpConnectionUrl: (endpoint: string, key: string) => `${endpoint}?key=${key}`,
}));
vi.mock("@/server/mcp/keys", async (orig) => ({
  ...(await orig<typeof import("@/server/mcp/keys")>()),
  invalidateKeyCache: vi.fn(async () => undefined),
  keyEligibility: vi.fn(async () => ({
    enabled: true,
    eligible: true,
    emailVerified: true,
    phoneVerified: true,
    requireEmail: true,
    requirePhone: true,
  })),
}));

import { revokeKey, suspendKey, unsuspendKey } from "./admin";
import { createMyKey } from "./self-service";

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  db.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx));
  tx.$executeRaw.mockImplementation(async () => {
    calls.push("lock");
    return 1;
  });
  tx.mcpKey.count.mockImplementation(async () => {
    calls.push("count");
    return 0;
  });
  tx.mcpKey.create.mockResolvedValue({ id: "key-new" });
});

describe("Admin › đổi trạng thái key", () => {
  it("tạm khoá: key vừa bị thu hồi song song → không ghi đè (updateMany có điều kiện ACTIVE)", async () => {
    db.mcpKey.findUnique.mockResolvedValue({ id: "k1", userId: "u1", status: "ACTIVE" });
    db.mcpKey.updateMany.mockResolvedValue({ count: 0 });
    const r = await suspendKey({ id: "k1", reason: "Nghi chia sẻ khoá" });
    expect(r.ok).toBe(false);
    expect(db.mcpKey.updateMany.mock.calls[0][0].where).toEqual({ id: "k1", status: "ACTIVE" });
    expect(db.mcpKey.update).not.toHaveBeenCalled();
    expect(auditMock).not.toHaveBeenCalled();
  });

  it("mở khoá chỉ áp dụng cho key đang SUSPENDED; thu hồi không đụng key đã REVOKED", async () => {
    db.mcpKey.findUnique.mockResolvedValue({ id: "k1", userId: "u1", status: "SUSPENDED" });
    db.mcpKey.updateMany.mockResolvedValue({ count: 1 });
    expect((await unsuspendKey({ id: "k1" })).ok).toBe(true);
    expect(db.mcpKey.updateMany.mock.calls[0][0].where).toEqual({ id: "k1", status: "SUSPENDED" });

    db.mcpKey.updateMany.mockResolvedValue({ count: 0 });
    const r = await revokeKey({ id: "k1", reason: "Vi phạm điều khoản", code: "123456" });
    expect(r.ok).toBe(false);
    expect(db.mcpKey.updateMany.mock.calls[1][0].where).toEqual({ id: "k1", status: { not: "REVOKED" } });
  });
});

describe("Ứng viên › tạo key", () => {
  it("đếm key trong transaction SAU advisory lock theo user", async () => {
    const r = await createMyKey();
    expect(r.ok).toBe(true);
    expect(calls[0]).toBe("lock");
    expect(calls.filter((c) => c === "count")).toHaveLength(2);
    expect(String(tx.$executeRaw.mock.calls[0][1])).toBe("mcp-keys:user-1");
  });

  it("đã đủ số key → từ chối, không tạo", async () => {
    tx.mcpKey.count.mockImplementation(async (a: { where: { status: string } }) =>
      a.where.status === "ACTIVE" ? 1 : 0,
    );
    const r = await createMyKey();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Bạn đã có khoá MCP") });
    expect(tx.mcpKey.create).not.toHaveBeenCalled();
  });
});
