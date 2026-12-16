import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { decrypt, hmac } from "@/lib/crypto";
import { collaboratorIdConsentText } from "@/lib/identity-id";

/**
 * Danh tính cộng tác viên (họ tên + số CCCD), đợt 5: chỉ chính chủ nhập / xoá; lưu mã hoá; đồng ý riêng có mã băm câu đồng ý;
 * chủ sở hữu xem phải qua 2FA và có nhật ký; mặc định đóng.
 */

const mocks = vi.hoisted(() => ({
  assertUser: vi.fn(),
  assertAdmin: vi.fn(),
  assertReauth: vi.fn(),
  audit: vi.fn(),
  loadIdentityGate: vi.fn(),
  publishedPrivacyVersion: vi.fn(),
  recordConsent: vi.fn(),
  revealIdNumber: vi.fn(),
  upsert: vi.fn(),
  deleteMany: vi.fn(),
  updateMany: vi.fn(),
  findUnique: vi.fn(),
  txConsentCreate: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => {
  const collaboratorIdentity = {
    upsert: mocks.upsert,
    deleteMany: mocks.deleteMany,
    updateMany: mocks.updateMany,
    findUnique: mocks.findUnique,
  };
  const consentRecord = { create: mocks.txConsentCreate };
  const db = {
    collaboratorIdentity,
    consentRecord,
    $transaction: async (fn: (tx: unknown) => unknown) => fn({ collaboratorIdentity, consentRecord }),
  };
  return { db };
});
vi.mock("@/server/auth/session", () => ({
  assertUser: mocks.assertUser,
  assertAdmin: mocks.assertAdmin,
  assertReauth: mocks.assertReauth,
}));
vi.mock("@/server/audit", () => ({ audit: mocks.audit }));
vi.mock("@/server/identity/gate", () => ({
  loadIdentityGate: mocks.loadIdentityGate,
  publishedPrivacyVersion: mocks.publishedPrivacyVersion,
}));
vi.mock("@/server/identity/reveal", () => ({ revealIdNumber: mocks.revealIdNumber }));
vi.mock("@/server/legal", () => ({
  hashContent: (c: string) => createHash("sha256").update(c).digest("hex"),
  recordConsent: mocks.recordConsent,
}));

import {
  deleteCollaboratorIdentityByAdminAction,
  markCollaboratorIdentityCheckedAction,
  revealCollaboratorIdAction,
} from "@/server/identity/collaborator-admin";
import {
  deleteCollaboratorIdentityAction,
  saveCollaboratorIdentityAction,
} from "@/server/identity/collaborator-actions";

const COMPANY = "Công ty Thử Nghiệm";
const HASH = createHash("sha256").update(collaboratorIdConsentText(COMPANY, 12)).digest("hex");
const ID = "012345678901";
const INPUT = { fullName: "Nguyễn Văn An", idNumber: ID, consent: true, consentHash: HASH };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertUser.mockResolvedValue({ id: "u1", roles: ["COLLABORATOR"] });
  mocks.loadIdentityGate.mockResolvedValue({ open: true, company: COMPANY, maxDays: 30, maxMonths: 12 });
  mocks.publishedPrivacyVersion.mockResolvedValue("1.6.0");
  mocks.upsert.mockResolvedValue({});
  mocks.deleteMany.mockResolvedValue({ count: 1 });
});

