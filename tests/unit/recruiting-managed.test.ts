import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  assertAdmin: vi.fn(),
  gate: vi.fn(),
  userFindFirst: vi.fn(),
  postingFindFirst: vi.fn(),
  savePosting: vi.fn(),
  ensureOwner: vi.fn(),
  employerFindUnique: vi.fn(),
  employerUpdate: vi.fn(),
  employerUpdateMany: vi.fn(),
  postingUpdate: vi.fn(),
  postingUpdateMany: vi.fn(),
  jobFindUnique: vi.fn(),
  jobUpsert: vi.fn(),
  jobUpdateMany: vi.fn(),
  requestUpsert: vi.fn(),
  publish: vi.fn(),
  notifyOwner: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    user: { findFirst: mocks.userFindFirst },
    jobPosting: { findFirst: mocks.postingFindFirst, update: mocks.postingUpdate, updateMany: mocks.postingUpdateMany },
    employer: { findUnique: mocks.employerFindUnique, update: mocks.employerUpdate, updateMany: mocks.employerUpdateMany },
    referralJob: { findUnique: mocks.jobFindUnique, upsert: mocks.jobUpsert, updateMany: mocks.jobUpdateMany },
    referralRequest: { upsert: mocks.requestUpsert },
  },
}));
vi.mock("@/lib/crypto", () => ({ emailHash: (v: string) => v, encryptOptional: (v: string) => v }));
vi.mock("@/server/auth/session", () => ({ assertAdmin: mocks.assertAdmin }));
vi.mock("@/server/audit", () => ({ audit: mocks.audit }));
vi.mock("@/server/recruiting/gate", () => ({ loadRecruitingGate: mocks.gate }));
vi.mock("@/server/recruiting/notify", () => ({ notifyServiceOwner: mocks.notifyOwner }));
vi.mock("@/server/recruiting/platform", () => ({
  ensurePlatformOwner: mocks.ensureOwner,
  notPlatformUser: () => ({}),
}));
vi.mock("@/server/jobapply/hiring", () => ({ loadHiringGate: vi.fn().mockResolvedValue({ screeningMax: 0 }) }));
vi.mock("@/server/jobboard", () => ({
  getJobCatalog: async () => ({ fields: [{ slug: "sales" }], provinces: [{ slug: "ha-noi" }] }),
}));
vi.mock("@/server/settings", async (original) => {
  const real = await original<typeof import("@/server/settings")>();
  return { ...real, getSetting: async (key: "jobs" | "partner") => real.settingSchemas[key].parse({}) };
});
vi.mock("@/server/jobposting/repo", () => ({ savePosting: mocks.savePosting }));
vi.mock("@/server/jobposting/publish", () => ({ publishPosting: mocks.publish, disableSampleJobs: vi.fn() }));
vi.mock("@/server/jobposting/notify", () => ({ notifyPoster: vi.fn() }));
vi.mock("@/server/jobposting/logo", () => ({ readLogoChange: vi.fn() }));

import { EMPTY_POSTING_FORM } from "@/lib/job-posting";
import {
  eraseManagedContactAction,
  lookupBusinessAccountAction,
  saveOnBehalfPostingAction,
} from "@/server/recruiting/managed";

const behalf = {
  mode: "external",
  contactName: "Nguyễn Văn A",
  contactEmail: "hr@congty.vn",
  contactConsent: true,
  identityChecked: true,
  agreedBy: "EMAIL",
  consentRef: "email ngày 19/12",
  plan: "pro",
  feeMillion: 20,
};
const posting = {
  ...EMPTY_POSTING_FORM,
  companyName: "Công ty Khách",
  companyWebsite: "https://khach.vn",
  title: "Nhân viên kinh doanh",
  headcount: "2",
  salaryMin: "12",
  salaryMax: "18",
  fieldSlug: "sales",
  provinceSlugs: ["ha-noi"],
  description: "Phụ trách tìm kiếm và chăm sóc khách hàng doanh nghiệp, báo giá, theo dõi hợp đồng và phối hợp với bộ phận kỹ thuật để triển khai.",
  taxCode: "0312345678",
  legalName: "CÔNG TY TNHH KHÁCH",
};
const form = (value: object, data: object = {}) => {
  const fd = new FormData();
  fd.set("behalf", JSON.stringify(value));
  fd.set("data", JSON.stringify(data));
  return fd;
};
/** Quản trị viên chỉ có các quyền trong `granted`. */
const allow = (...granted: string[]) =>
  mocks.assertAdmin.mockImplementation(async (action: string) => {
    if (!granted.includes(action)) throw new Error("forbidden");
    return { id: "admin1" };
  });

beforeEach(() => {
  vi.clearAllMocks();
  allow("jobs.moderate", "referrals.manage", "applications.handle");
  mocks.gate.mockResolvedValue({ onBehalfOpen: true });
});

