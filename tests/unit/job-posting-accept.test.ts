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
  description: "Phụ trách tìm kiếm và chăm sóc khách hàng doanh nghiệp, báo giá, theo dõi hợp đồng và phối hợp với bộ phận kỹ thuật để triển khai.",
  confirmed: true,
  publicConsent: true,
  // Mọi tin nhận hồ sơ qua sharejob.vn: bắt buộc cam kết xử lý hồ sơ và khai danh tính doanh nghiệp (để quản trị viên xác minh)
  receiverDuty: true,
  taxCode: "0312345678",
  legalName: "CÔNG TY TNHH VÍ DỤ",
};
const form = (patch: Record<string, unknown>) => {
  const fd = new FormData();
  fd.set("data", JSON.stringify({ ...valid, ...patch }));
  return fd;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertUser.mockResolvedValue({ id: "u1" });
  mocks.getSetting.mockResolvedValue({ postingEnabled: true, maxPendingPerUser: 5, descriptionMinChars: 100 });
  mocks.getJobCatalog.mockResolvedValue({
    provinces: [{ slug: "ha-noi", name: "Hà Nội" }],
    fields: [{ slug: "sales", name: "Kinh doanh" }],
  });
  mocks.readLogoChange.mockResolvedValue({ kind: "keep" });
  mocks.savePosting.mockResolvedValue({ id: "post1" });
  mocks.getPublishedDoc.mockImplementation(async (type: string) => (type === "TERMS" ? TERMS_DOC : PRIVACY_DOC));
});

const savedInput = () => mocks.savePosting.mock.calls[0]![1] as Record<string, unknown>;

describe("lưu tin: mọi tin nhận hồ sơ qua sharejob.vn", () => {
  it("lưu được mà không cần email hay đường dẫn nhận hồ sơ", async () => {
    const r = await saveJobPostingAction(form({}));
    expect(r.ok).toBe(true);
    expect(mocks.savePosting).toHaveBeenCalledTimes(1);
  });

  it("máy khách gửi thêm email, đường dẫn hay cờ nhận hồ sơ: bị bỏ, không xuống tầng lưu", async () => {
    const r = await saveJobPostingAction(
      form({ applyEmail: "tuyendung@vidu.vn", applyUrl: "https://vidu.vn/nop", acceptApplications: false }),
    );
    expect(r.ok).toBe(true);
    const saved = savedInput();
    expect(saved).not.toHaveProperty("applyEmail");
    expect(saved).not.toHaveProperty("applyUrl");
    expect(saved).not.toHaveProperty("acceptApplications");
  });

  it("vẫn ghi nhận đồng ý hiển thị công khai như trước, nay gắn mã tin", async () => {
    await saveJobPostingAction(form({}));
    expect(mocks.recordConsent).toHaveBeenCalledWith("u1", "JOB_POSTING_PUBLIC", true, PRIVACY_DOC, undefined, "post1");
  });
});

describe("lưu tin: danh tính doanh nghiệp để xác minh (mã số thuế, tên pháp lý)", () => {
  it("mã số thuế (đã chuẩn hoá) và tên pháp lý được chuyển xuống tầng lưu", async () => {
    const r = await saveJobPostingAction(form({ taxCode: " 0312345678 " }));
    expect(r.ok).toBe(true);
    expect(savedInput()).toMatchObject({ taxCode: "0312345678", legalName: "CÔNG TY TNHH VÍ DỤ" });
  });

  it("thiếu mã số thuế hoặc tên pháp lý: từ chối, báo đúng ô, không lưu gì", async () => {
    const noTax = await saveJobPostingAction(form({ taxCode: "" }));
    expect(noTax.ok).toBe(false);
    if (!noTax.ok) expect(noTax.fieldErrors).toHaveProperty("taxCode");
    const noName = await saveJobPostingAction(form({ legalName: "" }));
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
    const r = await saveJobPostingAction(form({ taxCode }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors).toHaveProperty("taxCode");
    expect(mocks.savePosting).not.toHaveBeenCalled();
  });
});

describe("lưu tin: cam kết của bên nhận hồ sơ (receiverDuty)", () => {
  it("không tích cam kết: từ chối, báo ở ô cam kết, không lưu gì", async () => {
    for (const receiverDuty of [false, undefined]) {
      const r = await saveJobPostingAction(form({ receiverDuty }));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.fieldErrors).toHaveProperty("receiverDuty");
    }
    expect(mocks.savePosting).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("có cam kết: ghi ConsentRecord APPLICATION_RECEIVER gắn phiên bản Điều khoản đã công bố và mã tin", async () => {
    const r = await saveJobPostingAction(form({}));
    expect(r.ok).toBe(true);
    expect(mocks.recordConsent).toHaveBeenCalledWith("u1", "APPLICATION_RECEIVER", true, TERMS_DOC, undefined, "post1");
    expect(mocks.recordConsent.mock.calls.map((c) => c[1])).toEqual(["JOB_POSTING_PUBLIC", "APPLICATION_RECEIVER"]);
  });
});

describe("lưu tin: mô tả công việc tối thiểu", () => {
  it("mô tả ngắn hơn mức tối thiểu thì không lưu và báo lỗi ở ô mô tả", async () => {
    const r = await saveJobPostingAction(form({ description: "Bán hàng" }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.fieldErrors?.description).toMatch(/ít nhất 100 ký tự/);
    expect(mocks.savePosting).not.toHaveBeenCalled();
  });

  it("để trống mô tả cũng bị chặn, tắt yêu cầu ở Admin (0) thì nhận", async () => {
    expect((await saveJobPostingAction(form({ description: "" }))).ok).toBe(false);
    mocks.getSetting.mockResolvedValue({ postingEnabled: true, maxPendingPerUser: 5, descriptionMinChars: 0 });
    expect((await saveJobPostingAction(form({ description: "" }))).ok).toBe(true);
    expect(mocks.savePosting).toHaveBeenCalledTimes(1);
  });
});
