import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getSetting: vi.fn(),
  listOwnApplications: vi.fn(),
  getApplyTarget: vi.fn(),
  getOwnApplicationFor: vi.fn(),
  listReadyCvs: vi.fn(),
  loadApplicationDocs: vi.fn(),
  redirect: vi.fn(),
  notFound: vi.fn(),
  resolveReferrer: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  redirect: mocks.redirect,
  notFound: mocks.notFound,
}));
vi.mock("@/server/auth/session", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/server/settings", () => ({
  getSetting: (key: string) =>
    key === "site" ? Promise.resolve({ supportEmail: "hotro@sharejob.example" }) : mocks.getSetting(key),
}));
vi.mock("@/server/jobapply/actions", () => ({ applyToJobAction: vi.fn(), withdrawApplicationAction: vi.fn() }));
vi.mock("@/server/jobapply/docs", () => ({
  loadApplicationDocs: mocks.loadApplicationDocs,
  uploadDocsReady: (d: { privacyVersion: string }) => d.privacyVersion === "1.7.0",
}));
vi.mock("@/server/collaborator/referral", () => ({ resolveReferrer: mocks.resolveReferrer }));
vi.mock("@/server/jobapply/repo", () => ({
  listOwnApplications: mocks.listOwnApplications,
  getApplyTarget: mocks.getApplyTarget,
  getOwnApplicationFor: mocks.getOwnApplicationFor,
  listReadyCvs: mocks.listReadyCvs,
}));

import ApplyPage from "@/app/app/ung-tuyen/[slug]/page";
import MyApplicationsPage from "@/app/app/ung-tuyen/page";
import { APPLICATION_DOCS_OUTDATED_MESSAGE, APPLICATION_WITHDRAW_NOTE } from "@/lib/job-application";

const html = async (page: Promise<ReactElement>) => renderToStaticMarkup(await page);
const FUTURE = new Date(Date.now() + 10 * 86_400_000);
const jobs = () => ({ retentionDays: 180 });
const target = (patch: Record<string, unknown> = {}) => ({
  id: "post1",
  slug: "ke-toan-abc12345",
  title: "Kế toán tổng hợp",
  status: "PUBLISHED",
  deadline: FUTURE,
  acceptApplications: true,
  companyName: "Công ty Ví Dụ",
  ownerId: "employer-user",
  ownerStatus: "ACTIVE",
  employerVerified: true,
  ...patch,
});
const application = (patch: Record<string, unknown> = {}) => ({
  id: "cmapp0000000000000000001",
  status: "SUBMITTED",
  cvTitle: "CV Kế toán",
  message: "Em xin được trao đổi.",
  statusNote: null,
  createdAt: new Date("2026-12-10T03:00:00Z"),
  statusAt: new Date("2026-12-10T03:00:00Z"),
  hasFile: true,
  viewedAt: null,
  downloads: 0,
  posting: { slug: "ke-toan-abc12345", title: "Kế toán tổng hợp", company: "Công ty Ví Dụ", visible: true },
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireUser.mockResolvedValue({ id: "u1" });
  mocks.getSetting.mockResolvedValue(jobs());
  mocks.redirect.mockImplementation((to: string) => {
    throw new Error(`REDIRECT ${to}`);
  });
  mocks.notFound.mockImplementation(() => {
    throw new Error("NOT_FOUND");
  });
  mocks.listOwnApplications.mockResolvedValue([]);
  mocks.getApplyTarget.mockResolvedValue(target());
  mocks.getOwnApplicationFor.mockResolvedValue(null);
  mocks.resolveReferrer.mockResolvedValue(null);
  mocks.loadApplicationDocs.mockResolvedValue({ ok: true, termsVersion: "1.4.0", privacyVersion: "1.4.0" });
  mocks.listReadyCvs.mockResolvedValue([
    {
      id: "cmcv0000000000000000001",
      title: "CV Kế toán",
      templateName: "Thanh lịch",
      createdAt: new Date("2026-12-01"),
    },
  ]);
});

