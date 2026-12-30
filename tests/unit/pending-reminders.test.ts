import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findMany: vi.fn(),
  updateMany: vi.fn(),
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  readRows: vi.fn(),
  notify: vi.fn(),
  getSetting: vi.fn(),
  docs: vi.fn(),
  hasDatabase: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: {
    jobApplication: { findMany: m.findMany, updateMany: m.updateMany },
    jobPosting: { findUnique: m.findUnique, findFirst: m.findFirst },
  },
}));
vi.mock("@/lib/runtime", () => ({ hasDatabase: m.hasDatabase }));
vi.mock("@/server/jobapply/notify", () => ({ notifyEmployerOfPending: m.notify }));
vi.mock("@/server/jobapply/docs", () => ({ loadApplicationDocs: m.docs }));
vi.mock("@/server/settings", () => ({ getSetting: m.getSetting }));

import { sendPendingReminders } from "@/server/jobapply/pending-reminders";
import { RESPONSE_CLOCK_START } from "@/lib/hiring";
import { loadResponseBadge } from "@/server/jobapply/response";

const HOUR = 3_600_000;
const NOW = new Date("2026-12-19T03:00:00.000Z");
const ago = (hours: number) => new Date(NOW.getTime() - hours * HOUR);
const cfg = {
  employerReminderHours: 48,
  applicationNotifyEmployer: true,
  applicationViewEnabled: true,
  responseBadgeEnabled: true,
  responseBadgeMinApplications: 2,
};

beforeEach(() => {
  vi.resetAllMocks();
  m.getSetting.mockResolvedValue(cfg);
  m.notify.mockResolvedValue(undefined);
  m.hasDatabase.mockReturnValue(true);
  m.docs.mockResolvedValue({ ok: true, termsVersion: "1.7.0", privacyVersion: "1.7.0" });
});

describe("sendPendingReminders", () => {
  it.each([
    ["đặt 0 giờ", { employerReminderHours: 0 }],
    ["tắt email cho doanh nghiệp", { applicationNotifyEmployer: false }],
    ["tắt công tắc xem hồ sơ", { applicationViewEnabled: false }],
  ])("%s thì không truy vấn gì", async (_name, patch) => {
    m.getSetting.mockResolvedValue({ ...cfg, ...patch });
    expect(await sendPendingReminders(NOW)).toBe(0);
    expect(m.findMany).not.toHaveBeenCalled();
  });

  it("văn bản pháp lý chưa công bố đủ mới thì chưa nhắc", async () => {
    m.docs.mockResolvedValue({ ok: true, termsVersion: "1.6.0", privacyVersion: "1.7.0" });
    expect(await sendPendingReminders(NOW)).toBe(0);
    expect(m.findMany).not.toHaveBeenCalled();
  });

  it("chỉ chọn hồ sơ chưa trả lời quá hạn, chưa nhắc, của doanh nghiệp đã xác minh", async () => {
    m.findMany.mockResolvedValue([]);
    await sendPendingReminders(NOW);
    const where = m.findMany.mock.calls[0]![0].where;
    expect(where.status).toEqual({ in: ["SUBMITTED", "VIEWED"] });
    // Hồ sơ qua bước duyệt: đồng hồ chạy từ lúc nhà tuyển dụng nhận được, hồ sơ đang giữ thì không nhắc
    const window = { lte: ago(48), gt: ago(24 * 14) };
    expect(where.heldAt).toBeNull();
    expect(where.OR).toEqual([{ deliveredAt: null, createdAt: window }, { deliveredAt: window }]);
    expect(where.pendingReminderAt).toBeNull();
    expect(where.applicant.status).toBe("ACTIVE");
    expect(where.posting.employer.verifiedAt).toEqual({ not: null });
  });

  it("gộp một email cho mỗi tin, đánh dấu trước khi gửi, không gửi đôi", async () => {
    m.findMany.mockResolvedValue([
      { id: "a", postingId: "p1" },
      { id: "b", postingId: "p1" },
      { id: "c", postingId: "p2" },
    ]);
    m.updateMany.mockResolvedValueOnce({ count: 2 }).mockResolvedValueOnce({ count: 0 });
    expect(await sendPendingReminders(NOW)).toBe(1);
    expect(m.updateMany.mock.calls[0]![0].data).toEqual({ pendingReminderAt: NOW });
    expect(m.updateMany.mock.invocationCallOrder[0]).toBeLessThan(m.notify.mock.invocationCallOrder[0]!);
    expect(m.notify).toHaveBeenCalledTimes(1);
    expect(m.notify).toHaveBeenCalledWith("p1", 2);
  });
});

