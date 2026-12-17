import { beforeEach, describe, expect, it, vi } from "vitest";

/* Lưu việc: chỉ tin đang hiển thị, đúng giới hạn, hai lần bấm không nhân đôi; bỏ lưu chỉ chạm dòng của chính người đó. */

const m = vi.hoisted(() => ({
  findPosting: vi.fn(),
  findSaved: vi.fn(),
  countSaved: vi.fn(),
  createSaved: vi.fn(),
  deleteMany: vi.fn(),
  queryRaw: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => {
  const tx = {
    jobPosting: { findUnique: m.findPosting },
    savedJob: { findUnique: m.findSaved, count: m.countSaved, create: m.createSaved },
    $queryRaw: m.queryRaw,
  };
  return {
    db: {
      $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
      savedJob: { deleteMany: m.deleteMany },
    },
  };
});

import { saveJob, unsaveJob } from "@/server/savedjob/repo";

const NOW = new Date("2026-12-17T03:00:00.000Z");
const future = new Date(NOW.getTime() + 86_400_000);

beforeEach(() => {
  vi.resetAllMocks();
  m.findPosting.mockResolvedValue({ status: "PUBLISHED", deadline: future });
  m.findSaved.mockResolvedValue(null);
  m.countSaved.mockResolvedValue(0);
  m.queryRaw.mockResolvedValue([]);
});

describe("saveJob", () => {
  it("lưu tin đang hiển thị", async () => {
    await saveJob("u1", "p1", 100, NOW);
    expect(m.createSaved).toHaveBeenCalledWith({ data: { userId: "u1", postingId: "p1" } });
  });

  it("khoá hàng người dùng trước khi đếm để hai lần bấm song song không vượt giới hạn", async () => {
    await saveJob("u1", "p1", 100, NOW);
    expect(m.queryRaw.mock.invocationCallOrder[0]).toBeLessThan(m.countSaved.mock.invocationCallOrder[0]);
  });

  it("không lưu tin chưa duyệt, đã đóng, không còn hoặc đã hết hạn", async () => {
    for (const posting of [
      null,
      { status: "PENDING", deadline: future },
      { status: "CLOSED", deadline: future },
      { status: "PUBLISHED", deadline: new Date(NOW.getTime() - 1000) },
      { status: "PUBLISHED", deadline: null },
    ]) {
      m.findPosting.mockResolvedValue(posting);
      await expect(saveJob("u1", "p1", 100, NOW)).rejects.toThrow("không còn hiển thị");
    }
    expect(m.createSaved).not.toHaveBeenCalled();
  });

  it("đã lưu rồi thì không làm gì, không lỗi", async () => {
    m.findSaved.mockResolvedValue({ id: "s1" });
    await saveJob("u1", "p1", 1, NOW);
    expect(m.createSaved).not.toHaveBeenCalled();
  });

  it("đủ giới hạn thì từ chối kèm số tối đa", async () => {
    m.countSaved.mockResolvedValue(100);
    await expect(saveJob("u1", "p1", 100, NOW)).rejects.toThrow("tối đa 100 việc");
    expect(m.createSaved).not.toHaveBeenCalled();
  });
});

describe("unsaveJob", () => {
  it("chỉ xoá dòng của chính người gọi", async () => {
    await unsaveJob("u1", "p1");
    expect(m.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1", postingId: "p1" } });
  });
});
