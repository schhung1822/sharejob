import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  assertAdmin: vi.fn(),
  audit: vi.fn(),
  notify: vi.fn(),
  revalidatePath: vi.fn(),
  findUnique: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/db", () => ({
  db: { employer: { findUnique: mocks.findUnique, updateMany: mocks.updateMany } },
}));
vi.mock("@/server/auth/session", () => ({ assertAdmin: mocks.assertAdmin }));
vi.mock("@/server/audit", () => ({ audit: mocks.audit }));
vi.mock("@/server/employer/notify", () => ({ notifyEmployerOwner: mocks.notify }));

import { reviewEmployerAction } from "@/server/employer/admin";

const UPDATED = new Date("2026-12-15T03:00:00.000Z");
const VERSION = UPDATED.toISOString();
const MST = "0312345678";
const LEGAL = "CÔNG TY TNHH VÍ DỤ";

function row(patch: Record<string, unknown> = {}) {
  return {
    taxCode: MST,
    legalName: LEGAL,
    verifyStatus: "PENDING",
    updatedAt: UPDATED,
    owner: { status: "ACTIVE" },
    ...patch,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertAdmin.mockResolvedValue({ id: "admin1" });
  mocks.findUnique.mockResolvedValue(row());
  mocks.updateMany.mockResolvedValue({ count: 1 });
});

