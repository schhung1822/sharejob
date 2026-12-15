import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActionError } from "@/lib/action";
import { EMPTY_POSTING_FORM, jobPostingInputSchema } from "@/lib/job-posting";

const mocks = vi.hoisted(() => ({
  postingFindFirst: vi.fn(),
  postingCount: vi.fn(),
  postingUpdate: vi.fn(),
  postingCreate: vi.fn(),
  applicationCount: vi.fn(),
  employerFindUnique: vi.fn(),
  employerCreate: vi.fn(),
  employerUpdate: vi.fn(),
  employerDeleteMany: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    jobPosting: {
      findFirst: mocks.postingFindFirst,
      count: mocks.postingCount,
      update: mocks.postingUpdate,
      create: mocks.postingCreate,
    },
    jobApplication: { count: mocks.applicationCount },
    employer: {
      findUnique: mocks.employerFindUnique,
      create: mocks.employerCreate,
      update: mocks.employerUpdate,
      deleteMany: mocks.employerDeleteMany,
    },
  },
}));

import { COMPANY_LOCKED_MESSAGE, savePosting } from "@/server/jobposting/repo";

const input = (patch: Record<string, unknown> = {}) =>
  jobPostingInputSchema.parse({
    ...EMPTY_POSTING_FORM,
    companyName: "Công ty Ví Dụ",
    companyWebsite: "https://vidu.vn",
    title: "Nhân viên kinh doanh",
    headcount: "2",
    salaryMin: "12",
    salaryMax: "18",
    fieldSlug: "sales",
    provinceSlugs: ["ha-noi"],
    applyEmail: "tuyendung@vidu.vn",
    confirmed: true,
    publicConsent: true,
    ...patch,
  });

const existing = (patch: Record<string, unknown> = {}) => ({
  id: "post1",
  status: "PUBLISHED",
  address: "",
  provinceSlugs: ["ha-noi"],
  lat: null,
  lng: null,
  employer: { slug: "cong-ty-vi-du", name: "Công ty Ví Dụ" },
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.postingFindFirst.mockResolvedValue(existing());
  mocks.postingCount.mockResolvedValue(0);
  mocks.postingUpdate.mockResolvedValue({ id: "post1" });
  mocks.postingCreate.mockResolvedValue({ id: "post-new" });
  mocks.applicationCount.mockResolvedValue(0);
  mocks.employerFindUnique.mockResolvedValue(null);
  mocks.employerCreate.mockImplementation(async ({ data }: { data: { name: string } }) => ({
    id: "emp2",
    name: data.name,
  }));
  mocks.employerUpdate.mockResolvedValue({});
  mocks.employerDeleteMany.mockResolvedValue({ count: 0 });
});

describe("savePosting - tên công ty (người nhận hồ sơ) không đổi khi tin đã có hồ sơ", () => {
  it("tin đã có hồ sơ còn hiệu lực mà đổi tên công ty: từ chối, báo ở ô tên công ty, chưa ghi gì", async () => {
    mocks.applicationCount.mockResolvedValue(2);
    const err = await savePosting("u1", input({ companyName: "Công ty Khác" }), "post1", 5).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ActionError);
    expect((err as ActionError).message).toBe(
      "Tin này đã có hồ sơ ứng tuyển nên không đổi được tên công ty. Bạn đóng tin này và đăng tin mới với tên công ty khác.",
    );
    expect((err as ActionError).fieldErrors).toEqual({ companyName: COMPANY_LOCKED_MESSAGE });
    expect(mocks.employerCreate).not.toHaveBeenCalled();
    expect(mocks.postingUpdate).not.toHaveBeenCalled();
  });

  it("chỉ tính hồ sơ chưa rút (hồ sơ đã rút không còn dữ liệu nào được chia sẻ)", async () => {
    await savePosting("u1", input({ companyName: "Công ty Khác" }), "post1", 5);
    expect(mocks.applicationCount).toHaveBeenCalledWith({
      where: { postingId: "post1", status: { not: "WITHDRAWN" } },
    });
  });

  it("tin chưa có hồ sơ: đổi tên công ty được như trước", async () => {
    mocks.applicationCount.mockResolvedValue(0);
    await expect(savePosting("u1", input({ companyName: "Công ty Khác" }), "post1", 5)).resolves.toEqual({
      id: "post1",
    });
    expect(mocks.employerCreate).toHaveBeenCalled();
  });

  it("tin đã có hồ sơ nhưng giữ nguyên tên công ty: vẫn sửa các phần khác được, không cần đếm hồ sơ", async () => {
    mocks.applicationCount.mockResolvedValue(5);
    mocks.employerFindUnique.mockResolvedValue({ id: "emp1", name: "Công ty Ví Dụ", slug: "cong-ty-vi-du" });
    await expect(savePosting("u1", input({ title: "Nhân viên kinh doanh B2B" }), "post1", 5)).resolves.toEqual({
      id: "post1",
    });
    expect(mocks.applicationCount).not.toHaveBeenCalled();
    expect(mocks.postingUpdate).toHaveBeenCalled();
  });

  it("đăng tin mới không bị ảnh hưởng", async () => {
    await expect(savePosting("u1", input(), undefined, 5)).resolves.toEqual({ id: "post-new" });
    expect(mocks.applicationCount).not.toHaveBeenCalled();
  });
});

