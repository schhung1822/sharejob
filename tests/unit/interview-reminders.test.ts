import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findMany: vi.fn(),
  updateMany: vi.fn(),
  notify: vi.fn(),
  getSetting: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: { jobApplication: { findMany: m.findMany, updateMany: m.updateMany } } }));
vi.mock("@/server/jobapply/notify", () => ({ notifyApplicantOfInterview: m.notify }));
vi.mock("@/server/settings", () => ({ getSetting: m.getSetting }));

import { sendInterviewReminders } from "@/server/jobapply/reminders";

const NOW = new Date("2026-12-17T03:00:00.000Z");
const AT = new Date("2026-12-18T02:00:00.000Z");
const row = (id: string) => ({
  id,
  applicantId: "u-" + id,
  postingTitle: "Kế toán",
  companyName: "Công ty A",
  interviewAt: AT,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.getSetting.mockResolvedValue({ applicationNotifyCandidate: true });
  m.notify.mockResolvedValue(undefined);
  m.updateMany.mockResolvedValue({ count: 1 });
});

describe("sendInterviewReminders", () => {
  it("tắt thông báo ứng viên thì không truy vấn gì", async () => {
    m.getSetting.mockResolvedValue({ applicationNotifyCandidate: false });
    expect(await sendInterviewReminders(NOW)).toBe(0);
    expect(m.findMany).not.toHaveBeenCalled();
  });

  it("chỉ chọn hồ sơ đang mời phỏng vấn, giờ hẹn trong 36 giờ tới, chưa nhắc, ứng viên còn hoạt động", async () => {
    m.findMany.mockResolvedValue([]);
    await sendInterviewReminders(NOW);
    const where = m.findMany.mock.calls[0]![0].where;
    expect(where.status).toBe("INTERVIEW");
    expect(where.interviewRemindedAt).toBeNull();
    expect(where.interviewAt.gt).toEqual(NOW);
    expect(where.interviewAt.lte).toEqual(new Date(NOW.getTime() + 36 * 3600_000));
    expect(where.applicant.status).toBe("ACTIVE");
  });

  it("đánh dấu đã nhắc trước khi gửi, mỗi hồ sơ một email, email không mang địa điểm", async () => {
    m.findMany.mockResolvedValue([row("a"), row("b")]);
    expect(await sendInterviewReminders(NOW)).toBe(2);
    expect(m.updateMany.mock.invocationCallOrder[0]).toBeLessThan(m.notify.mock.invocationCallOrder[0]!);
    expect(m.updateMany.mock.calls[0]![0].data).toEqual({ interviewRemindedAt: NOW });
    expect(m.notify).toHaveBeenCalledTimes(2);
    expect(Object.keys(m.notify.mock.calls[0]![0]).sort()).toEqual(
      ["applicantId", "companyName", "interviewAt", "postingTitle"].sort(),
    );
  });

  it("hồ sơ đã bị lần chạy khác nhận trước (không cập nhật được dòng nào) thì không gửi đôi", async () => {
    m.findMany.mockResolvedValue([row("a")]);
    m.updateMany.mockResolvedValue({ count: 0 });
    expect(await sendInterviewReminders(NOW)).toBe(0);
    expect(m.notify).not.toHaveBeenCalled();
  });
});
