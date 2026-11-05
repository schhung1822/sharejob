import { describe, expect, it } from "vitest";
import { DSR_DAYS, dsrDeadlines, effectiveDue } from "./dsr";

describe("dsrDeadlines (NĐ 356/2025)", () => {
  it("phản hồi 2 ngày làm việc - bỏ qua cuối tuần", () => {
    // Thứ Sáu 06/11/2026 10:00 giờ VN
    const fri = new Date("2026-11-06T03:00:00Z");
    const { acknowledgeDue } = dsrDeadlines("ACCESS", fri);
    // +2 ngày làm việc → Thứ Ba 10/11/2026
    expect(acknowledgeDue.toISOString().slice(0, 10)).toBe("2026-11-10");
  });

  it("thời hạn xử lý theo loại yêu cầu", () => {
    const from = new Date("2026-11-02T03:00:00Z");
    const day = 86_400_000;
    expect((dsrDeadlines("RECTIFY", from).dueAt.getTime() - from.getTime()) / day).toBe(10);
    expect((dsrDeadlines("WITHDRAW", from).dueAt.getTime() - from.getTime()) / day).toBe(15);
    expect((dsrDeadlines("ERASE", from).dueAt.getTime() - from.getTime()) / day).toBe(20);
    expect(DSR_DAYS.EXPORT).toBe(10);
    expect(DSR_DAYS.OBJECT).toBe(15);
  });

  it("hạn hiệu lực ưu tiên hạn đã gia hạn", () => {
    const dueAt = new Date("2026-11-12T00:00:00Z");
    const ext = new Date("2026-11-22T00:00:00Z");
    expect(effectiveDue({ dueAt, extendedDueAt: null })).toBe(dueAt);
    expect(effectiveDue({ dueAt, extendedDueAt: ext })).toBe(ext);
  });
});
