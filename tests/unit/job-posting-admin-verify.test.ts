import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  assertAdmin: vi.fn(),
  getSetting: vi.fn(),
  setSetting: vi.fn(),
  audit: vi.fn(),
  notifyPoster: vi.fn(),
  revalidatePath: vi.fn(),
  postingFindUnique: vi.fn(),
  postingUpdateMany: vi.fn(),
  employerUpdateMany: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/db", () => ({
  db: {
    jobPosting: { findUnique: mocks.postingFindUnique, updateMany: mocks.postingUpdateMany },
    employer: { updateMany: mocks.employerUpdateMany },
  },
}));
vi.mock("@/server/auth/session", () => ({ assertAdmin: mocks.assertAdmin }));
vi.mock("@/server/audit", () => ({ audit: mocks.audit }));
vi.mock("@/server/settings", () => ({ getSetting: mocks.getSetting, setSetting: mocks.setSetting }));
vi.mock("@/server/jobposting/notify", () => ({ notifyPoster: mocks.notifyPoster }));

import { approveJobPostingAction, unverifyEmployerAction, verifyEmployerAction } from "@/server/jobposting/admin";
import { employerIdentityHash } from "@/server/jobposting/identity";

const VERSION = "2026-12-12T03:00:00.000Z";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertAdmin.mockResolvedValue({ id: "admin1" });
  mocks.getSetting.mockResolvedValue({ postingDays: 30, sampleWhenEmpty: false });
  mocks.postingUpdateMany.mockResolvedValue({ count: 1 });
  mocks.employerUpdateMany.mockResolvedValue({ count: 1 });
});

