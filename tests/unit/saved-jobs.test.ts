import { describe, expect, it } from "vitest";
import { isSavableJobId, savedJobState } from "@/lib/saved-jobs";

const NOW = new Date("2026-12-17T03:00:00.000Z");
const days = (n: number) => new Date(NOW.getTime() + n * 86_400_000);

describe("isSavableJobId", () => {
  it("nhận mã cuid của tin thật", () => {
    expect(isSavableJobId("cm4k2x9a10000abcd1234efgh")).toBe(true);
  });
  it("không nhận tin minh hoạ hay tin nhập sẵn khi chưa có cơ sở dữ liệu", () => {
    expect(isSavableJobId("1001")).toBe(false);
    expect(isSavableJobId("ic123")).toBe(false);
    expect(isSavableJobId("")).toBe(false);
  });
});

describe("savedJobState", () => {
  it("tin đã đóng hoặc bị gỡ là không còn xem được, bất kể hạn", () => {
    expect(savedJobState({ status: "CLOSED", deadline: days(10) }, NOW)).toEqual({ kind: "unavailable" });
    expect(savedJobState({ status: "REJECTED", deadline: null }, NOW)).toEqual({ kind: "unavailable" });
  });
  it("quá hạn là hết hạn", () => {
    expect(savedJobState({ status: "PUBLISHED", deadline: days(-1) }, NOW)).toEqual({ kind: "expired" });
    expect(savedJobState({ status: "PUBLISHED", deadline: NOW }, NOW)).toEqual({ kind: "expired" });
  });
  it("còn không quá 7 ngày là sắp hết hạn", () => {
    expect(savedJobState({ status: "PUBLISHED", deadline: days(3) }, NOW)).toEqual({ kind: "soon", daysLeft: 3 });
    expect(savedJobState({ status: "PUBLISHED", deadline: days(7) }, NOW)).toEqual({ kind: "soon", daysLeft: 7 });
  });
  it("còn nhiều hơn 7 ngày là còn hạn", () => {
    expect(savedJobState({ status: "PUBLISHED", deadline: days(30) }, NOW)).toEqual({ kind: "open", daysLeft: 30 });
  });
  it("tin không đặt hạn coi như còn hạn", () => {
    expect(savedJobState({ status: "PUBLISHED", deadline: null }, NOW).kind).toBe("open");
  });
});