describe("loadResponseBadge", () => {
  const answered = { createdAt: ago(100), firstResponseAt: ago(90) };
  beforeEach(() => {
    m.findFirst.mockResolvedValue({ employerId: "e1" });
    m.findMany.mockResolvedValue([answered, answered, answered, answered, answered]);
    // Nhãn ra ngoài khu của người đăng cần bản văn bản nêu đủ nơi hiển thị (không phải bản 1.7.0)
    m.docs.mockResolvedValue({ ok: true, termsVersion: "2.9.0", privacyVersion: "2.11.0" });
  });

  it("đủ điều kiện: tính trên mọi tin của nhà tuyển dụng, chỉ đọc hai mốc thời gian, trả số đã làm thô", async () => {
    expect(await loadResponseBadge("tin-a", NOW)).toEqual({ days: 1, rate: 1, total: 5 });
    // Không hiện với tin nhận thay, hộ kinh doanh và doanh nghiệp đã được ẩn
    expect(m.findFirst.mock.calls[0]![0].where).toEqual({
      slug: "tin-a",
      employer: { managed: false, businessType: "COMPANY", responseHiddenAt: null },
    });
    const arg = m.findMany.mock.calls[0]![0];
    expect(arg.select).toEqual({ createdAt: true, deliveredAt: true, firstResponseAt: true });
    expect(arg.where.posting).toEqual({ employerId: "e1" });
    expect(arg.where.status).toEqual({ not: "WITHDRAWN" });
    expect(arg.where.heldAt).toBeNull();
    expect(arg.where.applicant).toEqual({ status: "ACTIVE" });
    // 90 ngày gần nhất nhưng không lùi quá mốc 19/12/2026 (thời điểm phản hồi cũ hơn là số chép ngược)
    expect(arg.where.createdAt).toEqual({ gte: RESPONSE_CLOCK_START });
    const later = new Date("2027-06-01T00:00:00.000Z");
    await loadResponseBadge("tin-a", later);
    expect(m.findMany.mock.calls[1]![0].where.createdAt).toEqual({ gte: new Date(later.getTime() - 90 * 86_400_000) });
  });

  it("doanh nghiệp không được hiện số liệu thì không đọc hồ sơ", async () => {
    m.findFirst.mockResolvedValue(null);
    expect(await loadResponseBadge("tin-a", NOW)).toBeNull();
    expect(m.findMany).not.toHaveBeenCalled();
  });

  it("tắt công tắc, chưa có DB hoặc văn bản chưa đủ mới thì không đọc hồ sơ", async () => {
    m.getSetting.mockResolvedValue({ ...cfg, responseBadgeEnabled: false });
    expect(await loadResponseBadge("tin-a", NOW)).toBeNull();
    m.getSetting.mockResolvedValue(cfg);
    // Bản 1.7.0 chỉ nói "trên tin": chưa đủ cho các nơi hiển thị mới
    m.docs.mockResolvedValue({ ok: true, termsVersion: "1.7.0", privacyVersion: "1.7.0" });
    expect(await loadResponseBadge("tin-a", NOW)).toBeNull();
    m.docs.mockResolvedValue({ ok: true, termsVersion: "2.9.0", privacyVersion: "2.10.0" });
    expect(await loadResponseBadge("tin-a", NOW)).toBeNull();
    m.docs.mockResolvedValue({ ok: true, termsVersion: "2.9.0", privacyVersion: "2.11.0" });
    m.hasDatabase.mockReturnValue(false);
    expect(await loadResponseBadge("tin-a", NOW)).toBeNull();
    expect(m.findMany).not.toHaveBeenCalled();
  });

  it("chưa đủ số hồ sơ tối thiểu thì không hiện; cài đặt thấp hơn sàn vẫn tính theo sàn", async () => {
    // Cài đặt để 2 nhưng sàn là 5
    m.findMany.mockResolvedValue([answered, answered, answered, answered]);
    expect(await loadResponseBadge("tin-a", NOW)).toBeNull();
  });
});
