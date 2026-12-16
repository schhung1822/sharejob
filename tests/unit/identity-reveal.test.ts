import { beforeEach, describe, expect, it, vi } from "vitest";
import { encrypt } from "@/lib/crypto";

const mocks = vi.hoisted(() => ({ create: vi.fn(), requestMeta: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: { auditLog: { create: mocks.create } } }));
vi.mock("@/server/audit", () => ({ requestMeta: mocks.requestMeta }));

import { revealIdNumber } from "@/server/identity/reveal";

const INPUT = {
  actorId: "owner1",
  action: "employer.id.view" as const,
  targetType: "employer" as const,
  targetId: "emp1",
  enc: encrypt("012345678901"),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requestMeta.mockResolvedValue({ ip: "203.0.113.5", userAgent: "x" });
  mocks.create.mockResolvedValue({});
});

describe("revealIdNumber - mỗi lần xem số CCCD phải để lại dấu vết", () => {
  it("ghi nhật ký (người xem, loại, mã bản ghi, IP) RỒI mới trả số; nhật ký không có số", async () => {
    const number = await revealIdNumber(INPUT);
    expect(number).toBe("012345678901");
    expect(mocks.create).toHaveBeenCalledTimes(1);
    const data = mocks.create.mock.calls[0]![0].data;
    expect(data).toEqual({
      actorId: "owner1",
      action: "employer.id.view",
      targetType: "employer",
      targetId: "emp1",
      ip: "203.0.113.5",
    });
    expect(JSON.stringify(data)).not.toMatch(/012345678901|v1:/);
  });

  it("ghi nhật ký lỗi thì KHÔNG trả số (khác audit() thường nuốt lỗi)", async () => {
    mocks.create.mockRejectedValue(new Error("db down"));
    await expect(revealIdNumber(INPUT)).rejects.toThrow(/nhật ký xem/);
  });
});