describe("verifyEmployerAction - xác minh doanh nghiệp", () => {
  const input = { employerId: "emp1", taxCode: "0312345678", legalName: "CÔNG TY TNHH VÍ DỤ" };

  it("cần quyền jobs.moderate; đặt thời điểm và người xác minh, chỉ khi đúng thông tin người duyệt đã đối chiếu", async () => {
    const r = await verifyEmployerAction(input);
    expect(r).toMatchObject({ ok: true });
    expect(mocks.assertAdmin).toHaveBeenCalledWith("jobs.moderate");
    const arg = mocks.employerUpdateMany.mock.calls[0]![0];
    // Điều kiện nằm trong câu cập nhật: người đăng vừa đổi mã số thuế / tên thì không xác minh nhầm
    expect(arg.where).toEqual({ id: "emp1", taxCode: "0312345678", legalName: "CÔNG TY TNHH VÍ DỤ" });
    expect(arg.data).toEqual({ verifiedAt: expect.any(Date), verifiedById: "admin1" });
    expect(mocks.audit).toHaveBeenCalledWith({
      actorId: "admin1",
      action: "employer.verify",
      targetType: "employer",
      targetId: "emp1",
      meta: { identityHash: employerIdentityHash("0312345678", "CÔNG TY TNHH VÍ DỤ") },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/tin-tuyen-dung");
  });

  it("nhật ký ghi ĐÃ XÁC MINH GÌ bằng mã băm, không mang mã số thuế hay tên pháp lý dạng đọc được", async () => {
    await verifyEmployerAction(input);
    const logged = JSON.stringify(mocks.audit.mock.calls);
    expect(logged).not.toContain("0312345678");
    expect(logged).not.toContain("VÍ DỤ");
    const hash = mocks.audit.mock.calls[0]![0].meta.identityHash as string;
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    // Băm lại giá trị đang lưu: khác một chữ là ra mã khác
    expect(employerIdentityHash("0312345678", "CÔNG TY TNHH VÍ DỤ")).toBe(hash);
    expect(employerIdentityHash("0312345679", "CÔNG TY TNHH VÍ DỤ")).not.toBe(hash);
    expect(employerIdentityHash("0312345678", "CÔNG TY TNHH VÍ DỤ 2")).not.toBe(hash);
  });

  it("người đăng vừa đổi thông tin (không dòng nào khớp): báo tải lại, không ghi nhật ký", async () => {
    mocks.employerUpdateMany.mockResolvedValue({ count: 0 });
    const r = await verifyEmployerAction(input);
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("tải lại") });
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("không đủ quyền: không đụng tới dữ liệu", async () => {
    mocks.assertAdmin.mockRejectedValue(new Error("forbidden"));
    const r = await verifyEmployerAction(input);
    expect(r.ok).toBe(false);
    expect(mocks.employerUpdateMany).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it.each([
    ["thiếu mã số thuế", { taxCode: "" }],
    ["thiếu tên pháp lý", { legalName: "" }],
    ["mã doanh nghiệp rỗng", { employerId: "" }],
    ["mã số thuế quá dài", { taxCode: "1".repeat(21) }],
  ])("dữ liệu sai (%s): từ chối", async (_name, patch) => {
    const r = await verifyEmployerAction({ ...input, ...patch });
    expect(r.ok).toBe(false);
    expect(mocks.employerUpdateMany).not.toHaveBeenCalled();
  });
});

describe("unverifyEmployerAction - huỷ xác minh (khoá khẩn cấp theo doanh nghiệp)", () => {
  it("chỉ huỷ doanh nghiệp đang được xác minh; lý do chỉ vào nhật ký kiểm toán", async () => {
    const r = await unverifyEmployerAction({ employerId: "emp1", reason: "Mã số thuế không khớp đăng ký kinh doanh." });
    expect(r).toMatchObject({ ok: true });
    expect(mocks.assertAdmin).toHaveBeenCalledWith("jobs.moderate");
    expect(mocks.employerUpdateMany).toHaveBeenCalledWith({
      where: { id: "emp1", verifiedAt: { not: null } },
      data: { verifiedAt: null, verifiedById: null },
    });
    expect(mocks.audit).toHaveBeenCalledWith({
      actorId: "admin1",
      action: "employer.unverify",
      targetType: "employer",
      targetId: "emp1",
      meta: { reason: "Mã số thuế không khớp đăng ký kinh doanh." },
    });
  });

  it("đã huỷ rồi hoặc chưa từng xác minh: báo tải lại, không ghi nhật ký", async () => {
    mocks.employerUpdateMany.mockResolvedValue({ count: 0 });
    const r = await unverifyEmployerAction({ employerId: "emp1", reason: "Lý do đủ dài." });
    expect(r).toMatchObject({ ok: false });
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it.each([
    ["lý do quá ngắn", "ngắn"],
    ["lý do chứa số giấy tờ", "CCCD 012345678901 của chủ doanh nghiệp"],
    ["lý do quá dài", "x".repeat(301)],
  ])("%s: từ chối", async (_name, reason) => {
    const r = await unverifyEmployerAction({ employerId: "emp1", reason });
    expect(r.ok).toBe(false);
    expect(mocks.employerUpdateMany).not.toHaveBeenCalled();
  });

  it("không đủ quyền: không đụng tới dữ liệu", async () => {
    mocks.assertAdmin.mockRejectedValue(new Error("forbidden"));
    const r = await unverifyEmployerAction({ employerId: "emp1", reason: "Lý do đủ dài." });
    expect(r.ok).toBe(false);
    expect(mocks.employerUpdateMany).not.toHaveBeenCalled();
  });
});

describe("approveJobPostingAction - duyệt tin nhận hồ sơ qua sharejob.vn", () => {
  const approve = () => approveJobPostingAction({ id: "post1", version: VERSION });
  const before = (patch: Record<string, unknown> = {}, verifiedAt: Date | null = null) => ({
    acceptApplications: true,
    applyEmailEnc: null,
    applyUrl: null,
    employer: { verifiedAt },
    ...patch,
  });

  it("tin chỉ nhận hồ sơ qua sharejob.vn mà doanh nghiệp chưa xác minh: không duyệt (không ai nộp được hồ sơ)", async () => {
    mocks.postingFindUnique.mockResolvedValue(before());
    const r = await approve();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("xác minh doanh nghiệp") });
    expect(mocks.postingUpdateMany).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("doanh nghiệp đã xác minh: duyệt bình thường", async () => {
    mocks.postingFindUnique.mockResolvedValue(before({}, new Date()));
    expect(await approve()).toMatchObject({ ok: true });
    expect(mocks.postingUpdateMany).toHaveBeenCalledTimes(1);
  });

  it("tin còn cách nhận hồ sơ khác (email hoặc đường dẫn): duyệt được dù chưa xác minh", async () => {
    mocks.postingFindUnique.mockResolvedValue(before({ applyEmailEnc: "enc" }));
    expect(await approve()).toMatchObject({ ok: true });
    mocks.postingFindUnique.mockResolvedValue(before({ applyUrl: "https://vidu.vn/tuyen-dung" }));
    expect(await approve()).toMatchObject({ ok: true });
  });

  it("tin không nhận hồ sơ qua sharejob.vn: không bị ràng buộc xác minh", async () => {
    mocks.postingFindUnique.mockResolvedValue(before({ acceptApplications: false, applyEmailEnc: "enc" }));
    expect(await approve()).toMatchObject({ ok: true });
  });
});