describe("saveCollaboratorIdentityAction", () => {
  it("lưu mã hoá họ tên và số, kèm mã băm có khoá; trạng thái chờ đối chiếu; ghi đồng ý riêng trong cùng giao dịch", async () => {
    const r = await saveCollaboratorIdentityAction(INPUT);
    expect(r.ok).toBe(true);
    const arg = mocks.upsert.mock.calls[0]![0];
    expect(arg.where).toEqual({ userId: "u1" });
    const data = arg.create as Record<string, unknown>;
    expect(decrypt(data.fullNameEnc as string)).toBe("Nguyễn Văn An");
    expect(decrypt(data.idNumberEnc as string)).toBe(ID);
    expect(JSON.stringify(data)).not.toContain(ID);
    expect(JSON.stringify(data)).not.toContain("Nguyễn Văn An");
    expect(data.idHash).toBe(hmac(`cccd:${ID}`));
    expect(data).toMatchObject({ status: "SUBMITTED", checkedAt: null, checkedById: null });
    // cập nhật cũng đưa trạng thái về chờ đối chiếu (đổi số thì phải đối chiếu lại)
    expect(arg.update).toMatchObject({ status: "SUBMITTED", checkedAt: null });
    const [userId, type, granted, doc, tx, refId] = mocks.recordConsent.mock.calls[0]!;
    expect([userId, type, granted, refId]).toEqual(["u1", "COLLABORATOR_ID", true, "collaborator"]);
    expect(doc).toEqual({ version: "1.6.0", contentHash: HASH });
    expect(tx).toBeTruthy();
  });

  it("chỉ người có vai trò Cộng tác viên: ứng viên, doanh nghiệp, quản trị viên không vai trò đều bị từ chối", async () => {
    for (const roles of [["CANDIDATE"], ["EMPLOYER"], []]) {
      mocks.assertUser.mockResolvedValue({ id: "u1", roles });
      expect(await saveCollaboratorIdentityAction(INPUT)).toMatchObject({
        ok: false,
        error: expect.stringContaining("vai trò Cộng tác viên"),
      });
    }
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("bước đóng (mặc định): từ chối, không lưu, không ghi đồng ý", async () => {
    for (const reason of ["disabled", "docs", "company"] as const) {
      mocks.loadIdentityGate.mockResolvedValue({ open: false, reason });
      expect(await saveCollaboratorIdentityAction(INPUT)).toMatchObject({ ok: false });
    }
    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("chưa tích đồng ý, hoặc mã băm câu đồng ý khác bản hiện hành: từ chối", async () => {
    expect(await saveCollaboratorIdentityAction({ ...INPUT, consent: false })).toMatchObject({ ok: false });
    expect(await saveCollaboratorIdentityAction({ ...INPUT, consentHash: "0".repeat(64) })).toMatchObject({
      ok: false,
      error: expect.stringContaining("đồng ý vừa được cập nhật"),
    });
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("số CCCD sai định dạng hoặc để trống: từ chối ở ô số", async () => {
    for (const idNumber of ["123456789", "abc", ""]) {
      const r = await saveCollaboratorIdentityAction({ ...INPUT, idNumber });
      expect(r).toMatchObject({ ok: false, fieldErrors: { idNumber: expect.any(String) } });
    }
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("họ tên có chữ số hoặc dãy số giấy tờ (nhập số vào ô tên): từ chối", async () => {
    for (const fullName of ["Nguyễn Văn An 012345678901", "An2", "A"]) {
      const r = await saveCollaboratorIdentityAction({ ...INPUT, fullName });
      expect(r).toMatchObject({ ok: false, fieldErrors: { fullName: expect.any(String) } });
    }
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("chưa công bố Chính sách bảo mật: không có phiên bản để ghi, không lưu", async () => {
    mocks.publishedPrivacyVersion.mockResolvedValue(null);
    expect(await saveCollaboratorIdentityAction(INPUT)).toMatchObject({ ok: false });
    expect(mocks.upsert).not.toHaveBeenCalled();
  });
});

describe("deleteCollaboratorIdentityAction", () => {
  it("xoá của chính mình và ghi bản rút đồng ý; làm được kể cả khi bước nhập đã đóng", async () => {
    mocks.loadIdentityGate.mockResolvedValue({ open: false, reason: "disabled" });
    expect(await deleteCollaboratorIdentityAction()).toMatchObject({ ok: true });
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
    const [userId, type, granted, doc, , refId] = mocks.recordConsent.mock.calls[0]!;
    expect([userId, type, granted, doc, refId]).toEqual(["u1", "COLLABORATOR_ID", false, null, "collaborator"]);
    expect(mocks.loadIdentityGate).not.toHaveBeenCalled();
  });

  it("chưa có gì để xoá: không ghi bản rút thừa", async () => {
    mocks.deleteMany.mockResolvedValue({ count: 0 });
    await deleteCollaboratorIdentityAction();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("người không phải cộng tác viên không xoá được", async () => {
    mocks.assertUser.mockResolvedValue({ id: "u1", roles: ["CANDIDATE"] });
    expect((await deleteCollaboratorIdentityAction()).ok).toBe(false);
    expect(mocks.deleteMany).not.toHaveBeenCalled();
  });
});

describe("quản trị danh tính cộng tác viên (chỉ Chủ sở hữu)", () => {
  const owner = { id: "owner-admin", admin: { role: "OWNER" } };
  beforeEach(() => {
    mocks.assertAdmin.mockResolvedValue(owner);
    mocks.assertReauth.mockResolvedValue(undefined);
  });

  it("xem số: cần identity.view và mã 2FA; nhật ký qua revealIdNumber; trả họ tên và số", async () => {
    mocks.findUnique.mockResolvedValue({
      fullNameEnc: (await import("@/lib/crypto")).encrypt("Nguyễn Văn An"),
      idNumberEnc: "v1:enc",
      user: { status: "ACTIVE" },
    });
    mocks.revealIdNumber.mockResolvedValue(ID);
    const r = await revealCollaboratorIdAction({ userId: "u2", code: "123456" });
    expect(r).toMatchObject({ ok: true, data: { number: ID, fullName: "Nguyễn Văn An" } });
    expect(mocks.assertAdmin).toHaveBeenCalledWith("identity.view");
    expect(mocks.assertReauth).toHaveBeenCalledWith("owner-admin", "123456");
    expect(mocks.revealIdNumber).toHaveBeenCalledWith({
      actorId: "owner-admin",
      action: "collaborator.id.view",
      targetType: "user",
      targetId: "u2",
      enc: "v1:enc",
    });
  });

  it("không có quyền / sai mã 2FA / mã không đủ 6 số / tài khoản không còn hoạt động: không trả số", async () => {
    mocks.assertAdmin.mockRejectedValueOnce(new Error("Bạn không có quyền thực hiện thao tác này."));
    expect((await revealCollaboratorIdAction({ userId: "u2", code: "123456" })).ok).toBe(false);
    expect((await revealCollaboratorIdAction({ userId: "u2", code: "12" })).ok).toBe(false);
    mocks.assertReauth.mockRejectedValueOnce(new Error("Mã sai"));
    expect((await revealCollaboratorIdAction({ userId: "u2", code: "123456" })).ok).toBe(false);
    mocks.findUnique.mockResolvedValue({ fullNameEnc: "x", idNumberEnc: "y", user: { status: "DELETED" } });
    expect((await revealCollaboratorIdAction({ userId: "u2", code: "123456" })).ok).toBe(false);
    expect(mocks.revealIdNumber).not.toHaveBeenCalled();
  });

  it("đánh dấu đã đối chiếu: chỉ bản ghi chờ đối chiếu của tài khoản còn hoạt động; nhật ký không có họ tên hay số", async () => {
    mocks.updateMany.mockResolvedValue({ count: 1 });
    expect(await markCollaboratorIdentityCheckedAction({ userId: "u2" })).toMatchObject({ ok: true });
    expect(mocks.updateMany.mock.calls[0]![0]).toMatchObject({
      where: { userId: "u2", status: "SUBMITTED", user: { status: "ACTIVE" } },
      data: { status: "VERIFIED", checkedAt: expect.any(Date), checkedById: "owner-admin" },
    });
    expect(mocks.audit).toHaveBeenCalledWith({
      actorId: "owner-admin",
      action: "collaborator.id.check",
      targetType: "user",
      targetId: "u2",
    });
  });

  it("đánh dấu khi không có gì chờ đối chiếu: báo lỗi, không ghi nhật ký", async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });
    expect((await markCollaboratorIdentityCheckedAction({ userId: "u2" })).ok).toBe(false);
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("xoá bởi Chủ sở hữu: cần 2FA, ghi bản rút đồng ý kênh admin (không mượn IP / trình duyệt của quản trị viên) và nhật ký", async () => {
    expect(await deleteCollaboratorIdentityByAdminAction({ userId: "u2", code: "123456" })).toMatchObject({ ok: true });
    expect(mocks.assertReauth).toHaveBeenCalledWith("owner-admin", "123456");
    const data = mocks.txConsentCreate.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      userId: "u2",
      type: "COLLABORATOR_ID",
      granted: false,
      refId: "collaborator",
      channel: "admin",
    });
    expect(JSON.stringify(data)).not.toMatch(/"ip"|userAgent/);
    expect(mocks.audit).toHaveBeenCalledWith({
      actorId: "owner-admin",
      action: "collaborator.id.delete",
      targetType: "user",
      targetId: "u2",
    });
  });

  it("xoá khi chưa có gì: báo lỗi, không ghi bản rút hay nhật ký", async () => {
    mocks.deleteMany.mockResolvedValue({ count: 0 });
    expect((await deleteCollaboratorIdentityByAdminAction({ userId: "u2", code: "123456" })).ok).toBe(false);
    expect(mocks.txConsentCreate).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});
