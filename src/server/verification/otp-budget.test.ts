import { beforeEach, describe, expect, it, vi } from "vitest";
import { PHONE_VERIFY_BUDGET_MESSAGE } from "@/lib/phone-verify";

/** issueOtp: trần số mã trên toàn hệ thống (dailyBudget) chỉ áp khi người gọi đặt; giới hạn theo người / số vẫn giữ nguyên. */

const { tx, counts } = vi.hoisted(() => {
  const counts = { byUser: 0, byTarget: 0, all: 0 };
  const tx = {
    $executeRaw: vi.fn(async () => 1),
    verificationCode: {
      findFirst: vi.fn(async () => null),
      count: vi.fn(async (args: { where: { userId?: string; targetHash?: string } }) =>
        args.where.userId ? counts.byUser : args.where.targetHash ? counts.byTarget : counts.all,
      ),
      updateMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async () => ({})),
    },
  };
  return { tx, counts };
});

vi.mock("@/lib/db", () => ({ db: { $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)) } }));
vi.mock("@/server/settings", () => ({
  getSetting: vi.fn(async () => ({
    otpLength: 6,
    otpTtlMinutes: 5,
    maxAttempts: 5,
    resendCooldownSec: 60,
    maxSendsPerDay: 5,
  })),
}));

import { issueOtp } from "./otp";

const issue = (dailyBudget?: number) => issueOtp({ userId: "u1", channel: "ZNS", target: "0912345678", dailyBudget });

beforeEach(() => {
  vi.clearAllMocks();
  counts.byUser = 0;
  counts.byTarget = 0;
  counts.all = 0;
});

describe("issueOtp - trần gửi mã toàn hệ thống", () => {
  it("không đặt dailyBudget (luồng Kết nối AI) thì không đếm và không giới hạn theo trần này", async () => {
    counts.all = 1_000_000;
    await expect(issue()).resolves.toMatchObject({ ttlMinutes: 5 });
    // chỉ 2 phép đếm (theo người, theo số): phép đếm toàn hệ thống bị bỏ qua
    expect(tx.verificationCode.count).toHaveBeenCalledTimes(2);
    expect(tx.verificationCode.create).toHaveBeenCalledTimes(1);
  });

  it("dưới trần thì gửi được", async () => {
    counts.all = 299;
    await expect(issue(300)).resolves.toMatchObject({ ttlMinutes: 5 });
    expect(tx.verificationCode.count).toHaveBeenCalledTimes(3);
    expect(tx.verificationCode.create).toHaveBeenCalledTimes(1);
  });

  it("đủ trần thì từ chối bằng thông báo tiếng Việt và KHÔNG tạo mã, không vô hiệu mã cũ", async () => {
    counts.all = 300;
    await expect(issue(300)).rejects.toThrow(PHONE_VERIFY_BUDGET_MESSAGE);
    expect(tx.verificationCode.create).not.toHaveBeenCalled();
    expect(tx.verificationCode.updateMany).not.toHaveBeenCalled();
  });

  it("giới hạn theo người / theo số vẫn được xét trước, độc lập với trần", async () => {
    counts.byUser = 5;
    await expect(issue(300)).rejects.toThrow(/quá nhiều mã/);
    counts.byUser = 0;
    counts.byTarget = 5;
    await expect(issue(300)).rejects.toThrow(/quá nhiều mã/);
    expect(tx.verificationCode.create).not.toHaveBeenCalled();
  });
});