describe("trang Việc đã ứng tuyển", () => {
  it("chưa có hồ sơ: trạng thái trống có nút xem việc làm", async () => {
    const out = await html(MyApplicationsPage());
    expect(out).toContain("Bạn chưa nộp hồ sơ nào");
    expect(out).toContain('href="/viec-lam"');
  });

  it("hồ sơ đã nộp còn hiệu lực: rút được, không có nút Nộp lại", async () => {
    mocks.listOwnApplications.mockResolvedValue([application()]);
    const out = await html(MyApplicationsPage());
    expect(out).toContain("Rút hồ sơ");
    expect(out).not.toContain("Nộp lại");
  });

  it("hồ sơ đang xử lý: trạng thái, ghi chú của doanh nghiệp, lời nhắn, link xem CV đã gửi", async () => {
    mocks.listOwnApplications.mockResolvedValue([
      application({ status: "INTERVIEW", statusNote: "Hẹn phỏng vấn 9h thứ Hai." }),
    ]);
    const out = await html(MyApplicationsPage());
    expect(out).toContain("Mời phỏng vấn");
    expect(out).toContain("Ghi chú từ nhà tuyển dụng:");
    expect(out).toContain("Hẹn phỏng vấn 9h thứ Hai.");
    expect(out).toContain("Em xin được trao đổi.");
    expect(out).toContain('href="/api/ung-tuyen/cmapp0000000000000000001/pdf?xem=1"');
    expect(out).toContain("Xem CV đã gửi");
    expect(out).toContain('href="/viec-lam/ke-toan-abc12345"');
  });

  it("ứng viên thấy doanh nghiệp đã mở xem lúc nào và đã tải mấy lần; có link báo cáo ghi chú", async () => {
    mocks.listOwnApplications.mockResolvedValue([
      application({
        status: "INTERVIEW",
        statusNote: "Hẹn phỏng vấn 9h thứ Hai.",
        viewedAt: new Date("2026-12-11T03:00:00Z"),
        downloads: 2,
      }),
    ]);
    const out = await html(MyApplicationsPage());
    expect(out).toContain("Nhà tuyển dụng đã mở xem CV của bạn lúc 10:00 · 11/12/2026");
    expect(out).toContain("đã bấm tải CV 2 lần");
    expect(out).toContain("mailto:hotro@sharejob.example?subject=");
    expect(out).toContain("Báo cáo ghi chú này");
  });

  it("chưa ai mở CV: không có dòng về lượt xem; hồ sơ đã rút cũng không có", async () => {
    mocks.listOwnApplications.mockResolvedValue([
      application(),
      application({
        id: "cmapp0000000000000000002",
        status: "WITHDRAWN",
        hasFile: false,
        viewedAt: new Date(),
        downloads: 3,
      }),
    ]);
    const out = await html(MyApplicationsPage());
    expect(out).not.toContain("đã mở xem CV của bạn");
  });

  it("ghi chú cuối trang nói đúng thời hạn lưu từ cài đặt và việc rút hồ sơ không thu hồi được bản đã tải về", async () => {
    mocks.listOwnApplications.mockResolvedValue([application()]);
    const out = await html(MyApplicationsPage());
    expect(out).toContain("tối đa 180 ngày sau khi tin đóng, bị từ chối hoặc hết hạn, rồi xoá");
    expect(out).toContain(APPLICATION_WITHDRAW_NOTE);
  });

  it('hồ sơ đã rút có tên CV rỗng: không in dòng CV "" trống', async () => {
    mocks.listOwnApplications.mockResolvedValue([
      application({ status: "WITHDRAWN", hasFile: false, message: null, cvTitle: "" }),
    ]);
    const out = await html(MyApplicationsPage());
    expect(out).toContain("Đã rút");
    expect(out).not.toContain("CV &quot;&quot;");
    expect(out).not.toMatch(/CV &quot;/);
  });

  it("hồ sơ đã rút: không còn link xem CV, không hiện ghi chú cũ, có nút nộp lại khi tin còn nhận hồ sơ", async () => {
    mocks.listOwnApplications.mockResolvedValue([
      application({ status: "WITHDRAWN", hasFile: false, message: null, statusNote: "Ghi chú cũ" }),
    ]);
    const out = await html(MyApplicationsPage());
    expect(out).toContain("Đã rút");
    expect(out).not.toContain("Xem CV đã gửi");
    expect(out).not.toContain("Ghi chú cũ");
    expect(out).toContain('href="/app/ung-tuyen/ke-toan-abc12345"');
    expect(out).toContain("Nộp lại");
  });
});

