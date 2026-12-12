import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_POSTING_FORM } from "@/lib/job-posting";

const mocks = vi.hoisted(() => ({
  assertUser: vi.fn(),
  getSetting: vi.fn(),
  getJobCatalog: vi.fn(),
  readLogoChange: vi.fn(),
  savePosting: vi.fn(),
  audit: vi.fn(),
  getPublishedDoc: vi.fn(),
  recordConsent: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/session", () => ({ assertUser: mocks.assertUser }));
vi.mock("@/server/settings", () => ({ getSetting: mocks.getSetting }));
vi.mock("@/server/jobboard", () => ({ getJobCatalog: mocks.getJobCatalog }));
vi.mock("@/server/jobposting/logo", () => ({ readLogoChange: mocks.readLogoChange }));
vi.mock("@/server/jobposting/repo", () => ({
  savePosting: mocks.savePosting,
  closePosting: vi.fn(),
  deletePosting: vi.fn(),
}));
vi.mock("@/server/audit", () => ({ audit: mocks.audit }));
vi.mock("@/server/legal", () => ({ getPublishedDoc: mocks.getPublishedDoc, recordConsent: mocks.recordConsent }));

import { saveJobPostingAction } from "@/server/jobposting/actions";

const PRIVACY_DOC = { version: "1.4.0", contentHash: "privacy-hash" };
const TERMS_DOC = { version: "1.4.0", contentHash: "terms-hash" };

const valid = {
  ...EMPTY_POSTING_FORM,
  companyName: "Công ty Ví Dụ",
  companyWebsite: "https://vidu.vn",
  title: "Nhân viên kinh doanh",
  headcount: "2",
  salaryMin: "12",
  salaryMax: "18",
  fieldSlug: "sales",
  provinceSlugs: ["ha-noi"],
  confirmed: true,
  publicConsent: true,
  // Nhận hồ sơ qua sharejob.vn thì bắt buộc khai danh tính doanh nghiệp (để quản trị viên xác minh)
  taxCode: "0312345678",
  legalName: "CÔNG TY TNHH VÍ DỤ",
};
const form = (patch: Record<string, unknown>) => {
  const fd = new FormData();
  fd.set("data", JSON.stringify({ ...valid, ...patch }));
  return fd;
};
const setting = (applicationsEnabled: boolean) => ({
  postingEnabled: true,
  maxPendingPerUser: 5,
  applicationsEnabled,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertUser.mockResolvedValue({ id: "u1" });
  mocks.getSetting.mockResolvedValue(setting(true));
  mocks.getJobCatalog.mockResolvedValue({
    provinces: [{ slug: "ha-noi", name: "Hà Nội" }],
    fields: [{ slug: "sales", name: "Kinh doanh" }],
  });
  mocks.readLogoChange.mockResolvedValue({ kind: "keep" });
  mocks.savePosting.mockResolvedValue({ id: "post1" });
  mocks.getPublishedDoc.mockImplementation(async (type: string) => (type === "TERMS" ? TERMS_DOC : PRIVACY_DOC));
});

const savedInput = () => mocks.savePosting.mock.calls[0]![1] as { acceptApplications: boolean };

describe("lưu tin: Nhận hồ sơ qua sharejob.vn", () => {
  it("công tắc bật + tích ô: lưu cờ, không bắt buộc email hay đường dẫn", async () => {
    const r = await saveJobPostingAction(form({ acceptApplications: true, receiverDuty: true }));
    expect(r.ok).toBe(true);
    expect(savedInput().acceptApplications).toBe(true);
  });

  it("công tắc bật nhưng không tích ô và không có email, đường dẫn: vẫn bắt buộc một cách nhận hồ sơ", async () => {
    const r = await saveJobPostingAction(form({ acceptApplications: false }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors).toHaveProperty("applyEmail");
    expect(mocks.savePosting).not.toHaveBeenCalled();
  });

  it("công tắc bật, không tích ô nhưng có email: lưu cờ tắt", async () => {
    const r = await saveJobPostingAction(form({ applyEmail: "tuyendung@vidu.vn" }));
    expect(r.ok).toBe(true);
    expect(savedInput().acceptApplications).toBe(false);
  });

  it("công tắc tổng TẮT: máy chủ bỏ cờ dù form gửi lên true, và tin phải có email hoặc đường dẫn", async () => {
    mocks.getSetting.mockResolvedValue(setting(false));
    const noContact = await saveJobPostingAction(form({ acceptApplications: true, receiverDuty: true }));
    expect(noContact.ok).toBe(false);
    if (!noContact.ok) expect(noContact.fieldErrors).toHaveProperty("applyEmail");
    expect(mocks.savePosting).not.toHaveBeenCalled();

    const withEmail = await saveJobPostingAction(
      form({ acceptApplications: true, receiverDuty: true, applyEmail: "tuyendung@vidu.vn" }),
    );
    expect(withEmail.ok).toBe(true);
    expect(savedInput().acceptApplications).toBe(false);
    // Công tắc tổng tắt: không có cam kết xử lý hồ sơ nào được ghi
    expect(mocks.recordConsent).not.toHaveBeenCalledWith(
      "u1",
      "APPLICATION_RECEIVER",
      true,
      expect.anything(),
      undefined,
      expect.anything(),
    );
  });

  it("vẫn ghi nhận đồng ý hiển thị công khai như trước, nay gắn mã tin", async () => {
    await saveJobPostingAction(form({ acceptApplications: true, receiverDuty: true }));
    expect(mocks.recordConsent).toHaveBeenCalledWith("u1", "JOB_POSTING_PUBLIC", true, PRIVACY_DOC, undefined, "post1");
  });
});

describe("lưu tin: danh tính doanh nghiệp để xác minh (mã số thuế, tên pháp lý)", () => {
  it("nhận hồ sơ qua sharejob.vn: mã số thuế (đã chuẩn hoá) và tên pháp lý được chuyển xuống tầng lưu", async () => {
    const r = await saveJobPostingAction(
      form({ acceptApplications: true, receiverDuty: true, taxCode: " 0312345678 " }),
    );
    expect(r.ok).toBe(true);
    expect(mocks.savePosting.mock.calls[0]![1]).toMatchObject({
      taxCode: "0312345678",
      legalName: "CÔNG TY TNHH VÍ DỤ",
    });
  });

  it("thiếu mã số thuế hoặc tên pháp lý khi nhận hồ sơ: từ chối, báo đúng ô, không lưu gì", async () => {
    const noTax = await saveJobPostingAction(form({ acceptApplications: true, receiverDuty: true, taxCode: "" }));
    expect(noTax.ok).toBe(false);
    if (!noTax.ok) expect(noTax.fieldErrors).toHaveProperty("taxCode");
    const noName = await saveJobPostingAction(form({ acceptApplications: true, receiverDuty: true, legalName: "" }));
    expect(noName.ok).toBe(false);
    if (!noName.ok) expect(noName.fieldErrors).toHaveProperty("legalName");
    expect(mocks.savePosting).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it.each([
    ["12 số (mã số thuế cá nhân trùng số CCCD)", "012345678901"],
    ["ngắn hơn 10 số", "031234567"],
    ["có chữ", "03123456AB"],
    ["13 số sai dạng chi nhánh", "0312345678-0"],
  ])("mã số thuế không hợp lệ - %s: từ chối, không thu số giấy tờ cá nhân", async (_name, taxCode) => {
    const r = await saveJobPostingAction(form({ acceptApplications: true, receiverDuty: true, taxCode }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors).toHaveProperty("taxCode");
    expect(mocks.savePosting).not.toHaveBeenCalled();
  });

  it("tin không nhận hồ sơ qua sharejob.vn: không bắt khai, nhưng nếu có khai thì vẫn phải đúng dạng", async () => {
    const none = await saveJobPostingAction(form({ applyEmail: "tuyendung@vidu.vn", taxCode: "", legalName: "" }));
    expect(none.ok).toBe(true);
    const bad = await saveJobPostingAction(form({ applyEmail: "tuyendung@vidu.vn", taxCode: "012345678901" }));
    expect(bad.ok).toBe(false);
  });
});

describe("lưu tin: cam kết của bên nhận hồ sơ (receiverDuty)", () => {
  it("tích nhận hồ sơ mà không tích cam kết: từ chối, báo ở ô cam kết, không lưu gì", async () => {
    for (const receiverDuty of [false, undefined]) {
      const r = await saveJobPostingAction(form({ acceptApplications: true, receiverDuty }));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.fieldErrors).toHaveProperty("receiverDuty");
    }
    expect(mocks.savePosting).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("có cam kết: ghi ConsentRecord APPLICATION_RECEIVER gắn phiên bản Điều khoản đã công bố và mã tin", async () => {
    const r = await saveJobPostingAction(form({ acceptApplications: true, receiverDuty: true }));
    expect(r.ok).toBe(true);
    expect(mocks.recordConsent).toHaveBeenCalledWith("u1", "APPLICATION_RECEIVER", true, TERMS_DOC, undefined, "post1");
  });

  it("không nhận hồ sơ qua sharejob.vn thì không cần và không ghi cam kết, kể cả khi form có tích cam kết", async () => {
    const r = await saveJobPostingAction(form({ applyEmail: "tuyendung@vidu.vn", receiverDuty: true }));
    expect(r.ok).toBe(true);
    const types = mocks.recordConsent.mock.calls.map((c) => c[1]);
    expect(types).toEqual(["JOB_POSTING_PUBLIC"]);
  });

  it("công tắc tổng tắt mà máy khách vẫn gửi nhận hồ sơ + cam kết: bỏ cờ, không ghi cam kết", async () => {
    mocks.getSetting.mockResolvedValue(setting(false));
    const r = await saveJobPostingAction(
      form({ acceptApplications: true, receiverDuty: true, applyEmail: "tuyendung@vidu.vn" }),
    );
    expect(r.ok).toBe(true);
    expect(savedInput().acceptApplications).toBe(false);
    expect(mocks.recordConsent.mock.calls.map((c) => c[1])).toEqual(["JOB_POSTING_PUBLIC"]);
  });
});
