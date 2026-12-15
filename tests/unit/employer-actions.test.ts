import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { decryptOptional } from "@/lib/crypto";
import { employerCommitmentText } from "@/lib/employer-verify";

const mocks = vi.hoisted(() => ({
  assertUser: vi.fn(),
  loadEmployerDocs: vi.fn(),
  getJobCatalog: vi.fn(),
  ensureEmployer: vi.fn(),
  recordConsent: vi.fn(),
  revalidatePath: vi.fn(),
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  count: vi.fn(),
  update: vi.fn(),
  deleteMany: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/db", () => {
  const employer = {
    findFirst: mocks.findFirst,
    findUnique: mocks.findUnique,
    count: mocks.count,
    update: mocks.update,
    deleteMany: mocks.deleteMany,
  };
  return { db: { employer, $transaction: async (fn: (tx: unknown) => unknown) => fn({ employer }) } };
});
vi.mock("@/server/auth/session", () => ({ assertUser: mocks.assertUser }));
vi.mock("@/server/employer/docs", () => ({ loadEmployerDocs: mocks.loadEmployerDocs }));
vi.mock("@/server/jobboard", () => ({ getJobCatalog: mocks.getJobCatalog }));
vi.mock("@/server/jobposting/repo", () => ({ ensureEmployer: mocks.ensureEmployer }));
vi.mock("@/server/legal", () => ({
  hashContent: (c: string) => createHash("sha256").update(c).digest("hex"),
  recordConsent: mocks.recordConsent,
}));

import { deleteEmployerAction, saveEmployerAction } from "@/server/employer/actions";

const INPUT = {
  companyName: "Công ty Ví Dụ",
  legalName: "CÔNG TY TNHH VÍ DỤ",
  taxCode: "0312345678",
  hqAddress: "12 Nguyễn Huệ, Quận 1",
  website: "https://vidu.vn",
  fieldSlug: "cong-nghe-thong-tin",
  sizeBand: "10-49",
  provinceSlug: "ho-chi-minh",
  contactName: "Nguyễn Văn An",
  contactTitle: "Trưởng phòng nhân sự",
  contactEmail: "An@ViDu.vn",
  contactPhone: "+84 901 234 567",
};
const COMMIT_HASH = createHash("sha256").update(employerCommitmentText()).digest("hex");
const SUBMIT = {
  ...INPUT,
  commitAuthorized: true,
  commitNoFee: true,
  commitDataProtection: true,
  commitContact: true,
  commitHash: COMMIT_HASH,
  submit: true,
};

const existing = (patch: Record<string, unknown> = {}) => ({
  id: "emp1abcdef12",
  name: INPUT.companyName,
  taxCode: INPUT.taxCode,
  legalName: INPUT.legalName,
  verifyStatus: "DRAFT",
  ...patch,
});

function updated() {
  const call = mocks.update.mock.calls.at(-1)?.[0];
  return call as { where: { id: string }; data: Record<string, unknown> };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertUser.mockResolvedValue({ id: "u1", roles: ["EMPLOYER"] });
  mocks.loadEmployerDocs.mockResolvedValue({ ok: true, privacyVersion: "1.5.0" });
  mocks.getJobCatalog.mockResolvedValue({
    fields: [{ slug: "cong-nghe-thong-tin", name: "CNTT" }],
    provinces: [{ slug: "ho-chi-minh", name: "TP. Hồ Chí Minh", isRemote: false }],
  });
  mocks.findUnique.mockResolvedValue(null);
  mocks.count.mockResolvedValue(0);
  mocks.ensureEmployer.mockResolvedValue(existing());
  mocks.findFirst.mockResolvedValue(existing());
  mocks.update.mockResolvedValue({});
});

describe("saveEmployerAction - điều kiện chung", () => {
  it("người chưa có vai trò Doanh nghiệp: không ghi gì", async () => {
    mocks.assertUser.mockResolvedValue({ id: "u1", roles: ["CANDIDATE"] });
    const r = await saveEmployerAction({ ...INPUT });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("vai trò Doanh nghiệp") });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.ensureEmployer).not.toHaveBeenCalled();
  });

  it("Chính sách bảo mật chưa đủ mới: từ chối cả lưu nháp", async () => {
    mocks.loadEmployerDocs.mockResolvedValue({ ok: false });
    const r = await saveEmployerAction({ ...INPUT });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Chính sách bảo mật") });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("ngành hoặc tỉnh/thành không có trong danh mục: từ chối", async () => {
    const a = await saveEmployerAction({ ...INPUT, fieldSlug: "tu-dat" });
    expect(a).toMatchObject({ ok: false, fieldErrors: { fieldSlug: expect.any(String) } });
    const b = await saveEmployerAction({ ...INPUT, provinceSlug: "tu-dat" });
    expect(b).toMatchObject({ ok: false, fieldErrors: { provinceSlug: expect.any(String) } });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("gửi xác minh thiếu cam kết: từ chối, không ghi", async () => {
    const r = await saveEmployerAction({ ...SUBMIT, commitNoFee: false });
    expect(r).toMatchObject({ ok: false, fieldErrors: { commitments: expect.any(String) } });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });
});