describe("trang nộp hồ sơ", () => {
  const render = (slug = "ke-toan-abc12345", cv?: string) =>
    html(ApplyPage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({ cv }) }));

  it("slug sai dạng hoặc tin không tồn tại: 404", async () => {
    await expect(render("../admin")).rejects.toThrow("NOT_FOUND");
    mocks.getApplyTarget.mockResolvedValue(null);
    await expect(render()).rejects.toThrow("NOT_FOUND");
  });

  it("hiện form khi đủ điều kiện, đã đồng ý chưa tích, thời hạn lưu lấy từ cài đặt", async () => {
    const out = await render();
    expect(out).toContain("Ứng tuyển: Kế toán tổng hợp");
    expect(out).toContain("Công ty Ví Dụ");
    expect(out).toContain("Thông tin bạn sẽ chia sẻ");
    expect(out).toContain("tối đa 180 ngày");
    expect(out).toMatch(/role="checkbox"[^>]*aria-checked="false"/);
    expect(out).not.toContain("Người giới thiệu");
  });

  it("mở qua link giới thiệu: hỏi riêng, không tích sẵn", async () => {
    mocks.resolveReferrer.mockResolvedValue({ collaboratorId: "ctv1", linkId: "l1", name: "Lan Giới Thiệu" });
    const out = await render();
    expect(out).toContain("Người giới thiệu (không bắt buộc)");
    expect(out).toContain("Lan Giới Thiệu");
    expect(out).not.toContain('aria-checked="true"');
  });

  it.each([
    [
      "tin chưa nhận hồ sơ qua sharejob.vn (tin cũ)",
      target({ acceptApplications: false }),
      "chưa nhận hồ sơ trên sharejob.vn",
    ],
    ["tin của chính mình", target({ ownerId: "u1" }), "do chính bạn đăng"],
    ["tin hết hạn", target({ deadline: new Date(Date.now() - 1000) }), "hết hạn nộp hồ sơ"],
  ])("%s: báo lý do, không hiện form", async (_name, t, message) => {
    mocks.getApplyTarget.mockResolvedValue(t);
    const out = await render();
    expect(out).toContain("Chưa nộp hồ sơ được");
    expect(out).toContain(message);
    expect(out).not.toContain("Thông tin bạn sẽ chia sẻ");
  });

  it("tin chưa hiển thị: không lộ tên tin hay công ty", async () => {
    mocks.getApplyTarget.mockResolvedValue(
      target({ status: "PENDING", title: "Tin bí mật", companyName: "Công ty kín" }),
    );
    const out = await render();
    expect(out).toContain("không còn hiển thị");
    expect(out).not.toContain("Tin bí mật");
    expect(out).not.toContain("Công ty kín");
  });

  it("Điều khoản hoặc Chính sách bảo mật đã công bố chưa đủ mới: báo, không hiện form", async () => {
    mocks.loadApplicationDocs.mockResolvedValue({ ok: false });
    const out = await render();
    expect(out).toContain("Chưa nộp hồ sơ được");
    expect(out).toContain(APPLICATION_DOCS_OUTDATED_MESSAGE);
    expect(out).not.toContain("Thông tin bạn sẽ chia sẻ");
  });

  it("đã nộp rồi: hiện trạng thái thay cho form", async () => {
    mocks.getOwnApplicationFor.mockResolvedValue({
      id: "a1",
      status: "VIEWED",
      cvTitle: "CV Kế toán",
      createdAt: new Date("2026-12-10T03:00:00Z"),
      statusAt: new Date("2026-12-11T03:00:00Z"),
    });
    const out = await render();
    expect(out).toContain("Bạn đã nộp hồ sơ cho tin này");
    expect(out).toContain("Nhà tuyển dụng đã xem");
    expect(out).not.toContain("Thông tin bạn sẽ chia sẻ");
  });

  it("chưa có CV nào sẵn sàng: dẫn tới tạo CV theo việc này", async () => {
    mocks.listReadyCvs.mockResolvedValue([]);
    const out = await render();
    expect(out).toContain("Bạn chưa có CV nào sẵn sàng");
    expect(out).toContain('href="/app/tao-cv?viec=ke-toan-abc12345"');
    expect(out).not.toContain("Thông tin bạn sẽ chia sẻ");
  });

  it("đã rút trước đó thì cho nộp lại và ghi chú", async () => {
    mocks.getOwnApplicationFor.mockResolvedValue({
      id: "a1",
      status: "WITHDRAWN",
      cvTitle: "CV Kế toán",
      createdAt: new Date("2026-12-10T03:00:00Z"),
      statusAt: new Date("2026-12-11T03:00:00Z"),
    });
    const out = await render();
    expect(out).toContain("Bạn đã rút hồ sơ cho tin này trước đó");
    expect(out).toContain("Thông tin bạn sẽ chia sẻ");
  });
});
