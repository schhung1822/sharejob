import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { decryptOptional, hmac } from "@/lib/crypto";
import { employerCommitmentText } from "@/lib/employer-verify";
import { householdIdConsentText } from "@/lib/identity-id";

const mocks = vi.hoisted(() => ({
  assertUser: vi.fn(),
  loadEmployerDocs: vi.fn(),
  loadIdentityGate: vi.fn(),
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
vi.mock("@/server/identity/gate", () => ({ loadIdentityGate: mocks.loadIdentityGate }));
vi.mock("@/server/jobboard", () => ({ getJobCatalog: mocks.getJobCatalog }));
vi.mock("@/server/jobposting/repo", () => ({ ensureEmployer: mocks.ensureEmployer }));
vi.mock("@/server/legal", () => ({
  hashContent: (c: string) => createHash("sha256").update(c).digest("hex"),
  recordConsent: mocks.recordConsent,
}));

import { deleteEmployerAction, saveEmployerAction, withdrawEmployerIdAction } from "@/server/employer/actions";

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
  businessType: "COMPANY",
  idNumberEnc: null,
  idHash: null,
  idSubmittedAt: null,
  idCheckedAt: null,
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
  mocks.loadIdentityGate.mockResolvedValue({ open: true, company: "Công ty Thử Nghiệm", maxDays: 30 });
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

describe("saveEmployerAction - hộ kinh doanh (xác minh bằng số CCCD của chủ hộ)", () => {
  const ID = "012345678901";
  const COMPANY = "Công ty Thử Nghiệm";
  const H_HASH = createHash("sha256").update(householdIdConsentText(COMPANY, 30)).digest("hex");
  const HOUSEHOLD = {
    ...INPUT,
    businessType: "HOUSEHOLD" as const,
    legalName: "HỘ KINH DOANH NGUYỄN VĂN AN",
    taxCode: "",
    idNumber: ID,
  };
  const SUBMIT_H = { ...SUBMIT, ...HOUSEHOLD, commitHouseholdId: true, idConsentHash: H_HASH };
  const asHousehold = (patch: Record<string, unknown> = {}) =>
    existing({ businessType: "HOUSEHOLD", legalName: HOUSEHOLD.legalName, taxCode: null, ...patch });
  const consentTypes = () => mocks.recordConsent.mock.calls.map((c) => [c[1], c[2]]);

  beforeEach(() => {
    mocks.ensureEmployer.mockResolvedValue(asHousehold());
    mocks.findFirst.mockResolvedValue(asHousehold());
  });

  it("bước hộ kinh doanh đóng (công tắc tắt, văn bản chưa công bố, chưa có pháp nhân): từ chối kể cả lưu nháp, không ghi gì", async () => {
    for (const reason of ["disabled", "docs", "company"] as const) {
      mocks.loadIdentityGate.mockResolvedValue({ open: false, reason });
      const r = await saveEmployerAction({ ...HOUSEHOLD });
      expect(r).toMatchObject({ ok: false, error: expect.stringContaining("quay lại sau") });
    }
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("doanh nghiệp (không phải hộ kinh doanh) không bị ảnh hưởng khi bước hộ kinh doanh đóng", async () => {
    mocks.loadIdentityGate.mockResolvedValue({ open: false, reason: "disabled" });
    mocks.ensureEmployer.mockResolvedValue(existing());
    mocks.findFirst.mockResolvedValue(existing());
    expect(await saveEmployerAction({ ...INPUT })).toMatchObject({ ok: true });
    expect(mocks.loadIdentityGate).not.toHaveBeenCalled();
  });

  it("gửi xác minh với câu đồng ý cũ (mã băm khác) hoặc thiếu mã băm: từ chối, số không được lưu", async () => {
    for (const idConsentHash of ["0".repeat(64), undefined]) {
      const r = await saveEmployerAction({ ...SUBMIT_H, idConsentHash });
      expect(r).toMatchObject({ ok: false, error: expect.stringContaining("đồng ý vừa được cập nhật") });
    }
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("gửi xác minh chưa tích ô đồng ý lưu số CCCD: từ chối, báo đúng ô", async () => {
    const r = await saveEmployerAction({ ...SUBMIT_H, commitHouseholdId: false });
    expect(r).toMatchObject({ ok: false, fieldErrors: { commitHouseholdId: expect.any(String) } });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("gửi xác minh không có số CCCD (chưa nhập, chưa lưu): từ chối, báo đúng ô", async () => {
    const r = await saveEmployerAction({ ...SUBMIT_H, idNumber: "" });
    expect(r).toMatchObject({ ok: false, fieldErrors: { idNumber: expect.any(String) } });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("số CCCD sai định dạng (CMND 9 số, thiếu số): từ chối ở ô CCCD", async () => {
    for (const idNumber of ["123456789", "01234567890"]) {
      const r = await saveEmployerAction({ ...SUBMIT_H, idNumber });
      expect(r).toMatchObject({ ok: false, fieldErrors: { idNumber: expect.any(String) } });
    }
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("gửi xác minh: số CCCD lưu mã hoá (không có dạng rõ), kèm mã băm có khoá; số KHÔNG vào cột mã số thuế", async () => {
    const r = await saveEmployerAction({ ...SUBMIT_H });
    expect(r).toMatchObject({ ok: true, data: { status: "PENDING" } });
    const { data } = updated();
    expect(data).toMatchObject({
      businessType: "HOUSEHOLD",
      taxCode: null,
      idSubmittedAt: expect.any(Date),
      idCheckedAt: null,
      verifyStatus: "PENDING",
    });
    expect(decryptOptional(data.idNumberEnc as string)).toBe(ID);
    expect(JSON.stringify(data)).not.toContain(ID);
    expect(data.idHash).toBe(hmac(`cccd:${ID}`));
    expect(data.idHash).not.toBe(createHash("sha256").update(ID).digest("hex")); // không phải băm trần dò ngược được
  });

  it("gửi xác minh ghi hai bản đồng ý riêng: cam kết doanh nghiệp và đồng ý lưu số CCCD (mã băm câu, phiên bản, mã hồ sơ)", async () => {
    await saveEmployerAction({ ...SUBMIT_H });
    expect(consentTypes()).toEqual([
      ["EMPLOYER_COMMITMENT", true],
      ["HOUSEHOLD_ID", true],
    ]);
    const [userId, type, granted, doc, tx, refId] = mocks.recordConsent.mock.calls[1]!;
    expect([userId, type, granted, refId]).toEqual(["u1", "HOUSEHOLD_ID", true, "emp1abcdef12"]);
    expect(doc).toEqual({ version: "1.5.0", contentHash: H_HASH });
    expect(tx).toBeTruthy();
  });

  it("ô mã số thuế bị bỏ qua với hộ kinh doanh (kể cả giá trị sai định dạng), không bao giờ lưu", async () => {
    const r = await saveEmployerAction({ ...HOUSEHOLD, taxCode: ID });
    expect(r).toMatchObject({ ok: true });
    expect(updated().data.taxCode).toBeNull();
  });

  it("lưu nháp: KHÔNG lưu số CCCD, không ghi đồng ý số CCCD", async () => {
    const r = await saveEmployerAction({ ...HOUSEHOLD });
    expect(r).toMatchObject({ ok: true, data: { status: "DRAFT" } });
    const { data } = updated();
    expect(data).not.toHaveProperty("idNumberEnc");
    expect(data).not.toHaveProperty("idHash");
    expect(JSON.stringify(data)).not.toContain(ID);
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("gửi lại khi số cũ còn đang lưu chờ xử lý và không nhập lại: được, giữ số cũ (không ghi đè)", async () => {
    mocks.findFirst.mockResolvedValue(asHousehold({ verifyStatus: "PENDING", idNumberEnc: "enc", idHash: "h" }));
    const r = await saveEmployerAction({ ...SUBMIT_H, idNumber: "", id: "emp1abcdef12" });
    expect(r).toMatchObject({ ok: true, data: { status: "PENDING" } });
    expect(updated().data).not.toHaveProperty("idNumberEnc");
    // vẫn là một lần gửi mới nên vẫn ghi đồng ý
    expect(consentTypes()).toContainEqual(["HOUSEHOLD_ID", true]);
  });

  it("số đã được đối chiếu và xoá rồi, gửi lại mà không nhập lại: báo cần nhập lại số", async () => {
    mocks.findFirst.mockResolvedValue(
      asHousehold({ verifyStatus: "NEEDS_INFO", idCheckedAt: new Date("2026-12-15"), idHash: "h" }),
    );
    const r = await saveEmployerAction({ ...SUBMIT_H, idNumber: "", id: "emp1abcdef12" });
    expect(r).toMatchObject({
      ok: false,
      error: expect.stringContaining("không còn được lưu"),
      fieldErrors: { idNumber: expect.any(String) },
    });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("đã xác minh, nhập lại đúng số đã đối chiếu (cùng mã băm), lưu thay đổi hiển thị: vẫn đã xác minh, số không được lưu lại", async () => {
    mocks.findFirst.mockResolvedValue(asHousehold({ verifyStatus: "VERIFIED", idHash: hmac(`cccd:${ID}`) }));
    const r = await saveEmployerAction({ ...HOUSEHOLD, website: "https://vidu.com.vn", id: "emp1abcdef12" });
    expect(r).toMatchObject({ ok: true, data: { status: "VERIFIED" } });
    const { data } = updated();
    expect(data.verifyStatus).toBe("VERIFIED");
    expect(data).not.toHaveProperty("idNumberEnc");
  });

  it("đã xác minh, kèm số CCCD khác nhưng không gửi xác minh: máy chủ bỏ qua số, xác minh giữ nguyên, số không được lưu", async () => {
    mocks.findFirst.mockResolvedValue(asHousehold({ verifyStatus: "VERIFIED", idHash: hmac("cccd:098765432109") }));
    const r = await saveEmployerAction({ ...HOUSEHOLD, id: "emp1abcdef12" });
    expect(r).toMatchObject({ ok: true, data: { status: "VERIFIED" } });
    const { data } = updated();
    expect(data).not.toHaveProperty("idNumberEnc");
    expect(data).not.toHaveProperty("idHash");
    expect(JSON.stringify(data)).not.toContain(ID);
  });

  it("gửi xác minh: hạn xoá số (idExpiresAt) = lúc gửi + số ngày trong cổng, không đọc lại cài đặt sau này", async () => {
    mocks.loadIdentityGate.mockResolvedValue({ open: true, company: "Công ty Thử Nghiệm", maxDays: 7 });
    mocks.findFirst.mockResolvedValue(asHousehold());
    const hash7 = createHash("sha256").update(householdIdConsentText("Công ty Thử Nghiệm", 7)).digest("hex");
    const before = Date.now();
    const r = await saveEmployerAction({ ...SUBMIT_H, idConsentHash: hash7 });
    expect(r).toMatchObject({ ok: true });
    const { data } = updated();
    const exp = (data.idExpiresAt as Date).getTime();
    expect(exp).toBeGreaterThanOrEqual(before + 7 * 86_400_000);
    expect(exp).toBeLessThan(Date.now() + 7 * 86_400_000 + 1000);
  });

  it("đổi sang doanh nghiệp cũng xoá hạn xoá số (idExpiresAt)", async () => {
    mocks.findFirst.mockResolvedValue(
      asHousehold({ verifyStatus: "PENDING", idNumberEnc: "enc", idHash: "h", idSubmittedAt: new Date("2026-12-10") }),
    );
    await saveEmployerAction({ ...SUBMIT, businessType: "COMPANY", id: "emp1abcdef12" });
    expect(updated().data).toMatchObject({ idExpiresAt: null });
  });

  it("đã xác minh, đổi sang số khác rồi gửi: mất xác minh, về Chờ xác minh, lưu số mới", async () => {
    mocks.findFirst.mockResolvedValue(asHousehold({ verifyStatus: "VERIFIED", idHash: hmac("cccd:098765432109") }));
    const r = await saveEmployerAction({ ...SUBMIT_H, id: "emp1abcdef12" });
    expect(r).toMatchObject({ ok: true, data: { status: "PENDING" } });
    expect(updated().data).toMatchObject({ verifyStatus: "PENDING", verifiedAt: null, idHash: hmac(`cccd:${ID}`) });
  });

  it("đổi từ hộ kinh doanh sang doanh nghiệp: xoá hết dữ liệu CCCD, mất xác minh, ghi rút đồng ý số CCCD", async () => {
    mocks.findFirst.mockResolvedValue(
      asHousehold({
        verifyStatus: "VERIFIED",
        idNumberEnc: "enc",
        idHash: "h",
        idSubmittedAt: new Date("2026-12-10"),
        idCheckedAt: new Date("2026-12-11"),
      }),
    );
    const r = await saveEmployerAction({
      ...SUBMIT,
      businessType: "COMPANY",
      id: "emp1abcdef12",
    });
    expect(r).toMatchObject({ ok: true, data: { status: "PENDING" } });
    expect(updated().data).toMatchObject({
      businessType: "COMPANY",
      taxCode: "0312345678",
      idNumberEnc: null,
      idHash: null,
      idSubmittedAt: null,
      idCheckedAt: null,
      verifiedAt: null,
    });
    expect(consentTypes()).toContainEqual(["HOUSEHOLD_ID", false]);
  });

  it("xoá hộ kinh doanh đã nhập số CCCD: ghi thêm bản rút đồng ý số CCCD (cùng mã hồ sơ)", async () => {
    mocks.findFirst.mockResolvedValue(
      asHousehold({ submittedAt: new Date("2026-12-14"), idSubmittedAt: new Date("2026-12-14") }),
    );
    mocks.deleteMany.mockResolvedValue({ count: 1 });
    expect(await deleteEmployerAction({ id: "emp1abcdef12" })).toMatchObject({ ok: true });
    expect(consentTypes()).toEqual([
      ["EMPLOYER_COMMITMENT", false],
      ["HOUSEHOLD_ID", false],
    ]);
    expect(mocks.recordConsent.mock.calls[1]![5]).toBe("emp1abcdef12");
  });
});

describe("withdrawEmployerIdAction - rút đồng ý số CCCD của chủ hộ", () => {
  const held = (patch: Record<string, unknown> = {}) => ({
    businessType: "HOUSEHOLD",
    idNumberEnc: "enc",
    idHash: "h",
    idSubmittedAt: new Date("2026-12-10"),
    idCheckedAt: new Date("2026-12-11"),
    ...patch,
  });

  it("xoá số, mã băm, mọi mốc thời gian; thu hồi xác minh, về bản nháp; ghi bản rút đồng ý cùng mã hồ sơ", async () => {
    mocks.findFirst.mockResolvedValue(held());
    const r = await withdrawEmployerIdAction({ id: "emp1abcdef12" });
    expect(r).toMatchObject({ ok: true });
    expect(updated()).toMatchObject({
      where: { id: "emp1abcdef12" },
      data: {
        idNumberEnc: null,
        idHash: null,
        idSubmittedAt: null,
        idCheckedAt: null,
        idExpiresAt: null,
        verifiedAt: null,
        verifiedById: null,
        verifyMethod: null,
        verifyStatus: "DRAFT",
      },
    });
    const [userId, type, granted, doc, tx, refId] = mocks.recordConsent.mock.calls[0]!;
    expect([userId, type, granted, doc, refId]).toEqual(["u1", "HOUSEHOLD_ID", false, null, "emp1abcdef12"]);
    expect(tx).toBeTruthy();
  });

  it("làm được kể cả khi bước nhập số CCCD đã đóng: không hỏi cổng", async () => {
    mocks.loadIdentityGate.mockResolvedValue({ open: false, reason: "disabled" });
    mocks.findFirst.mockResolvedValue(held());
    expect(await withdrawEmployerIdAction({ id: "emp1abcdef12" })).toMatchObject({ ok: true });
    expect(mocks.loadIdentityGate).not.toHaveBeenCalled();
  });

  it("hồ sơ không còn dữ liệu CCCD nào: báo lỗi, không ghi gì (không tạo bản rút đồng ý thừa)", async () => {
    mocks.findFirst.mockResolvedValue(
      held({ idNumberEnc: null, idHash: null, idSubmittedAt: null, idCheckedAt: null }),
    );
    expect(await withdrawEmployerIdAction({ id: "emp1abcdef12" })).toMatchObject({
      ok: false,
      error: expect.stringContaining("không còn lưu"),
    });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("hồ sơ của người khác (tìm không thấy theo chủ sở hữu): không ghi gì", async () => {
    mocks.findFirst.mockResolvedValue(null);
    expect(await withdrawEmployerIdAction({ id: "emp1abcdef12" })).toMatchObject({ ok: false });
    expect(mocks.findFirst.mock.calls[0]![0]).toMatchObject({ where: { id: "emp1abcdef12", ownerId: "u1" } });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("người chưa có vai trò Doanh nghiệp: không đụng vào dữ liệu", async () => {
    mocks.assertUser.mockResolvedValue({ id: "u1", roles: ["CANDIDATE"] });
    expect(await withdrawEmployerIdAction({ id: "emp1abcdef12" })).toMatchObject({ ok: false });
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });
});