describe("saveEmployerAction - tạo mới", () => {
  it("lưu nháp: ghi hồ sơ mã hoá, giữ trạng thái nháp, không ghi nhận cam kết", async () => {
    const r = await saveEmployerAction({ ...INPUT });
    expect(r).toMatchObject({ ok: true, data: { status: "DRAFT" }, message: "Đã lưu nháp hồ sơ." });
    expect(mocks.ensureEmployer).toHaveBeenCalledWith("u1", INPUT.companyName);
    const { data } = updated();
    expect(data.verifyStatus).toBe("DRAFT");
    expect(data.profileSavedAt).toBeInstanceOf(Date);
    expect(data.taxCode).toBe("0312345678");
    // Địa chỉ trụ sở và người liên hệ chỉ lưu dạng mã hoá; email về chữ thường, số điện thoại về 10 số
    expect(JSON.stringify(data)).not.toContain("Nguyễn Huệ");
    for (const plain of ["Nguyễn Văn An", "an@vidu.vn", "0901234567", "Trưởng phòng"])
      expect(JSON.stringify(data)).not.toContain(plain);
    expect(decryptOptional(data.hqAddressEnc as string)).toBe(INPUT.hqAddress);
    expect(JSON.parse(decryptOptional(data.contactEnc as string)!)).toEqual({
      name: INPUT.contactName,
      title: INPUT.contactTitle,
      email: "an@vidu.vn",
      phone: "0901234567",
    });
    expect(data.submittedAt).toBeUndefined();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("gửi xác minh: Chờ xác minh, ghi nhận cam kết kèm mã băm nội dung, phiên bản và mã doanh nghiệp, trong cùng giao dịch", async () => {
    const r = await saveEmployerAction({ ...SUBMIT });
    expect(r).toMatchObject({ ok: true, data: { status: "PENDING" } });
    expect(updated().data).toMatchObject({ verifyStatus: "PENDING", submittedAt: expect.any(Date), verifyNote: null });
    expect(mocks.recordConsent).toHaveBeenCalledTimes(1);
    const [userId, type, granted, doc, tx, refId] = mocks.recordConsent.mock.calls[0]!;
    expect([userId, type, granted, refId]).toEqual(["u1", "EMPLOYER_COMMITMENT", true, "emp1abcdef12"]);
    expect(doc).toEqual({
      version: "1.5.0",
      contentHash: createHash("sha256").update(employerCommitmentText()).digest("hex"),
    });
    expect(tx).toBeTruthy();
  });

  it("gửi xác minh với trang cũ (mã băm cam kết khác bản hiện hành) hoặc không có mã băm: từ chối, không ghi gì", async () => {
    for (const commitHash of ["0".repeat(64), undefined]) {
      const r = await saveEmployerAction({ ...SUBMIT, commitHash });
      expect(r).toMatchObject({ ok: false, error: expect.stringContaining("cam kết vừa được cập nhật") });
    }
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("lưu nháp không cần mã băm cam kết", async () => {
    expect(await saveEmployerAction({ ...INPUT })).toMatchObject({ ok: true });
  });

  it("trùng tên doanh nghiệp đã có: từ chối", async () => {
    mocks.findUnique.mockResolvedValue({ id: "other" });
    const r = await saveEmployerAction({ ...INPUT });
    expect(r).toMatchObject({ ok: false, fieldErrors: { companyName: expect.any(String) } });
    expect(mocks.ensureEmployer).not.toHaveBeenCalled();
  });

  it("đã đủ số doanh nghiệp tối đa: từ chối", async () => {
    mocks.count.mockResolvedValue(10);
    const r = await saveEmployerAction({ ...INPUT });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("tối đa") });
    expect(mocks.ensureEmployer).not.toHaveBeenCalled();
  });
});

describe("saveEmployerAction - sửa hồ sơ có sẵn", () => {
  const edit = (input: Record<string, unknown>) => saveEmployerAction({ ...input, id: "emp1abcdef12" } as never);

  it("hồ sơ của người khác (không tìm thấy theo chủ sở hữu): từ chối, tìm theo đúng người đăng", async () => {
    mocks.findFirst.mockResolvedValue(null);
    const r = await edit({ ...INPUT });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Không tìm thấy") });
    expect(mocks.findFirst).toHaveBeenCalledWith({ where: { id: "emp1abcdef12", ownerId: "u1" } });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("không đổi được tên công ty sau khi tạo", async () => {
    const r = await edit({ ...INPUT, companyName: "Tên khác" });
    expect(r).toMatchObject({ ok: false, fieldErrors: { companyName: expect.any(String) } });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("đã xác minh, đổi mã số thuế, chỉ lưu nháp: phải gửi xác minh lại, không ghi", async () => {
    mocks.findFirst.mockResolvedValue(existing({ verifyStatus: "VERIFIED" }));
    const r = await edit({ ...INPUT, taxCode: "0312345679" });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("xác minh lại") });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("đã xác minh, đổi tên pháp lý rồi gửi: mất xác minh, về Chờ xác minh", async () => {
    mocks.findFirst.mockResolvedValue(existing({ verifyStatus: "VERIFIED" }));
    const r = await edit({ ...SUBMIT, legalName: "CÔNG TY TNHH KHÁC" });
    expect(r).toMatchObject({ ok: true, data: { status: "PENDING" } });
    expect(updated().data).toMatchObject({
      verifyStatus: "PENDING",
      verifiedAt: null,
      verifiedById: null,
      verifyMethod: null,
      reviewedAt: null,
    });
    expect(mocks.recordConsent).toHaveBeenCalledTimes(1);
  });

  it("đã xác minh, sửa thông tin hiển thị rồi gửi: vẫn đã xác minh, không đụng tới xác minh, vẫn ghi nhận cam kết", async () => {
    mocks.findFirst.mockResolvedValue(existing({ verifyStatus: "VERIFIED" }));
    const r = await edit({ ...SUBMIT, website: "https://vidu.com.vn" });
    expect(r).toMatchObject({ ok: true, data: { status: "VERIFIED" }, message: "Đã lưu thay đổi." });
    const { data } = updated();
    expect(data.verifyStatus).toBe("VERIFIED");
    expect(data).not.toHaveProperty("verifiedAt");
    expect(data).not.toHaveProperty("verifiedById");
    expect(data.website).toBe("https://vidu.com.vn");
    expect(mocks.recordConsent).toHaveBeenCalledTimes(1);
  });

  it("cần bổ sung rồi gửi lại: về Chờ xác minh và xoá lời nhắn cũ", async () => {
    mocks.findFirst.mockResolvedValue(existing({ verifyStatus: "NEEDS_INFO" }));
    const r = await edit({ ...SUBMIT });
    expect(r).toMatchObject({ ok: true, data: { status: "PENDING" } });
    expect(updated().data).toMatchObject({ verifyStatus: "PENDING", verifyNote: null });
  });
});

describe("deleteEmployerAction", () => {
  it("xoá doanh nghiệp của mình khi chưa có tin", async () => {
    mocks.deleteMany.mockResolvedValue({ count: 1 });
    expect(await deleteEmployerAction({ id: "emp1abcdef12" })).toMatchObject({ ok: true });
    expect(mocks.deleteMany).toHaveBeenCalledWith({
      where: { id: "emp1abcdef12", ownerId: "u1", postings: { none: {} } },
    });
  });

  it("hồ sơ đã gửi xác minh: ghi thêm bản ghi rút cam kết (granted = false, cùng mã doanh nghiệp)", async () => {
    mocks.findFirst.mockResolvedValue(existing({ submittedAt: new Date("2026-12-14T03:00:00.000Z") }));
    mocks.deleteMany.mockResolvedValue({ count: 1 });
    expect(await deleteEmployerAction({ id: "emp1abcdef12" })).toMatchObject({ ok: true });
    expect(mocks.recordConsent).toHaveBeenCalledTimes(1);
    const [userId, type, granted, doc, , refId] = mocks.recordConsent.mock.calls[0]!;
    expect([userId, type, granted, doc, refId]).toEqual(["u1", "EMPLOYER_COMMITMENT", false, null, "emp1abcdef12"]);
  });

  it("bản nháp chưa từng gửi: xoá, không có gì để rút", async () => {
    mocks.deleteMany.mockResolvedValue({ count: 1 });
    await deleteEmployerAction({ id: "emp1abcdef12" });
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("còn tin thì không xoá và nói rõ lý do", async () => {
    mocks.deleteMany.mockResolvedValue({ count: 0 });
    mocks.count.mockResolvedValue(1);
    expect(await deleteEmployerAction({ id: "emp1abcdef12" })).toMatchObject({
      ok: false,
      error: expect.stringContaining("còn tin"),
    });
  });

  it("của người khác hoặc không có: không tìm thấy", async () => {
    mocks.deleteMany.mockResolvedValue({ count: 0 });
    mocks.count.mockResolvedValue(0);
    expect(await deleteEmployerAction({ id: "emp1abcdef12" })).toMatchObject({
      ok: false,
      error: expect.stringContaining("Không tìm thấy"),
    });
  });

  it("người chưa có vai trò Doanh nghiệp: không xoá", async () => {
    mocks.assertUser.mockResolvedValue({ id: "u1", roles: ["CANDIDATE"] });
    expect((await deleteEmployerAction({ id: "emp1abcdef12" })).ok).toBe(false);
    expect(mocks.deleteMany).not.toHaveBeenCalled();
  });
});
