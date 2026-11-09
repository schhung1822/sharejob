import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * sendMessageJob: khung giờ kiểm tra tại thời điểm gửi, claim nguyên tử (retry không gửi trùng),
 * kiểm tra suppression theo địa chỉ hiện tại. setMarketingConsent: đồng ý lại không gỡ chặn bounce/khiếu nại.
 */

const h = vi.hoisted(() => {
  const state = {
    log: null as Record<string, unknown> | null,
    claimCount: 1,
    suppressed: new Set<string>(),
    contact: { email: "moi@congty.vn" as string | null, phone: null as string | null, name: "An" as string | null },
    settings: { windowStart: "08:00", windowEnd: "21:00" },
  };
  const db = {
    messageLog: {
      findUnique: vi.fn(async () => state.log),
      updateMany: vi.fn(async () => ({ count: state.claimCount })),
      update: vi.fn(async () => ({})),
      create: vi.fn(),
    },
    suppression: {
      findUnique: vi.fn(async ({ where }: { where: { channel_valueHash: { valueHash: string } } }) =>
        state.suppressed.has(where.channel_valueHash.valueHash) ? { id: "s" } : null,
      ),
      deleteMany: vi.fn(async () => ({ count: 0 })),
      upsert: vi.fn(async () => ({})),
    },
    messageTemplate: { findFirst: vi.fn(async () => ({ id: "tpl", channel: "EMAIL", subject: "S", bodyHtml: "B" })) },
    campaign: {
      update: vi.fn(async () => ({ status: "SENDING", sent: 0, failed: 0, skipped: 0, total: 10 })),
      updateMany: vi.fn(),
    },
    candidateField: { findFirst: vi.fn(async () => null) },
    user: {
      findUnique: vi.fn(async () => ({
        id: "u1",
        marketingEmail: true,
        marketingZns: false,
        emailHash: "h-login",
        profile: null,
      })),
      update: vi.fn(async () => ({ marketingEmail: true, marketingZns: false })),
    },
    legalDocument: { findFirst: vi.fn(async () => null) },
  };
  return {
    state,
    db,
    enqueue: vi.fn(async () => undefined),
    sendEmail: vi.fn(async () => ({ messageId: "m1", channelId: "c", channelName: "c" })),
    recordConsent: vi.fn(async () => ({})),
  };
});

vi.mock("@/lib/db", () => ({ db: h.db }));
vi.mock("@/server/queue", () => ({ enqueue: h.enqueue, redisConnection: () => null }));
vi.mock("@/server/settings", () => ({
  getSetting: vi.fn(async (k: string) =>
    k === "messaging"
      ? {
          ...h.state.settings,
          marketingSubjectPrefix: "[QC]",
          maxMarketingPerDay: 1,
          maxMarketingPerWeek: 3,
          ratePerMinute: 60,
        }
      : k === "site"
        ? { name: "AI-CV", url: "https://ai-cv.vn" }
        : { name: "C", address: "A", email: "e@x.vn" },
  ),
}));
vi.mock("@/server/profile/repo", () => ({ getContact: vi.fn(async () => h.state.contact) }));
vi.mock("@/server/messaging/email", () => ({ sendEmail: h.sendEmail }));
vi.mock("@/server/legal", () => ({ recordConsent: h.recordConsent }));

import { sendMessageJob } from "@/server/messaging/send";
import { setMarketingConsent } from "@/server/messaging/consent";
import { emailHash } from "@/lib/crypto";

function marketingLog(toHash: string) {
  return {
    id: "log1",
    status: "queued",
    purpose: "MARKETING",
    channel: "EMAIL",
    toHash,
    userId: "u1",
    campaignId: null,
    campaign: null,
    templateKey: "promo",
    user: { status: "ACTIVE", marketingEmail: true, marketingZns: false },
  };
}

// 03:00 UTC = 10:00 giờ VN (trong khung); 15:00 UTC = 22:00 giờ VN (ngoài khung)
const IN_WINDOW = new Date("2026-11-09T03:00:00Z");
const OUT_WINDOW = new Date("2026-11-09T15:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(IN_WINDOW);
  h.state.claimCount = 1;
  h.state.suppressed = new Set();
  h.state.contact = { email: "moi@congty.vn", phone: null, name: "An" };
});

describe("sendMessageJob", () => {
  it("tin marketing ngoài khung giờ: dời sang khung kế tiếp, không gửi, không claim", async () => {
    vi.setSystemTime(OUT_WINDOW);
    h.state.log = marketingLog(emailHash("moi@congty.vn"));
    await sendMessageJob("log1");
    expect(h.sendEmail).not.toHaveBeenCalled();
    expect(h.db.messageLog.updateMany).not.toHaveBeenCalled();
    expect(h.enqueue).toHaveBeenCalledTimes(1);
    const [, , opts] = h.enqueue.mock.calls[0] as unknown as [string, unknown, { delay: number }];
    // 22:00 → 08:00 hôm sau = 10 giờ (+ tối đa 15 phút rải)
    expect(opts.delay).toBeGreaterThanOrEqual(10 * 3600_000);
    expect(opts.delay).toBeLessThan(10 * 3600_000 + 15 * 60_000);
  });

  it("job chạy lại khi tin đã được claim (sending) → không gửi lần hai", async () => {
    h.state.log = marketingLog(emailHash("moi@congty.vn"));
    h.state.claimCount = 0;
    await sendMessageJob("log1");
    expect(h.sendEmail).not.toHaveBeenCalled();
    expect(h.db.messageLog.update).not.toHaveBeenCalled();
  });

  it("địa chỉ hiện tại (đổi sau lúc xếp hàng) đã huỷ đăng ký → bỏ qua", async () => {
    h.state.log = marketingLog(emailHash("cu@congty.vn"));
    h.state.suppressed.add(emailHash("moi@congty.vn"));
    await sendMessageJob("log1");
    expect(h.sendEmail).not.toHaveBeenCalled();
    expect(h.db.messageLog.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "skipped" }) }),
    );
  });

  it("trong khung giờ, đủ điều kiện → gửi một lần, có header huỷ đăng ký", async () => {
    h.state.log = marketingLog(emailHash("moi@congty.vn"));
    await sendMessageJob("log1");
    expect(h.db.messageLog.updateMany).toHaveBeenCalledWith({
      where: { id: "log1", status: "queued" },
      data: { status: "sending" },
    });
    expect(h.sendEmail).toHaveBeenCalledTimes(1);
    const msg = (h.sendEmail.mock.calls[0] as unknown as [{ headers: Record<string, string> }])[0];
    expect(msg.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  });
});

describe("setMarketingConsent", () => {
  it("đồng ý lại chỉ gỡ chặn do người dùng tự huỷ (giữ bounce/khiếu nại/không liên hệ lại)", async () => {
    h.db.user.findUnique.mockResolvedValueOnce({
      id: "u1",
      marketingEmail: false,
      marketingZns: false,
      emailHash: "h-login",
      profile: null,
    });
    await setMarketingConsent("u1", { email: true });
    expect(h.db.suppression.deleteMany).toHaveBeenCalledTimes(1);
    const arg = (h.db.suppression.deleteMany.mock.calls[0] as unknown as [{ where: { reason: { in: string[] } } }])[0];
    expect(arg.where.reason.in).toEqual(["web", "unsubscribe", "zalo"]);
  });
});
