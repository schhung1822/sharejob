import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getSetting: vi.fn(),
  getInboxPosting: vi.fn(),
  inboxStatusCounts: vi.fn(),
  listInbox: vi.fn(),
  notFound: vi.fn(),
  loadHiringGate: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  notFound: mocks.notFound,
}));
vi.mock("@/server/auth/session", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/server/settings", () => ({ getSetting: mocks.getSetting }));
vi.mock("@/server/jobapply/employer-actions", () => ({ updateApplicationStatusAction: vi.fn() }));
vi.mock("@/server/jobapply/hiring", () => ({ loadHiringGate: mocks.loadHiringGate }));
vi.mock("@/server/jobapply/employer", () => ({
  getInboxPosting: mocks.getInboxPosting,
  inboxStatusCounts: mocks.inboxStatusCounts,
  listInbox: mocks.listInbox,
}));

import PostingApplicationsPage from "@/app/app/tin-tuyen-dung/[id]/ho-so/page";
import { EMPLOYER_HANDLING_NOTES, EMPLOYER_UNVERIFIED_MESSAGE, VIEW_DISABLED_MESSAGE } from "@/lib/job-application";

const ID = "cmpost000000000000000001";
const render = async (sp: Record<string, string | undefined> = {}, id = ID) =>
  renderToStaticMarkup(
    (await PostingApplicationsPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve(sp),
    })) as ReactElement,
  );

const posting = (patch: Record<string, unknown> = {}) => ({
  id: ID,
  slug: "ke-toan-abc12345",
  title: "Kế toán tổng hợp",
  status: "PUBLISHED",
  deadline: null,
  companyName: "Công ty Ví Dụ",
  taxCode: "0312345678",
  legalName: "CÔNG TY TNHH VÍ DỤ",
  verified: true,
  ...patch,
});
const counts = (patch: Record<string, number> = {}) => ({
  SUBMITTED: 0,
  VIEWED: 0,
  SHORTLISTED: 0,
  INTERVIEW: 0,
  OFFERED: 0,
  HIRED: 0,
  REJECTED: 0,
  WITHDRAWN: 0,
  ...patch,
});
const item = (patch: Record<string, unknown> = {}) => ({
  id: "cmapp0000000000000000001",
  status: "SUBMITTED",
  applicantName: "Nguyễn Văn An",
  cvTitle: "CV Kế toán",
  message: "Em xin được trao đổi.",
  statusNote: null,
  createdAt: new Date("2026-12-10T03:00:00Z"),
  statusAt: new Date("2026-12-10T03:00:00Z"),
  viewedAt: null,
  views: 0,
  downloads: 0,
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireUser.mockResolvedValue({ id: "employer" });
  mocks.getSetting.mockResolvedValue({ applicationViewEnabled: true });
  mocks.getInboxPosting.mockResolvedValue(posting());
  mocks.inboxStatusCounts.mockResolvedValue(counts());
  mocks.listInbox.mockResolvedValue([]);
  mocks.loadHiringGate.mockResolvedValue({ docsReady: false, rejectReasons: [], screeningMax: 0 });
  mocks.notFound.mockImplementation(() => {
    throw new Error("NOT_FOUND");
  });
});

