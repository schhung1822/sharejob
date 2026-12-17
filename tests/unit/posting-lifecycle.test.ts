import { describe, expect, it } from "vitest";
import {
  daysLeft,
  daysSinceExpiry,
  expiryNoticeRange,
  extendPostingCheck,
  parsePostingFilter,
  postingFilterOf,
  POSTING_FILTERS,
  POSTING_FILTER_LABELS,
  type LifecycleSettings,
} from "@/lib/posting-lifecycle";

const CFG: LifecycleSettings = { postingDays: 30, extendWindowDays: 7, extendGraceDays: 30 };
const NOW = new Date("2026-12-17T03:00:00Z");
const DAY = 86_400_000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY);
const live = (deadline: Date | null, extra: Partial<{ status: string; employerVerified: boolean }> = {}) => ({
  status: "PUBLISHED",
  deadline,
  employerVerified: true,
  ...extra,
});

describe("daysLeft / daysSinceExpiry", () => {
  it("làm tròn lên số ngày còn lại, 0 khi đã hết hạn", () => {
    expect(daysLeft(at(3), NOW)).toBe(3);
    expect(daysLeft(new Date(NOW.getTime() + 3 * DAY - 1000), NOW)).toBe(3);
    expect(daysLeft(at(-1), NOW)).toBe(0);
    expect(daysLeft(NOW, NOW)).toBe(0);
  });
  it("số ngày đã hết hạn, null khi còn hạn", () => {
    expect(daysSinceExpiry(at(1), NOW)).toBeNull();
    expect(daysSinceExpiry(NOW, NOW)).toBe(0);
    expect(daysSinceExpiry(at(-5), NOW)).toBe(5);
  });
});

describe("extendPostingCheck", () => {
  it("còn hạn trong cửa sổ: cộng thêm postingDays vào hạn hiện tại", () => {
    const r = extendPostingCheck(live(at(5)), NOW, CFG);
    expect(r).toEqual({ ok: true, expired: false, newDeadline: new Date(at(5).getTime() + 30 * DAY) });
  });

  it("còn quá nhiều ngày: chưa gia hạn, báo tooEarly", () => {
    const r = extendPostingCheck(live(at(20)), NOW, CFG);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.tooEarly).toBe(true);
      expect(r.reason).toContain("20 ngày");
      expect(r.reason).toContain("7 ngày");
    }
  });

  it("đúng ngày cuối của cửa sổ vẫn gia hạn được", () => {
    expect(extendPostingCheck(live(at(7)), NOW, CFG).ok).toBe(true);
    expect(extendPostingCheck(live(at(8)), NOW, CFG).ok).toBe(false);
  });

  it("đã hết hạn trong thời gian ân hạn: tính từ hôm nay", () => {
    const r = extendPostingCheck(live(at(-10)), NOW, CFG);
    expect(r).toEqual({ ok: true, expired: true, newDeadline: new Date(NOW.getTime() + 30 * DAY) });
  });

  it("hết hạn quá ân hạn thì không gia hạn, hướng dẫn nhân bản", () => {
    const r = extendPostingCheck(live(at(-31)), NOW, CFG);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.tooEarly).toBe(false);
      expect(r.reason).toContain("nhân bản");
    }
    expect(extendPostingCheck(live(at(-30)), NOW, CFG).ok).toBe(true);
  });

  it("ân hạn = 0: tin đã hết hạn không gia hạn được", () => {
    const r = extendPostingCheck(live(at(-1)), NOW, { ...CFG, extendGraceDays: 0 });
    expect(r.ok).toBe(false);
  });

  it("chỉ tin đang hiển thị; tin chờ duyệt, bị từ chối, đã đóng, không có hạn đều không", () => {
    for (const status of ["PENDING", "REJECTED", "CLOSED"])
      expect(extendPostingCheck(live(at(3), { status }), NOW, CFG).ok).toBe(false);
    expect(extendPostingCheck(live(null), NOW, CFG).ok).toBe(false);
  });

  it("doanh nghiệp chưa xác minh thì không gia hạn được", () => {
    const r = extendPostingCheck(live(at(3), { employerVerified: false }), NOW, CFG);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain("xác minh");
  });
});

describe("expiryNoticeRange", () => {
  it("khoảng từ bây giờ tới N ngày nữa", () => {
    expect(expiryNoticeRange(NOW, 3)).toEqual({ from: NOW, to: at(3) });
  });
  it("0 hoặc số âm hoặc không hợp lệ = không nhắc", () => {
    expect(expiryNoticeRange(NOW, 0)).toBeNull();
    expect(expiryNoticeRange(NOW, -2)).toBeNull();
    expect(expiryNoticeRange(NOW, Number.NaN)).toBeNull();
  });
});

describe("lọc tin theo trạng thái", () => {
  const f = (status: string, deadline: Date | null) => postingFilterOf({ status, deadline }, NOW);
  it("phân nhóm đúng: đang hiển thị, hết hạn (vẫn PUBLISHED nhưng quá hạn), chờ duyệt, bị từ chối, đã đóng", () => {
    expect(f("PUBLISHED", at(5))).toBe("live");
    expect(f("PUBLISHED", null)).toBe("live");
    expect(f("PUBLISHED", at(-1))).toBe("expired");
    expect(f("PENDING", null)).toBe("pending");
    expect(f("REJECTED", null)).toBe("rejected");
    expect(f("CLOSED", at(-3))).toBe("closed");
  });
  it("mỗi nhóm có nhãn tiếng Việt", () => {
    for (const k of POSTING_FILTERS) expect(POSTING_FILTER_LABELS[k].length).toBeGreaterThan(0);
  });
  it("parsePostingFilter chỉ nhận giá trị hợp lệ, còn lại là xem tất cả", () => {
    expect(parsePostingFilter("pending")).toBe("pending");
    expect(parsePostingFilter("expired")).toBe("expired");
    expect(parsePostingFilter("PENDING")).toBeNull();
    expect(parsePostingFilter("")).toBeNull();
    expect(parsePostingFilter(undefined)).toBeNull();
    expect(parsePostingFilter("<script>")).toBeNull();
  });
});
