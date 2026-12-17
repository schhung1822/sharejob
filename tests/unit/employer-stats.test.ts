import { describe, expect, it } from "vitest";
import {
  DEFAULT_STATS_PERIOD,
  STATS_PERIODS,
  buildDailySeries,
  conversionRate,
  dayKeys,
  parseStatsPeriod,
} from "@/lib/employer-stats";

describe("parseStatsPeriod", () => {
  it("chỉ nhận 7, 30, 90; còn lại về mặc định", () => {
    for (const d of STATS_PERIODS) expect(parseStatsPeriod(String(d))).toBe(d);
    expect(parseStatsPeriod("14")).toBe(DEFAULT_STATS_PERIOD);
    expect(parseStatsPeriod("abc")).toBe(DEFAULT_STATS_PERIOD);
    expect(parseStatsPeriod(undefined)).toBe(DEFAULT_STATS_PERIOD);
    expect(parseStatsPeriod("")).toBe(DEFAULT_STATS_PERIOD);
  });
});

describe("dayKeys", () => {
  it("N ngày, cũ → mới, ngày cuối là hôm nay theo giờ Việt Nam", () => {
    // 18:30 UTC ngày 16/12 = 01:30 ngày 17/12 giờ Việt Nam
    const keys = dayKeys(new Date("2026-12-16T18:30:00Z"), 3);
    expect(keys).toEqual(["2026-12-15", "2026-12-16", "2026-12-17"]);
  });
  it("đúng số ngày", () => {
    expect(dayKeys(new Date("2026-12-17T03:00:00Z"), 90)).toHaveLength(90);
  });
});

describe("buildDailySeries", () => {
  it("điền 0 cho ngày không có số liệu", () => {
    const keys = ["2026-12-15", "2026-12-16", "2026-12-17"];
    const out = buildDailySeries(keys, new Map([["2026-12-16", 5]]), new Map([["2026-12-17", 2]]));
    expect(out).toEqual([
      { day: "2026-12-15", views: 0, applications: 0 },
      { day: "2026-12-16", views: 5, applications: 0 },
      { day: "2026-12-17", views: 0, applications: 2 },
    ]);
  });
  it("bỏ qua ngày ngoài khoảng", () => {
    const out = buildDailySeries(["2026-12-17"], new Map([["2026-01-01", 99]]), new Map());
    expect(out).toEqual([{ day: "2026-12-17", views: 0, applications: 0 }]);
  });
});

describe("conversionRate", () => {
  it("hồ sơ trên lượt xem", () => {
    expect(conversionRate(5, 100)).toBe(0.05);
    expect(conversionRate(0, 40)).toBe(0);
  });
  it("chưa có lượt xem thì null, không chia cho 0", () => {
    expect(conversionRate(3, 0)).toBeNull();
    expect(conversionRate(0, 0)).toBeNull();
  });
});