describe("trang hộp thư hồ sơ của doanh nghiệp", () => {
  it("tin của người khác hoặc mã sai dạng: 404, không đọc hồ sơ", async () => {
    mocks.getInboxPosting.mockResolvedValue(null);
    await expect(render()).rejects.toThrow("NOT_FOUND");
    await expect(render({}, "../etc")).rejects.toThrow("NOT_FOUND");
    expect(mocks.listInbox).not.toHaveBeenCalled();
  });

  it("chỉ tìm tin của chính người đang đăng nhập", async () => {
    await render();
    expect(mocks.getInboxPosting).toHaveBeenCalledWith("employer", ID);
  });

  it("chưa xác minh: hiện lời giải thích và thông tin đã khai, KHÔNG đọc nội dung hồ sơ", async () => {
    mocks.getInboxPosting.mockResolvedValue(posting({ verified: false }));
    mocks.inboxStatusCounts.mockResolvedValue(counts({ SUBMITTED: 2, VIEWED: 1 }));
    mocks.listInbox.mockResolvedValue([item()]);
    const html = await render();
    expect(html).toContain("Chờ xác minh doanh nghiệp");
    expect(html).toContain(EMPLOYER_UNVERIFIED_MESSAGE);
    expect(html).toContain("mã số thuế 0312345678, CÔNG TY TNHH VÍ DỤ");
    expect(html).toContain("Đang có 3 hồ sơ chờ bạn");
    expect(html).not.toContain("Nguyễn Văn An");
    expect(mocks.listInbox).not.toHaveBeenCalled();
  });

  it("chưa xác minh và chưa khai mã số thuế: nhắc khai", async () => {
    mocks.getInboxPosting.mockResolvedValue(posting({ verified: false, taxCode: null, legalName: null }));
    const html = await render();
    expect(html).toContain("Bạn chưa khai mã số thuế và tên pháp lý.");
  });

  it("đã xác minh nhưng công tắc xem hồ sơ tắt: báo rõ và không đọc nội dung hồ sơ", async () => {
    mocks.getSetting.mockResolvedValue({ applicationViewEnabled: false });
    mocks.inboxStatusCounts.mockResolvedValue(counts({ SUBMITTED: 1 }));
    const html = await render();
    expect(html).toContain(VIEW_DISABLED_MESSAGE);
    expect(html).not.toContain("Chờ xác minh doanh nghiệp");
    expect(mocks.listInbox).not.toHaveBeenCalled();
  });

  it("lời nhắc xử lý hồ sơ luôn hiện (kể cả chưa xác minh)", async () => {
    for (const verified of [true, false]) {
      mocks.getInboxPosting.mockResolvedValue(posting({ verified }));
      const html = await render();
      for (const note of EMPLOYER_HANDLING_NOTES) expect(html).toContain(note.replace(/&/g, "&amp;"));
      expect(html).toContain("/dieu-khoan#4b-dang-tin-tuyen-dung");
    }
  });

  it("đã xác minh, chưa có hồ sơ: trạng thái trống có hướng dẫn", async () => {
    const html = await render();
    expect(html).toContain("Chưa có hồ sơ nào");
    expect(html).toContain("bạn nhận email thông báo");
  });

  it("có hồ sơ: hiện tên, CV, trạng thái và các nút lọc kèm số lượng", async () => {
    mocks.inboxStatusCounts.mockResolvedValue(counts({ SUBMITTED: 1, INTERVIEW: 2, WITHDRAWN: 1 }));
    mocks.listInbox.mockResolvedValue([
      item(),
      item({ id: "cmapp0000000000000000002", status: "WITHDRAWN", applicantName: null, cvTitle: "" }),
    ]);
    const html = await render();
    expect(html).toContain("Nguyễn Văn An");
    expect(html).toContain("CV Kế toán");
    expect(html).toContain("Ứng viên đã rút hồ sơ");
    // Nút lọc: "Tất cả" cộng cả hồ sơ đã rút; chỉ trạng thái có hồ sơ mới có nút
    expect(html).toContain("Tất cả · 4");
    expect(html).toContain("Mời phỏng vấn · 2");
    expect(html).not.toContain("Đã nhận việc ·");
    expect(html).toContain(`/app/tin-tuyen-dung/${ID}/ho-so?trang-thai=INTERVIEW`);
  });

  it("bảng theo trạng thái (?kieu=bang): đọc mọi trạng thái, bỏ qua bộ lọc, nhắc số hồ sơ đã rút", async () => {
    mocks.inboxStatusCounts.mockResolvedValue(counts({ SUBMITTED: 1, WITHDRAWN: 2 }));
    mocks.listInbox.mockResolvedValue([item()]);
    const html = await render({ kieu: "bang", "trang-thai": "INTERVIEW" });
    expect(mocks.listInbox).toHaveBeenLastCalledWith(ID, null);
    expect(html).toContain("Bảng theo trạng thái");
    expect(html).toContain("2 hồ sơ đã rút không hiện ở bảng.");
    expect(html).toContain("Nguyễn Văn An");
    expect(html).not.toContain('aria-label="Lọc theo trạng thái"');
  });

  it("lọc theo trạng thái trên URL; giá trị lạ bị bỏ qua", async () => {
    await render({ "trang-thai": "INTERVIEW" });
    expect(mocks.listInbox).toHaveBeenLastCalledWith(ID, "INTERVIEW");
    await render({ "trang-thai": "x'; drop table" });
    expect(mocks.listInbox).toHaveBeenLastCalledWith(ID, null);
  });

  it("bộ lọc không có hồ sơ nào: báo riêng, vẫn giữ nút của trạng thái đang chọn", async () => {
    mocks.inboxStatusCounts.mockResolvedValue(counts({ SUBMITTED: 3 }));
    const html = await render({ "trang-thai": "HIRED" });
    expect(html).toContain("Không có hồ sơ nào ở trạng thái này");
    expect(html).toMatch(/aria-current="page"[^>]*>[^<]*Đã nhận việc · 0/);
  });
});
