import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  assertAdmin: vi.fn(),
  assertReauth: vi.fn(),
  revealIdNumber: vi.fn(),
  count: vi.fn(),
  audit: vi.fn(),
  notify: vi.fn(),
  revalidatePath: vi.fn(),
  findUnique: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/db", () => ({
  db: { employer: { findUnique: mocks.findUnique, updateMany: mocks.updateMany, count: mocks.count } },
}));
vi.mock("@/server/auth/session", () => ({ assertAdmin: mocks.assertAdmin, assertReauth: mocks.assertReauth }));
vi.mock("@/server/identity/reveal", () => ({ revealIdNumber: mocks.revealIdNumber }));
vi.mock("@/server/audit", () => ({ audit: mocks.audit }));
vi.mock("@/server/employer/notify", () => ({ notifyEmployerOwner: mocks.notify }));

import { reviewEmployerAction, revealEmployerIdAction } from "@/server/employer/admin";

const UPDATED = new Date("2026-12-15T03:00:00.000Z");
const VERSION = UPDATED.toISOString();
const MST = "0312345678";
const LEGAL = "CÔNG TY TNHH VÍ DỤ";

function row(patch: Record<string, unknown> = {}) {
  return {
    ownerId: "owner1",
    businessType: "COMPANY",
    idHash: null,
    idNumberEnc: null,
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

describe("reviewEmployerAction - hộ kinh doanh (số CCCD của chủ hộ)", () => {
  const owner = { id: "owner-admin", admin: { role: "OWNER" } };
  const admin = { id: "admin1", admin: { role: "ADMIN" } };
  const household = (patch: Record<string, unknown> = {}) =>
    row({
      businessType: "HOUSEHOLD",
      taxCode: null,
      legalName: "HỘ KINH DOANH NGUYỄN VĂN AN",
      idHash: "h".repeat(64),
      idNumberEnc: "v1:enc",
      ...patch,
    });
  const verifyH = (patch: Record<string, unknown> = {}) =>
    reviewEmployerAction({
      employerId: "emp1",
      version: VERSION,
      decision: "verify",
      method: "ID_LOOKUP",
      ...patch,
    } as never);

  beforeEach(() => {
    mocks.assertAdmin.mockResolvedValue(owner);
    mocks.findUnique.mockResolvedValue(household());
    mocks.count.mockResolvedValue(0);
  });

  it("chỉ Chủ sở hữu (quyền identity.view) xử lý được: admin thường bị từ chối, không ghi gì", async () => {
    mocks.assertAdmin.mockResolvedValue(admin);
    const r = await verifyH();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Chủ sở hữu") });
    expect(mocks.updateMany).not.toHaveBeenCalled();
    for (const decision of ["needs_info", "reject"] as const) {
      const n = await reviewEmployerAction({
        employerId: "emp1",
        version: VERSION,
        decision,
        note: "Bạn bổ sung giúp mình nhé.",
      });
      expect(n.ok).toBe(false);
    }
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("xác minh: cách xác nhận là ID_LOOKUP, xoá số CCCD đang lưu và ghi dấu vết đã đối chiếu trong cùng lần cập nhật", async () => {
    expect(await verifyH()).toMatchObject({ ok: true });
    const arg = mocks.updateMany.mock.calls[0]![0];
    expect(arg.data).toMatchObject({
      verifyStatus: "VERIFIED",
      verifyMethod: "ID_LOOKUP",
      idNumberEnc: null,
      idCheckedAt: expect.any(Date),
    });
    // nhật ký chỉ có cách xác nhận: không số, không mã băm
    expect(mocks.audit.mock.calls[0]![0].meta).toEqual({ method: "ID_LOOKUP" });
    expect(JSON.stringify(mocks.audit.mock.calls)).not.toMatch(/[a-f0-9]{64}|CCCD/);
  });

  it("xác minh giữ mã băm (phát hiện trùng) và dấu vết đối chiếu, xoá hạn xoá số", async () => {
    await verifyH();
    const { data } = mocks.updateMany.mock.calls[0]![0];
    expect(data).not.toHaveProperty("idHash");
    expect(data).not.toHaveProperty("idSubmittedAt");
    expect(data).toMatchObject({ idExpiresAt: null });
  });

  it("yêu cầu bổ sung và từ chối xoá sạch: số, mã băm, mốc gửi, hạn xoá và cả dấu vết đã đối chiếu (chưa đối chiếu xong)", async () => {
    for (const decision of ["needs_info", "reject"] as const) {
      mocks.updateMany.mockClear();
      const r = await reviewEmployerAction({
        employerId: "emp1",
        version: VERSION,
        decision,
        note: "Tên hộ chưa khớp với đăng ký.",
      });
      expect(r.ok).toBe(true);
      expect(mocks.updateMany.mock.calls[0]![0].data).toMatchObject({
        idNumberEnc: null,
        idHash: null,
        idSubmittedAt: null,
        idExpiresAt: null,
        idCheckedAt: null,
      });
    }
  });

  it("hộ kinh doanh không dùng cách xác nhận của doanh nghiệp, và doanh nghiệp không dùng ID_LOOKUP", async () => {
    expect(await verifyH({ method: "EMAIL_DOMAIN" })).toMatchObject({ ok: false });
    mocks.findUnique.mockResolvedValue(row());
    expect(await verifyH()).toMatchObject({ ok: false, error: expect.stringContaining("chỉ dùng cho hộ kinh doanh") });
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("số CCCD đã hết hạn lưu / chưa nhập: không xác minh được, hướng người duyệt tới Yêu cầu bổ sung", async () => {
    mocks.findUnique.mockResolvedValue(household({ idNumberEnc: null }));
    const r = await verifyH();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Yêu cầu bổ sung") });
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("số CCCD đã gắn với hộ kinh doanh khác đã xác minh ở tài khoản khác: chặn", async () => {
    mocks.count.mockResolvedValue(1);
    const r = await verifyH();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("hộ kinh doanh khác") });
    expect(mocks.count).toHaveBeenCalledWith({
      where: {
        idHash: "h".repeat(64),
        id: { not: "emp1" },
        ownerId: { not: "owner1" },
        verifyStatus: "VERIFIED",
      },
    });
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("doanh nghiệp thường (có mã số thuế) không bị đụng tới: không xoá số, không cần Chủ sở hữu", async () => {
    mocks.assertAdmin.mockResolvedValue(admin);
    mocks.findUnique.mockResolvedValue(row());
    expect(await verifyH({ method: "EMAIL_DOMAIN" })).toMatchObject({ ok: true });
    const data = mocks.updateMany.mock.calls[0]![0].data;
    expect(data).not.toHaveProperty("idNumberEnc");
    expect(data).not.toHaveProperty("idCheckedAt");
  });
});

describe("revealEmployerIdAction - xem số CCCD của chủ hộ", () => {
  const owner = { id: "owner-admin", admin: { role: "OWNER" } };
  const target = { businessType: "HOUSEHOLD", idNumberEnc: "v1:enc", owner: { status: "ACTIVE" } };

  beforeEach(() => {
    mocks.assertAdmin.mockResolvedValue(owner);
    mocks.assertReauth.mockResolvedValue(undefined);
    mocks.findUnique.mockResolvedValue(target);
    mocks.revealIdNumber.mockResolvedValue("012345678901");
  });

  it("cần quyền identity.view và mã 2FA; ghi nhật ký qua revealIdNumber rồi mới trả số", async () => {
    const r = await revealEmployerIdAction({ employerId: "emp1", code: "123456" });
    expect(r).toMatchObject({ ok: true, data: { number: "012345678901" } });
    expect(mocks.assertAdmin).toHaveBeenCalledWith("identity.view");
    expect(mocks.assertReauth).toHaveBeenCalledWith("owner-admin", "123456");
    expect(mocks.revealIdNumber).toHaveBeenCalledWith({
      actorId: "owner-admin",
      action: "employer.id.view",
      targetType: "employer",
      targetId: "emp1",
      enc: "v1:enc",
    });
  });

  it("không có quyền hoặc mã 2FA sai: không đọc dữ liệu, không trả số", async () => {
    mocks.assertAdmin.mockRejectedValue(new Error("Bạn không có quyền thực hiện thao tác này."));
    expect((await revealEmployerIdAction({ employerId: "emp1", code: "123456" })).ok).toBe(false);
    mocks.assertAdmin.mockResolvedValue(owner);
    mocks.assertReauth.mockRejectedValue(new Error("Mã sai"));
    expect((await revealEmployerIdAction({ employerId: "emp1", code: "123456" })).ok).toBe(false);
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.revealIdNumber).not.toHaveBeenCalled();
  });

  it("mã không phải 6 số: từ chối trước khi kiểm tra 2FA", async () => {
    expect((await revealEmployerIdAction({ employerId: "emp1", code: "12ab" })).ok).toBe(false);
    expect(mocks.assertReauth).not.toHaveBeenCalled();
  });

  it("số đã bị xoá (đã xử lý / hết hạn), không phải hộ kinh doanh, hoặc tài khoản đã xoá: báo không còn số", async () => {
    for (const row of [
      { ...target, idNumberEnc: null },
      { ...target, businessType: "COMPANY" },
      { ...target, owner: { status: "DELETED" } },
      null,
    ]) {
      mocks.findUnique.mockResolvedValue(row);
      const r = await revealEmployerIdAction({ employerId: "emp1", code: "123456" });
      expect(r).toMatchObject({ ok: false, error: expect.stringContaining("không còn số CCCD") });
    }
    expect(mocks.revealIdNumber).not.toHaveBeenCalled();
  });

  it("ghi nhật ký không được thì không có số trong kết quả", async () => {
    mocks.revealIdNumber.mockRejectedValue(new Error("Chưa ghi được nhật ký xem"));
    const r = await revealEmployerIdAction({ employerId: "emp1", code: "123456" });
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain("012345678901");
  });
});