describe("đăng tin hộ doanh nghiệp - quyền và công tắc", () => {
  it.each([["jobs.moderate"], ["referrals.manage"]])("thiếu %s thì không chạm dữ liệu", async (missing) => {
    allow(...["jobs.moderate", "referrals.manage", "applications.handle"].filter((a) => a !== missing));
    expect(await saveOnBehalfPostingAction(form(behalf))).toMatchObject({ ok: false });
    expect(mocks.ensureOwner).not.toHaveBeenCalled();
    expect(mocks.savePosting).not.toHaveBeenCalled();
  });

  it("nhận hồ sơ thay doanh nghiệp cần thêm quyền applications.handle", async () => {
    allow("jobs.moderate", "referrals.manage");
    expect(await saveOnBehalfPostingAction(form(behalf))).toMatchObject({ ok: false });
    expect(mocks.ensureOwner).not.toHaveBeenCalled();
    expect(mocks.savePosting).not.toHaveBeenCalled();
  });

  it("chưa mở tính năng thì từ chối", async () => {
    mocks.gate.mockResolvedValue({ onBehalfOpen: false });
    expect(await saveOnBehalfPostingAction(form(behalf))).toMatchObject({ ok: false });
    expect(await lookupBusinessAccountAction("hr@congty.vn")).toMatchObject({ ok: false });
    expect(mocks.userFindFirst).not.toHaveBeenCalled();
  });
});

describe("tra tài khoản doanh nghiệp", () => {
  it("tài khoản đang dùng vai trò khác thì không đăng hộ vào đó", async () => {
    mocks.userFindFirst.mockResolvedValue({ id: "u1", admin: null, roles: [{ role: "CANDIDATE" }] });
    const r = await lookupBusinessAccountAction("hr@congty.vn");
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("vai trò khác") });
  });

  it("không có tài khoản nào thì báo rõ", async () => {
    mocks.userFindFirst.mockResolvedValue(null);
    expect(await lookupBusinessAccountAction("hr@congty.vn")).toMatchObject({ ok: false });
  });
});

describe("đăng tin hộ - mức phí và thoả thuận", () => {
  beforeEach(() => {
    mocks.ensureOwner.mockResolvedValue("platform1");
    mocks.savePosting.mockResolvedValue({ id: "post1" });
    mocks.postingUpdate.mockResolvedValue({ employerId: "cemployer00001", employer: { verifiedAt: new Date() } });
    mocks.employerFindUnique.mockResolvedValue(null);
    mocks.jobFindUnique.mockResolvedValue(null);
    mocks.publish.mockResolvedValue(true);
    mocks.userFindFirst.mockResolvedValue({ id: "u1", admin: null, roles: [{ role: "EMPLOYER" }] });
  });

  it("doanh nghiệp có tài khoản: chỉ ghi đề nghị chờ họ đồng ý, không mở tuyển hộ thay", async () => {
    const account = { mode: "account", accountEmail: "hr@khach.vn", agreedBy: "PHONE", plan: "pro", feeMillion: 20 };
    expect(await saveOnBehalfPostingAction(form(account, posting))).toMatchObject({ ok: true });
    expect(mocks.requestUpsert.mock.calls[0]![0].create).toMatchObject({
      status: "CONFIRM",
      agreedFeeVnd: 0,
      quotedFeeVnd: 20_000_000,
      requestedById: "u1",
    });
    expect(mocks.jobUpsert).not.toHaveBeenCalled();
    expect(mocks.notifyOwner).toHaveBeenCalledWith("post1", "confirm");
    expect(mocks.employerUpdate).not.toHaveBeenCalled();
  });

  it("chưa có tài khoản: mở tuyển hộ và lưu bằng chứng đồng ý của người liên hệ", async () => {
    expect(await saveOnBehalfPostingAction(form(behalf, posting))).toMatchObject({ ok: true });
    expect(mocks.jobUpsert.mock.calls[0]![0].create).toMatchObject({ feeVnd: 20_000_000, agreedBy: "EMAIL" });
    const contact = JSON.parse(mocks.employerUpdate.mock.calls[0]![0].data.contactEnc);
    expect(contact.consent).toMatchObject({ ref: "email ngày 19/12", by: "admin1" });
  });

  it("sửa tin mà giữ nhóm phí và mức phí: không đổi bảng mốc, không mở lại tuyển hộ đã đóng", async () => {
    mocks.postingFindFirst.mockResolvedValue({ id: "post1", employerId: "cemployer00001" });
    mocks.jobFindUnique.mockResolvedValue({ plan: "pro", feeVnd: 20_000_000, closedAt: new Date() });
    const fd = form(behalf, posting);
    fd.set("id", "post1");
    const r = await saveOnBehalfPostingAction(fd);
    expect(r).toMatchObject({ ok: true, message: expect.stringContaining("đang đóng") });
    expect(mocks.jobUpsert).not.toHaveBeenCalled();
  });
});

describe("xoá thông tin người liên hệ", () => {
  it("cần quyền applications.handle", async () => {
    allow("jobs.moderate");
    expect(await eraseManagedContactAction("cemployer00001")).toMatchObject({ ok: false });
    expect(mocks.employerUpdateMany).not.toHaveBeenCalled();
  });

  it("chỉ áp dụng cho doanh nghiệp nhận hộ; xoá xong đóng tuyển hộ và các tin còn mở", async () => {
    mocks.employerUpdateMany.mockResolvedValueOnce({ count: 0 });
    expect(await eraseManagedContactAction("cemployer00001")).toMatchObject({ ok: false });
    expect(mocks.postingUpdateMany).not.toHaveBeenCalled();

    mocks.employerUpdateMany.mockResolvedValue({ count: 1 });
    expect(await eraseManagedContactAction("cemployer00001")).toMatchObject({ ok: true });
    expect(mocks.employerUpdateMany).toHaveBeenLastCalledWith({
      where: { id: "cemployer00001", managed: true },
      data: { contactEnc: null },
    });
    expect(mocks.jobUpdateMany).toHaveBeenCalled();
    expect(mocks.postingUpdateMany.mock.calls[0]![0].data).toEqual({ status: "CLOSED" });
  });
});
