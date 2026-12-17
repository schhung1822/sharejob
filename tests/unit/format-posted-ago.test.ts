import { describe, expect, it } from "vitest";
import { formatDate, formatPostedAgo } from "@/lib/format";

const NOW = new Date("2026-12-17T12:00:00+07:00");
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe("ngày đăng trên thẻ việc làm", () => {
  it("dưới một phút là vừa đăng, ngày ở tương lai (đồng hồ lệch) cũng vậy", () => {
    expect(formatPostedAgo(ago(30_000), NOW)).toBe("Vừa đăng");
    expect(formatPostedAgo(ago(-5 * MIN), NOW)).toBe("Vừa đăng");
  });

  it("phút, giờ, ngày, tháng, năm, làm tròn xuống", () => {
    expect(formatPostedAgo(ago(35 * MIN), NOW)).toBe("35 phút trước");
    expect(formatPostedAgo(ago(90 * MIN), NOW)).toBe("1 giờ trước");
    expect(formatPostedAgo(ago(12 * HOUR), NOW)).toBe("12 giờ trước");
    expect(formatPostedAgo(ago(23 * HOUR + 59 * MIN), NOW)).toBe("23 giờ trước");
    expect(formatPostedAgo(ago(24 * HOUR), NOW)).toBe("1 ngày trước");
    expect(formatPostedAgo(ago(6 * DAY + 5 * HOUR), NOW)).toBe("6 ngày trước");
    expect(formatPostedAgo(ago(29 * DAY), NOW)).toBe("29 ngày trước");
    expect(formatPostedAgo(ago(45 * DAY), NOW)).toBe("1 tháng trước");
    expect(formatPostedAgo(ago(200 * DAY), NOW)).toBe("6 tháng trước");
    expect(formatPostedAgo(ago(400 * DAY), NOW)).toBe("1 năm trước");
  });

  it("nhận chuỗi ISO (dữ liệu tin tuyển dụng) và báo '-' khi ngày không hợp lệ", () => {
    expect(formatPostedAgo("2026-12-11T12:00:00+07:00", NOW)).toBe("6 ngày trước");
    expect(formatPostedAgo("không phải ngày", NOW)).toBe("-");
    expect(formatPostedAgo(null, NOW)).toBe("-");
  });

  it("trang chi tiết dùng dd/mm/yyyy theo giờ Việt Nam", () => {
    expect(formatDate("2026-12-06T10:00:00+07:00")).toBe("06/12/2026");
    // 23:30 giờ Việt Nam ngày 31/12 vẫn là ngày 31/12 dù UTC đã sang ngày khác
    expect(formatDate("2026-12-31T23:30:00+07:00")).toBe("31/12/2026");
  });
});