describe("reviewEmployerAction - xác minh", () => {
  const verify = (patch: Record<string, unknown> = {}) =>
    reviewEmployerAction({
      employerId: "emp1",
      version: VERSION,
      decision: "verify",
      method: "EMAIL_DOMAIN",
      ...patch,
    } as never);

  it("cần quyền jobs.moderate; đặt VERIFIED, thời điểm, người xác minh, cách xác minh; chỉ áp dụng nếu hồ sơ chưa đổi", async () => {
    const r = await verify();
    expect(r).toMatchObject({ ok: true });
    expect(mocks.assertAdmin).toHaveBeenCalledWith("jobs.moderate");
    const arg = mocks.updateMany.mock.calls[0]![0];
    expect(arg.where).toEqual({ id: "emp1", updatedAt: UPDATED });
    expect(arg.data).toMatchObject({
      verifyStatus: "VERIFIED",
      verifiedAt: expect.any(Date),
      verifiedById: "admin1",
      verifyMethod: "EMAIL_DOMAIN",
      verifyNote: null,
    });
    expect(mocks.notify).toHaveBeenCalledWith("emp1", { kind: "verified" });
  });

  it("nhật ký chỉ có cách xác minh: không MST, không tên pháp lý, cũng không mã băm của chúng", async () => {
    await verify();
    const call = mocks.audit.mock.calls[0]![0];
    expect(call).toMatchObject({
      actorId: "admin1",
      action: "employer.verify",
      targetType: "employer",
      targetId: "emp1",
    });
    expect(call.meta).toEqual({ method: "EMAIL_DOMAIN" });
    const logged = JSON.stringify(mocks.audit.mock.calls);
    expect(logged).not.toContain(MST);
    expect(logged).not.toContain("VÍ DỤ");
    expect(logged).not.toMatch(/[a-f0-9]{64}/);
  });

  it("tài khoản người đăng đã yêu cầu xoá: không xử lý, không báo", async () => {
    mocks.findUnique.mockResolvedValue(row({ owner: { status: "DELETED" } }));
    const r = await verify();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("yêu cầu xoá") });
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("giấy giới thiệu (LETTER) không còn là cách xác minh hợp lệ", async () => {
    const r = await verify({ method: "LETTER" });
    expect(r).toMatchObject({ ok: false });
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("thiếu cách xác minh: từ chối", async () => {
    const r = await verify({ method: undefined });
    expect(r.ok).toBe(false);
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("cách xác minh lạ: từ chối", async () => {
    const r = await verify({ method: "UPLOAD" });
    expect(r.ok).toBe(false);
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    ["thiếu mã số thuế", { taxCode: null }],
    ["thiếu tên pháp lý", { legalName: null }],
  ])("%s: chưa xác minh được", async (_name, patch) => {
    mocks.findUnique.mockResolvedValue(row(patch));
    const r = await verify();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("mã số thuế") });
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("hồ sơ vừa được người đăng sửa (phiên bản cũ): báo tải lại, không ghi, không gửi email", async () => {
    mocks.findUnique.mockResolvedValue(row({ updatedAt: new Date("2026-12-15T04:00:00.000Z") }));
    const r = await verify();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("tải lại") });
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("sửa chen vào giữa lúc đọc và lúc ghi (không dòng nào khớp): báo tải lại, không ghi nhật ký", async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });
    const r = await verify();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("tải lại") });
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("đã xác minh rồi: không xác minh lại", async () => {
    mocks.findUnique.mockResolvedValue(row({ verifyStatus: "VERIFIED" }));
    const r = await verify();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("đã được xác minh") });
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("chưa gửi hồ sơ (bản nháp): không xử lý", async () => {
    mocks.findUnique.mockResolvedValue(row({ verifyStatus: "DRAFT" }));
    const r = await verify();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("chưa gửi") });
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("không có hồ sơ: báo tải lại", async () => {
    mocks.findUnique.mockResolvedValue(null);
    expect((await verify()).ok).toBe(false);
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("không đủ quyền: không đọc, không ghi", async () => {
    mocks.assertAdmin.mockRejectedValue(new Error("forbidden"));
    const r = await verify();
    expect(r.ok).toBe(false);
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});

describe("reviewEmployerAction - yêu cầu bổ sung và từ chối", () => {
  const NOTE = "Email công việc chưa cùng tên miền với website, bạn bổ sung website chính thức.";
  const act = (decision: "needs_info" | "reject", patch: Record<string, unknown> = {}) =>
    reviewEmployerAction({ employerId: "emp1", version: VERSION, decision, note: NOTE, ...patch } as never);

  it.each([
    ["needs_info", "NEEDS_INFO"],
    ["reject", "REJECTED"],
  ] as const)("%s: đặt %s kèm lời nhắn, thu hồi xác minh, báo người đăng", async (decision, status) => {
    const r = await act(decision);
    expect(r).toMatchObject({ ok: true });
    const arg = mocks.updateMany.mock.calls[0]![0];
    expect(arg.data).toMatchObject({
      verifyStatus: status,
      verifiedAt: null,
      verifiedById: null,
      verifyMethod: null,
      verifyNote: NOTE,
    });
    expect(mocks.notify).toHaveBeenCalledWith("emp1", {
      kind: decision === "needs_info" ? "needs_info" : "rejected",
      note: NOTE,
    });
  });

  it("nhật ký chỉ ghi trạng thái từ → đến, không có lời nhắn, MST hay tên", async () => {
    await act("reject");
    expect(mocks.audit).toHaveBeenCalledWith({
      actorId: "admin1",
      action: "employer.reject",
      targetType: "employer",
      targetId: "emp1",
      meta: { from: "PENDING", to: "REJECTED" },
    });
    const logged = JSON.stringify(mocks.audit.mock.calls);
    expect(logged).not.toContain("tên miền");
    expect(logged).not.toContain(MST);
  });

  it("doanh nghiệp đang được xác minh: yêu cầu bổ sung là thu hồi (thay cho nút huỷ xác minh cũ)", async () => {
    mocks.findUnique.mockResolvedValue(row({ verifyStatus: "VERIFIED" }));
    expect(await act("needs_info")).toMatchObject({ ok: true });
    expect(mocks.audit.mock.calls[0]![0].meta).toEqual({ from: "VERIFIED", to: "NEEDS_INFO" });
  });

  it.each([
    ["thiếu lời nhắn", { note: "" }],
    ["lời nhắn quá ngắn", { note: "ngắn" }],
    ["lời nhắn quá dài", { note: "x".repeat(301) }],
    ["lời nhắn chứa số giấy tờ", { note: "CCCD 012345678901 của chủ doanh nghiệp không khớp." }],
  ])("%s: từ chối, không ghi gì", async (_name, patch) => {
    const r = await act("needs_info", patch);
    expect(r.ok).toBe(false);
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("phiên bản cũ: không ghi, không gửi email", async () => {
    const r = await act("reject", { version: "2026-12-14T00:00:00.000Z" });
    expect(r.ok).toBe(false);
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("bản nháp chưa gửi: không xử lý", async () => {
    mocks.findUnique.mockResolvedValue(row({ verifyStatus: "DRAFT" }));
    expect((await act("reject")).ok).toBe(false);
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });
});
