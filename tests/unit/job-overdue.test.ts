import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findMany: vi.fn(),
  updateMany: vi.fn(),
  send: vi.fn(),
  hours: 72,
  privacy: "2.7.0",
  email: "hotro@vidu.test",
}));
vi.mock("@/lib/db", () => ({ db: { jobApplication: { findMany: m.findMany, updateMany: m.updateMany } } }));
vi.mock("@/server/settings", () => ({
  getSetting: async (k: string) => (k === "jobs" ? { staffEscalateHours: m.hours } : { supportEmail: m.email }),
}));
vi.mock("@/server/legal", () => ({ getPublishedDoc: async () => ({ version: m.privacy }) }));
vi.mock("@/server/mcp/url", () => ({ appBaseUrl: async () => "https://vidu.test" }));
vi.mock("@/server/messaging/transactional", () => ({ sendTransactional: m.send }));

import { alertStaffOfOverdue, listOverduePostings } from "@/server/jobapply/overdue";

const NOW = new Date("2026-12-25T03:00:00Z");
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000);
const app = (id: string, o: object) => ({
  createdAt: ago(80),
  deliveredAt: null,
  referral: null,
  posting: { id, title: `Tin ${id}`, employer: { id: `e-${id}`, name: "Công ty" } },
  ...o,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.hours = 72;
  m.privacy = "2.7.0";
  m.email = "hotro@vidu.test";
  m.findMany.mockResolvedValue([]);
  m.updateMany.mockResolvedValue({ count: 0 });
});

describe("hồ sơ doanh nghiệp để quá lâu", () => {
  it("chỉ hồ sơ nhà tuyển dụng đã nhận được, không phải tin sharejob.vn nhận thay", async () => {
    await listOverduePostings(NOW);
    const { where, select } = m.findMany.mock.calls[0]![0];
    expect(where).toMatchObject({ heldAt: null, posting: { employer: { managed: false, verifiedAt: { not: null } } } });
    expect(where.OR[1].deliveredAt.lte).toEqual(ago(72));
    expect(JSON.stringify(select)).not.toMatch(/Enc|cvTitle|applicant/);
  });

  it("gom theo tin, tin chờ lâu nhất đứng đầu, đếm riêng hồ sơ được giới thiệu", async () => {
    m.findMany.mockResolvedValue([
      app("a", {}),
      app("b", { createdAt: ago(200), deliveredAt: ago(90), referral: { revokedAt: null } }),
      app("a", { referral: { revokedAt: NOW } }),
    ]);
    const { rows } = await listOverduePostings(NOW);
    expect(rows.map((r) => [r.postingId, r.count, r.referred, r.oldest])).toEqual([
      ["b", 1, 1, ago(90)],
      ["a", 2, 0, ago(80)],
    ]);
  });

  it("0 giờ là tắt; chưa có email hỗ trợ thì không đánh dấu để còn báo sau", async () => {
    m.hours = 0;
    expect((await listOverduePostings(NOW)).rows).toEqual([]);
    expect(await alertStaffOfOverdue(NOW)).toBe(0);
    m.hours = 72;
    m.email = " ";
    expect(await alertStaffOfOverdue(NOW)).toBe(0);
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("chính sách nói về việc này chưa công bố thì chưa chạy", async () => {
    m.privacy = "2.6.0";
    expect(await listOverduePostings(NOW)).toEqual({ hours: 0, rows: [] });
    expect(await alertStaffOfOverdue(NOW)).toBe(0);
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("một email gộp, chỉ có con số; gửi lỗi không làm hỏng bảo trì", async () => {
    m.updateMany.mockResolvedValue({ count: 2 });
    m.findMany.mockResolvedValue([app("a", {}), app("a", {})]);
    m.send.mockRejectedValueOnce(new Error("smtp"));
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
    expect(await alertStaffOfOverdue(NOW)).toBe(2);
    expect(m.updateMany.mock.calls[0]![0].where.staffAlertAt).toBeNull();
    expect(m.send.mock.calls[0]![2]).toEqual({
      count: "2",
      postings: "1",
      hours: "72",
      link: "https://vidu.test/admin/tin-tuyen-dung/cho-phan-hoi",
    });
  });
});
