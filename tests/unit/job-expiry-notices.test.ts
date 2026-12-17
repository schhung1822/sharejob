import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  updateMany: vi.fn(),
  notifyPoster: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ db: { jobPosting: { findMany: mocks.findMany, updateMany: mocks.updateMany } } }));
vi.mock("@/server/jobposting/notify", () => ({ notifyPoster: mocks.notifyPoster }));

import { sendExpiryNotices } from "@/server/jobposting/expiry";

const NOW = new Date("2026-12-17T03:00:00Z");

beforeEach(() => {
  vi.resetAllMocks();
  mocks.notifyPoster.mockResolvedValue(undefined);
});

describe("sendExpiryNotices", () => {
  it("tắt (0 ngày) thì không truy vấn gì", async () => {
    expect(await sendExpiryNotices(NOW, 0)).toBe(0);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("chỉ chọn tin đang hiển thị, sắp hết hạn, chưa nhắc, doanh nghiệp đã xác minh, chủ tin còn hoạt động", async () => {
    mocks.findMany.mockResolvedValue([]);
    await sendExpiryNotices(NOW, 3);
    const where = mocks.findMany.mock.calls[0][0].where;
    expect(where.status).toBe("PUBLISHED");
    expect(where.expiryNoticeAt).toBeNull();
    expect(where.deadline.gt).toEqual(NOW);
    expect(where.deadline.lte).toEqual(new Date(NOW.getTime() + 3 * 86_400_000));
    expect(where.employer.verifiedAt).toEqual({ not: null });
    expect(where.employer.owner.status).toBe("ACTIVE");
  });

  it("đánh dấu đã nhắc trước khi gửi, mỗi tin gửi một email", async () => {
    mocks.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    const order: string[] = [];
    mocks.updateMany.mockImplementation(async () => {
      order.push("claim");
      return { count: 1 };
    });
    mocks.notifyPoster.mockImplementation(async () => {
      order.push("send");
    });
    expect(await sendExpiryNotices(NOW, 3)).toBe(2);
    expect(order).toEqual(["claim", "send", "claim", "send"]);
    expect(mocks.updateMany.mock.calls[0][0].data).toEqual({ expiryNoticeAt: NOW });
    expect(mocks.notifyPoster).toHaveBeenCalledWith("a", { kind: "expiring" });
    expect(mocks.notifyPoster).toHaveBeenCalledWith("b", { kind: "expiring" });
  });

  it("lần chạy khác đã nhận tin này thì không gửi lại", async () => {
    mocks.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    mocks.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    expect(await sendExpiryNotices(NOW, 3)).toBe(1);
    expect(mocks.notifyPoster).toHaveBeenCalledTimes(1);
    expect(mocks.notifyPoster).toHaveBeenCalledWith("b", { kind: "expiring" });
  });
});
