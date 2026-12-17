import { describe, expect, it } from "vitest";
import {
  INTERVIEW_MAX_DAYS_AHEAD,
  checkInterviewAt,
  checkInterviewPlace,
  interviewReminderRange,
  interviewView,
  parseInterviewLocal,
  toInterviewLocal,
} from "@/lib/interview";

const NOW = new Date("2026-12-17T03:00:00.000Z"); // 10:00 giờ Việt Nam
const DAY = 86_400_000;

describe("parseInterviewLocal - ô datetime-local hiểu là giờ Việt Nam", () => {
  it("09:00 ngày 20/12/2026 giờ Việt Nam = 02:00 UTC", () => {
    expect(parseInterviewLocal("2026-12-20T09:00")?.toISOString()).toBe("2026-12-20T02:00:00.000Z");
  });
  it("giờ sớm trước 7 giờ sáng rơi về ngày hôm trước theo UTC", () => {
    expect(parseInterviewLocal("2026-12-20T06:30")?.toISOString()).toBe("2026-12-19T23:30:00.000Z");
  });
  it("từ chối chuỗi sai định dạng và ngày giờ không có thật", () => {
    for (const bad of [
      "",
      "20/12/2026 09:00",
      "2026-12-20",
      "2026-02-30T09:00",
      "2026-12-20T25:00",
      "2026-12-20T09:60",
    ])
      expect(parseInterviewLocal(bad)).toBeNull();
  });
  it("toInterviewLocal là phép ngược của parseInterviewLocal", () => {
    expect(toInterviewLocal(parseInterviewLocal("2026-12-20T09:05")!)).toBe("2026-12-20T09:05");
  });
});

describe("checkInterviewAt", () => {
  it("giờ hẹn phải ở tương lai", () => {
    expect(checkInterviewAt(new Date(NOW.getTime() - 1000), NOW)).toMatch(/tương lai/);
    expect(checkInterviewAt(NOW, NOW)).toMatch(/tương lai/);
    expect(checkInterviewAt(new Date(NOW.getTime() + 3600_000), NOW)).toBeNull();
  });
  it("không hẹn xa quá 90 ngày", () => {
    expect(checkInterviewAt(new Date(NOW.getTime() + INTERVIEW_MAX_DAYS_AHEAD * DAY), NOW)).toBeNull();
    expect(checkInterviewAt(new Date(NOW.getTime() + (INTERVIEW_MAX_DAYS_AHEAD + 1) * DAY), NOW)).toMatch(/90 ngày/);
  });
});

describe("checkInterviewPlace", () => {
  it("nhận địa điểm thường", () => {
    expect(checkInterviewPlace("Văn phòng tầng 5, 12 Nguyễn Huệ, Quận 1")).toBeNull();
    expect(checkInterviewPlace("Phỏng vấn trực tuyến")).toBeNull();
  });
  it("chặn đường dẫn, số giấy tờ, yêu cầu đóng tiền và quá dài", () => {
    expect(checkInterviewPlace("Vào https://example.com/meet")).not.toBeNull();
    expect(checkInterviewPlace("Mang theo CCCD 012345678901")).not.toBeNull();
    expect(checkInterviewPlace("Đóng phí giữ chỗ 500k khi đến")).not.toBeNull();
    expect(checkInterviewPlace("a".repeat(201))).toMatch(/200 ký tự/);
  });
});

describe("interviewReminderRange", () => {
  it("nhắc các cuộc hẹn trong 36 giờ tới", () => {
    const r = interviewReminderRange(NOW);
    expect(r.from).toEqual(NOW);
    expect(r.to).toEqual(new Date(NOW.getTime() + 36 * 3600_000));
  });
});

describe("interviewView", () => {
  it("chưa có lịch thì ô nhập rỗng, không có nhãn", () => {
    expect(interviewView(null, null)).toEqual({ interviewAt: "", interviewAtLabel: null, interviewPlace: "" });
  });
  it("có lịch thì trả giá trị ô nhập, nhãn giờ Việt Nam và địa điểm", () => {
    const v = interviewView(new Date("2026-12-20T02:00:00.000Z"), "Tầng 5");
    expect(v.interviewAt).toBe("2026-12-20T09:00");
    expect(v.interviewAtLabel).toContain("20/12/2026");
    expect(v.interviewAtLabel).toContain("09:00");
    expect(v.interviewPlace).toBe("Tầng 5");
  });
});
