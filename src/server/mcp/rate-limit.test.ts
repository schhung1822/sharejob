import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/queue", () => ({ redisConnection: () => null }));

import {
  hitRateLimit,
  peekRateCount,
  rateKey,
  resetMemoryRateLimits,
  secondsUntilVnMidnight,
  vnDateKey,
} from "./rate-limit";
import { clip, finalize, moreNote, stars } from "./format";

beforeEach(() => resetMemoryRateLimits());

describe("ngày giờ Việt Nam", () => {
  it("ngày đổi lúc 0 giờ VN (17:00 UTC)", () => {
    expect(vnDateKey(new Date("2026-11-09T16:59:59Z"))).toBe("20261109");
    expect(vnDateKey(new Date("2026-11-09T17:00:00Z"))).toBe("20261110");
    expect(secondsUntilVnMidnight(new Date("2026-11-09T16:59:00Z"))).toBe(60);
    expect(secondsUntilVnMidnight(new Date("2026-11-09T17:00:00Z"))).toBe(86_400);
  });

  it("khoá Redis theo phút / ngày", () => {
    const now = new Date("2026-11-09T03:04:05Z");
    expect(rateKey("day", "k1", now)).toBe("mcp:rl:d:k1:20261109");
    expect(rateKey("minute", "k1", now)).toBe(`mcp:rl:m:k1:${Math.floor(now.getTime() / 60_000)}`);
  });
});

describe("hạn mức trong bộ nhớ (không có Redis)", () => {
  it("cho qua tới đúng hạn mức phút rồi chặn, kèm Retry-After", async () => {
    const now = new Date("2026-11-09T03:04:15Z");
    for (let i = 1; i <= 3; i++) {
      const r = await hitRateLimit("k1", "minute", 3, { now });
      expect(r).toMatchObject({ ok: true, count: i });
    }
    const blocked = await hitRateLimit("k1", "minute", 3, { now });
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBe(45);
    // key khác không bị ảnh hưởng
    expect((await hitRateLimit("k2", "minute", 3, { now })).ok).toBe(true);
  });

  it("sang phút mới thì đếm lại", async () => {
    await hitRateLimit("k1", "minute", 1, { now: new Date("2026-11-09T03:04:59Z") });
    expect((await hitRateLimit("k1", "minute", 1, { now: new Date("2026-11-09T03:04:59Z") })).ok).toBe(false);
    expect((await hitRateLimit("k1", "minute", 1, { now: new Date("2026-11-09T03:05:00Z") })).ok).toBe(true);
  });

  it("hạn mức ngày cộng theo số tool call và đặt lại lúc 0 giờ VN", async () => {
    const t1 = new Date("2026-11-09T10:00:00Z");
    expect((await hitRateLimit("k1", "day", 5, { now: t1, amount: 3 })).count).toBe(3);
    const over = await hitRateLimit("k1", "day", 5, { now: t1, amount: 3 });
    expect(over.ok).toBe(false);
    expect(over.retryAfterSec).toBe(7 * 3600);
    expect(await peekRateCount("k1", "day", t1)).toBe(6);
    const nextDay = new Date("2026-11-09T17:00:01Z");
    expect(await hitRateLimit("k1", "day", 5, { now: nextDay })).toMatchObject({ ok: true, count: 1 });
  });

  it("refundOnReject: lượt bị từ chối không tốn quota", async () => {
    const t = new Date("2026-11-09T10:00:00Z");
    expect((await hitRateLimit("k9", "day", 2, { now: t, refundOnReject: true })).ok).toBe(true);
    expect((await hitRateLimit("k9", "day", 2, { now: t, refundOnReject: true })).ok).toBe(true);
    for (let i = 0; i < 3; i++) {
      const r = await hitRateLimit("k9", "day", 2, { now: t, refundOnReject: true });
      expect(r).toMatchObject({ ok: false, count: 2 });
    }
    expect(await peekRateCount("k9", "day", t)).toBe(2);
    // batch vượt hạn mức được hoàn lại toàn bộ
    expect((await hitRateLimit("k8", "day", 2, { now: t, amount: 3, refundOnReject: true })).ok).toBe(false);
    expect(await peekRateCount("k8", "day", t)).toBe(0);
  });
});

describe("định dạng kết quả", () => {
  it("số sao", () => {
    expect(stars(4)).toBe("★★★★☆ (4/5)");
    expect(stars(9)).toBe("★★★★★ (5/5)");
  });

  it("cắt gọn và ghi chú còn lại", () => {
    expect(clip("a  b\nc", 10)).toBe("a b c");
    expect(clip("abcdefghijkl", 5)).toBe("abcd…");
    expect(moreNote(0, "x")).toBe("");
    expect(moreNote(3, "Thu hẹp bằng query.")).toContain("Còn 3 mục");
    const long = Array.from({ length: 2000 }, (_, i) => `- dòng ${i}`).join("\n");
    const out = finalize(long, 1000);
    expect(out.length).toBeLessThanOrEqual(1000);
    expect(out).toContain("rút gọn");
  });
});