describe("savePosting - mã số thuế và tên pháp lý của doanh nghiệp (xác minh gắn với đúng thông tin đã đối chiếu)", () => {
  const accepting = (patch: Record<string, unknown> = {}) =>
    input({
      applyEmail: "",
      acceptApplications: true,
      receiverDuty: true,
      taxCode: "0312345678",
      legalName: "CÔNG TY TNHH VÍ DỤ",
      ...patch,
    });
  const employerRow = (patch: Record<string, unknown> = {}) => ({
    id: "emp1",
    name: "Công ty Ví Dụ",
    slug: "cong-ty-vi-du",
    taxCode: null,
    legalName: null,
    verifiedAt: null,
    verifyStatus: "DRAFT",
    ...patch,
  });
  const verified = (patch: Record<string, unknown> = {}) =>
    employerRow({
      taxCode: "0312345678",
      legalName: "CÔNG TY TNHH VÍ DỤ",
      verifiedAt: new Date(),
      verifyStatus: "VERIFIED",
      ...patch,
    });
  // Dữ liệu ghi khi danh tính đổi: mất xác minh; đã xác minh thì vào lại hàng chờ, trạng thái khác giữ nguyên
  const reset = (status: string) => ({
    verifiedAt: null,
    verifiedById: null,
    verifyMethod: null,
    verifyStatus: status,
  });

  it("khai lần đầu: lưu mã số thuế (đã chuẩn hoá) và tên pháp lý, doanh nghiệp chờ xác minh", async () => {
    mocks.employerFindUnique.mockResolvedValue(employerRow());
    await savePosting("u1", accepting(), "post1", 5);
    expect(mocks.employerUpdate).toHaveBeenCalledWith({
      where: { id: "emp1" },
      data: { taxCode: "0312345678", legalName: "CÔNG TY TNHH VÍ DỤ", ...reset("DRAFT") },
    });
  });

  it("mã số thuế 13 số được lưu dạng có gạch nối", async () => {
    mocks.employerFindUnique.mockResolvedValue(employerRow());
    await savePosting("u1", accepting({ taxCode: "0312345678001" }), "post1", 5);
    expect(mocks.employerUpdate.mock.calls[0]![0].data.taxCode).toBe("0312345678-001");
  });

  it("đổi mã số thuế hoặc tên pháp lý của doanh nghiệp đã xác minh: về lại 'chờ xác minh'", async () => {
    mocks.employerFindUnique.mockResolvedValue(verified());
    await savePosting("u1", accepting({ taxCode: "0100109106" }), "post1", 5);
    expect(mocks.employerUpdate).toHaveBeenLastCalledWith({
      where: { id: "emp1" },
      data: { taxCode: "0100109106", legalName: "CÔNG TY TNHH VÍ DỤ", ...reset("PENDING") },
    });
    await savePosting("u1", accepting({ legalName: "CÔNG TY CỔ PHẦN VÍ DỤ" }), "post1", 5);
    expect(mocks.employerUpdate).toHaveBeenLastCalledWith({
      where: { id: "emp1" },
      data: { taxCode: "0312345678", legalName: "CÔNG TY CỔ PHẦN VÍ DỤ", ...reset("PENDING") },
    });
  });

  it("khai lại đúng thông tin đã xác minh (kể cả thừa khoảng trắng): giữ nguyên xác minh, không ghi", async () => {
    mocks.employerFindUnique.mockResolvedValue(verified());
    await savePosting("u1", accepting({ legalName: "  CÔNG TY TNHH VÍ DỤ  " }), "post1", 5);
    expect(mocks.employerUpdate).not.toHaveBeenCalled();
  });

  it("tin không nhận hồ sơ qua sharejob.vn và không khai gì: không đụng tới xác minh đã có", async () => {
    mocks.employerFindUnique.mockResolvedValue(verified());
    await savePosting("u1", input(), "post1", 5);
    expect(mocks.employerUpdate).not.toHaveBeenCalled();
  });

  it("chỉ khai thêm tên pháp lý khác: giữ mã số thuế cũ nhưng phải xác minh lại vì thông tin đã đổi", async () => {
    mocks.employerFindUnique.mockResolvedValue(verified({ legalName: "CÔNG TY TNHH A" }));
    await savePosting("u1", input({ legalName: "CÔNG TY TNHH VÍ DỤ" }), "post1", 5);
    expect(mocks.employerUpdate).toHaveBeenCalledWith({
      where: { id: "emp1" },
      data: { taxCode: "0312345678", legalName: "CÔNG TY TNHH VÍ DỤ", ...reset("PENDING") },
    });
  });

  it("đang chờ xác minh hoặc cần bổ sung: đổi thông tin thì giữ nguyên trạng thái", async () => {
    for (const status of ["PENDING", "NEEDS_INFO", "REJECTED"]) {
      mocks.employerUpdate.mockClear();
      mocks.employerFindUnique.mockResolvedValue(employerRow({ verifyStatus: status }));
      await savePosting("u1", accepting(), "post1", 5);
      expect(mocks.employerUpdate.mock.calls[0]![0].data.verifyStatus).toBe(status);
    }
  });

  it("công ty mới tạo cùng lúc: cũng lưu được danh tính", async () => {
    mocks.employerCreate.mockResolvedValue(employerRow({ id: "emp-new", name: "Công ty Mới" }));
    await savePosting("u1", accepting({ companyName: "Công ty Mới" }), undefined, 5);
    expect(mocks.employerUpdate).toHaveBeenCalledWith({
      where: { id: "emp-new" },
      data: expect.objectContaining({ taxCode: "0312345678", verifiedAt: null }),
    });
  });
});
