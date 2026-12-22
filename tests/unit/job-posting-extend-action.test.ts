import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_POSTING_FORM } from "@/lib/job-posting";

/* Gia hạn tin và nhân bản tin mang theo logo: quyền, điều kiện, ghi nhật ký. */

const mocks = vi.hoisted(() => ({
  getSetting: vi.fn(),
  getOwnPosting: vi.fn(),
  extendPosting: vi.fn(),
  readOwnLogo: vi.fn(),
  savePosting: vi.fn(),
  readLogoChange: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/session", () => ({ assertUser: async () => ({ id: "owner" }) }));
vi.mock("@/server/audit", () => ({ audit: mocks.audit }));
vi.mock("@/server/settings", () => ({ getSetting: mocks.getSetting }));
vi.mock("@/server/legal", () => ({
  getPublishedDoc: async () => null,
  recordConsent: async () => undefined,
}));
vi.mock("@/server/jobboard", () => ({
  getJobCatalog: async () => ({
    fields: [{ slug: "sales", name: "Kinh doanh" }],
    provinces: [{ slug: "ha-noi", name: "Hà Nội" }],
  }),
}));
vi.mock("@/server/jobposting/logo", () => ({ readLogoChange: mocks.readLogoChange }));
vi.mock("@/server/jobposting/repo", () => ({
  closePosting: vi.fn(),
  deletePosting: vi.fn(),
  getOwnPosting: mocks.getOwnPosting,
  extendPosting: mocks.extendPosting,
  readOwnLogo: mocks.readOwnLogo,
  savePosting: mocks.savePosting,
}));

import { extendJobPostingAction, saveJobPostingAction } from "@/server/jobposting/actions";

const DAY = 86_400_000;
const CFG = { postingEnabled: true, postingDays: 30, extendWindowDays: 7, extendGraceDays: 30, maxPendingPerUser: 5, descriptionMinChars: 100 };
const posting = (over: Record<string, unknown> = {}) => ({
  id: "p1",
  status: "PUBLISHED",
  deadline: new Date(Date.now() + 3 * DAY),
  employer: { verifiedAt: new Date("2026-12-01T00:00:00Z") },
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getSetting.mockResolvedValue(CFG);
  mocks.extendPosting.mockResolvedValue(undefined);
  mocks.audit.mockResolvedValue(undefined);
});

describe("extendJobPostingAction", () => {
  it("gia hạn tin đủ điều kiện: ghi hạn mới có điều kiện theo hạn cũ và ghi nhật ký", async () => {
    const p = posting();
    mocks.getOwnPosting.mockResolvedValue(p);
    const r = await extendJobPostingAction("p1");
    expect(r.ok).toBe(true);
    expect(mocks.extendPosting).toHaveBeenCalledTimes(1);
    const [userId, id, expected, next] = mocks.extendPosting.mock.calls[0]!;
    expect(userId).toBe("owner");
    expect(id).toBe("p1");
    expect(expected).toEqual(p.deadline);
    expect((next as Date).getTime()).toBe((p.deadline as Date).getTime() + 30 * DAY);
    expect(mocks.audit.mock.calls[0]![0]).toMatchObject({ action: "jobposting.extend", targetId: "p1" });
  });

  it("tin của người khác hoặc không có: báo lỗi, không ghi gì", async () => {
    mocks.getOwnPosting.mockResolvedValue(null);
    const r = await extendJobPostingAction("p1");
    expect(r.ok).toBe(false);
    expect(mocks.extendPosting).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("doanh nghiệp chưa xác minh: không gia hạn", async () => {
    mocks.getOwnPosting.mockResolvedValue(posting({ employer: { verifiedAt: null } }));
    const r = await extendJobPostingAction("p1");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("xác minh");
    expect(mocks.extendPosting).not.toHaveBeenCalled();
  });

  it("còn quá nhiều ngày hoặc tin chưa duyệt: không gia hạn", async () => {
    mocks.getOwnPosting.mockResolvedValue(posting({ deadline: new Date(Date.now() + 20 * DAY) }));
    expect((await extendJobPostingAction("p1")).ok).toBe(false);
    mocks.getOwnPosting.mockResolvedValue(posting({ status: "PENDING" }));
    expect((await extendJobPostingAction("p1")).ok).toBe(false);
    expect(mocks.extendPosting).not.toHaveBeenCalled();
  });

  it("tin vừa bị đổi giữa chừng (ghi có điều kiện thất bại): trả lỗi tiếng Việt, không ghi nhật ký", async () => {
    mocks.getOwnPosting.mockResolvedValue(posting());
    mocks.extendPosting.mockRejectedValue(new (await import("@/lib/action")).ActionError("Tin vừa thay đổi."));
    const r = await extendJobPostingAction("p1");
    expect(r.ok).toBe(false);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});

const validForm = {
  ...EMPTY_POSTING_FORM,
  companyName: "Công ty Ví Dụ",
  companyWebsite: "https://vidu.vn",
  title: "Nhân viên kinh doanh",
  headcount: "2",
  salaryMin: "12",
  salaryMax: "18",
  fieldSlug: "sales",
  provinceSlugs: ["ha-noi"],
  description: "Phụ trách tìm kiếm và chăm sóc khách hàng doanh nghiệp, báo giá, theo dõi hợp đồng và phối hợp với bộ phận kỹ thuật để triển khai.",
  receiverDuty: true,
  taxCode: "0101234567",
  legalName: "Công ty TNHH Ví Dụ",
  confirmed: true,
  publicConsent: true,
};
const formData = (extra: Record<string, string> = {}) => {
  const fd = new FormData();
  fd.set("data", JSON.stringify(validForm));
  for (const [k, v] of Object.entries(extra)) fd.set(k, v);
  return fd;
};

describe("nhân bản tin mang theo logo", () => {
  beforeEach(() => {
    mocks.savePosting.mockResolvedValue({ id: "new1" });
    mocks.readLogoChange.mockResolvedValue({ kind: "keep" });
  });

  it("tin mới có copyLogoFrom: lấy logo của tin gốc thuộc chính người này", async () => {
    const data = Buffer.from("webp");
    mocks.readOwnLogo.mockResolvedValue(data);
    const r = await saveJobPostingAction(formData({ copyLogoFrom: "p1" }));
    expect(r.ok).toBe(true);
    expect(mocks.readOwnLogo).toHaveBeenCalledWith("owner", "p1");
    expect(mocks.savePosting.mock.calls[0]![4]).toEqual({ kind: "set", data });
  });

  it("tin gốc không phải của người này (không có logo trả về): không gắn logo", async () => {
    mocks.readOwnLogo.mockResolvedValue(null);
    await saveJobPostingAction(formData({ copyLogoFrom: "tin-nguoi-khac" }));
    expect(mocks.savePosting.mock.calls[0]![4]).toEqual({ kind: "keep" });
  });

  it("người dùng đã chọn logo khác hoặc bỏ logo thì không ghi đè bằng logo tin gốc", async () => {
    mocks.readLogoChange.mockResolvedValue({ kind: "remove" });
    await saveJobPostingAction(formData({ copyLogoFrom: "p1" }));
    expect(mocks.readOwnLogo).not.toHaveBeenCalled();
    expect(mocks.savePosting.mock.calls[0]![4]).toEqual({ kind: "remove" });
  });

  it("sửa tin có sẵn (có id) thì bỏ qua copyLogoFrom", async () => {
    await saveJobPostingAction(formData({ id: "p9", copyLogoFrom: "p1" }));
    expect(mocks.readOwnLogo).not.toHaveBeenCalled();
    expect(mocks.savePosting.mock.calls[0]![4]).toEqual({ kind: "keep" });
  });
});
