import { beforeEach, describe, expect, it, vi } from "vitest";

/** Chốt phòng thủ khi phát chiến dịch: tin giao dịch lọc theo nhu cầu tìm việc → FAILED, không gửi. */

const db = vi.hoisted(() => ({
  campaign: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  user: { findMany: vi.fn() },
  messageLog: { createMany: vi.fn(), create: vi.fn(), groupBy: vi.fn() },
  suppression: { findMany: vi.fn() },
}));
const enqueue = vi.hoisted(() => vi.fn());

vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/server/queue", () => ({ enqueue }));
vi.mock("@/server/settings", () => ({
  getSetting: vi.fn(async () => ({
    windowStart: "00:00",
    windowEnd: "23:59",
    ratePerMinute: 60,
    maxMarketingPerDay: 0,
    maxMarketingPerWeek: 0,
    jobSeekingDays: 60,
  })),
}));

import { dispatchCampaignJob } from "./campaign";

const campaign = (over: Record<string, unknown>) => ({
  id: "c1",
  status: "SCHEDULED",
  scheduledAt: null,
  channel: "EMAIL",
  purpose: "TRANSACTIONAL",
  filter: {},
  template: { enabled: true, channel: "EMAIL" },
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  db.campaign.updateMany.mockResolvedValue({ count: 1 });
  db.user.findMany.mockResolvedValue([]);
  db.messageLog.groupBy.mockResolvedValue([]);
  db.suppression.findMany.mockResolvedValue([]);
});

describe("dispatchCampaignJob", () => {
  it("tin giao dịch có điều kiện nhu cầu tìm việc → FAILED, không chạy", async () => {
    db.campaign.findUnique.mockResolvedValue(campaign({ filter: { interestRoleIds: ["r1"] } }));
    await dispatchCampaignJob("c1");
    expect(db.campaign.update).toHaveBeenCalledWith({
      where: { id: "c1" },
      data: { status: "FAILED", finishedAt: expect.any(Date) },
    });
    expect(db.campaign.updateMany).not.toHaveBeenCalled();
    expect(db.user.findMany).not.toHaveBeenCalled();
  });

  it("marketing có điều kiện nhu cầu → chỉ người đã bật interestMarketing", async () => {
    db.campaign.findUnique.mockResolvedValue(
      campaign({ purpose: "MARKETING", filter: { interestProvinceIds: ["p1"] } }),
    );
    db.user.findMany.mockResolvedValue([
      { id: "u1", marketingEmail: true, marketingZns: false, interestMarketing: true, emailHash: "e1", profile: null },
      { id: "u2", marketingEmail: true, marketingZns: false, interestMarketing: false, emailHash: "e2", profile: null },
    ]);
    db.messageLog.create.mockImplementation(async ({ data }: { data: { userId: string } }) => ({
      id: `log-${data.userId}`,
    }));
    await dispatchCampaignJob("c1");
    expect(db.messageLog.create).toHaveBeenCalledTimes(1);
    expect(db.messageLog.create.mock.calls[0][0].data.userId).toBe("u1");
    expect(enqueue).toHaveBeenCalledWith("message.send", { logId: "log-u1" }, expect.anything());
  });
});
