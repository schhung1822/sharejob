import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ create: vi.fn(), txCreate: vi.fn() }));

vi.mock("@/lib/db", () => ({ db: { consentRecord: { create: mocks.create }, legalDocument: {} } }));
vi.mock("@/server/audit", () => ({
  requestMeta: async () => ({ ip: "203.0.113.7", userAgent: "vitest" }),
}));

import { recordConsent } from "@/server/legal";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.create.mockResolvedValue({ id: "c1" });
  mocks.txCreate.mockResolvedValue({ id: "c2" });
});

describe("recordConsent - refId", () => {
  it("không truyền refId: ghi null như trước, các nơi gọi cũ không đổi", async () => {
    await recordConsent("u1", "TERMS", true, { version: "1.4.0", contentHash: "h" });
    const data = mocks.create.mock.calls[0]![0].data as Record<string, unknown>;
    expect(data).toMatchObject({
      userId: "u1",
      type: "TERMS",
      granted: true,
      documentVersion: "1.4.0",
      contentHash: "h",
      refId: null,
      ip: "203.0.113.7",
      userAgent: "vitest",
    });
    expect(String(data.subjectRef)).toMatch(/^sub_/);
  });

  it("truyền refId: ghi đúng đối tượng mà đồng ý gắn với (id hồ sơ, id tin)", async () => {
    await recordConsent(
      "u1",
      "APPLICATION_SHARE",
      true,
      { version: "1.4.2", contentHash: "câu-đồng-ý" },
      undefined,
      "app1",
    );
    expect(mocks.create.mock.calls[0]![0].data).toMatchObject({
      type: "APPLICATION_SHARE",
      documentVersion: "1.4.2",
      contentHash: "câu-đồng-ý",
      refId: "app1",
    });
  });

  it("dùng client của giao dịch khi được truyền, không ghi bằng db thường", async () => {
    await recordConsent(
      "u1",
      "APPLICATION_SHARE",
      false,
      null,
      { consentRecord: { create: mocks.txCreate } } as never,
      "app1",
    );
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.txCreate.mock.calls[0]![0].data).toMatchObject({
      granted: false,
      documentVersion: null,
      contentHash: null,
      refId: "app1",
    });
  });
});
