import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Mỗi tài khoản một vai trò: quản trị viên "cho phép đổi vai trò" bằng cách GỠ vai trò hiện có, người dùng tự chọn lại.
 * - Không gỡ khi còn tin đang chờ duyệt / hiển thị hoặc hồ sơ ứng tuyển chưa rút.
 * - Doanh nghiệp chưa có tin bị xoá (kèm bản rút cam kết kênh "admin"), còn lại thì mất xác minh.
 * - Quản trị viên không chọn thay vai trò mới; nhật ký chỉ ghi vai trò đã gỡ và cách xác nhận.
 */

const h = vi.hoisted(() => {
  const state = {
    role: "SUPPORT" as "OWNER" | "ADMIN" | "SUPPORT",
    adminTargets: 0,
    roles: [] as string[],
    livePostings: 0,
    openApplications: 0,
    unpaidCommissions: 0,
    programRows: 0,
    /** Hồ sơ còn tin tuyển dụng nhưng vẫn giữ dữ liệu CCCD (số, mã băm hay dấu vết) - phải ghi bản rút đồng ý */
    withIdEmployers: [] as Array<{ id: string }>,
    companyPages: [] as Array<{ employerId: string; submittedAt: Date | null }>,
    emptyEmployers: [] as Array<{
      id: string;
      submittedAt: Date | null;
      idSubmittedAt?: Date | null;
      idCheckedAt?: Date | null;
    }>,
  };
  const order: string[] = [];
  const track = <T>(name: string, value: T) =>
    vi.fn(async () => {
      order.push(name);
      return value;
    });
  const db = {
    adminMember: { count: vi.fn(async () => state.adminTargets) },
    user: { update: track("user.update", {}) },
    userRole: {
      findMany: vi.fn(async () => state.roles.map((role) => ({ role }))),
      deleteMany: track("userRole.deleteMany", { count: 1 }),
    },
    jobPosting: { count: vi.fn(async () => state.livePostings) },
    jobApplication: { count: vi.fn(async () => state.openApplications) },
    employer: {
      // Truy vấn hồ sơ chưa có tin (`postings: { none }`) khác truy vấn hồ sơ còn giữ dữ liệu CCCD
      findMany: vi.fn(async (arg?: { where?: { postings?: unknown } }) =>
        arg?.where?.postings ? state.emptyEmployers : state.withIdEmployers,
      ),
      delete: track("employer.delete", {}),
      updateMany: track("employer.updateMany", { count: 1 }),
    },
    consentRecord: { create: track("consentRecord.create", {}) },
    collaboratorIdentity: { deleteMany: track("collaboratorIdentity.deleteMany", { count: 1 }) },
    // Chưa lưu tài khoản nhận tiền: removePayee không ghi gì thêm
    collaboratorPayee: { deleteMany: track("collaboratorPayee.deleteMany", { count: 0 }) },
    // Chưa đặt tiêu chí theo dõi việc: dropJobAlert không ghi gì thêm
    collaboratorJobAlert: { findUnique: vi.fn(async () => null), delete: vi.fn(async () => ({})) },
    // Chưa tham gia kho ứng viên: dropTalentPool không ghi gì thêm
    talentPoolEntry: { findUnique: vi.fn(async () => null), delete: vi.fn(async () => ({})) },
    companyProfile: {
      findMany: vi.fn(async () => state.companyPages),
      deleteMany: track("companyProfile.deleteMany", { count: 1 }),
    },
    savedJob: { deleteMany: track("savedJob.deleteMany", { count: 2 }) },
    placementMilestone: { count: vi.fn(async () => state.unpaidCommissions) },
    collaborator: { deleteMany: vi.fn(async () => ({ count: state.programRows })) },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(h.db)),
  };
  return { state, db, order, audit: vi.fn(async () => undefined) };
});

vi.mock("@/lib/db", () => ({ db: h.db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/crypto", () => ({ decryptOptional: vi.fn(), subjectRef: (id: string) => `ref-${id}` }));
vi.mock("@/server/auth/session", () => ({
  assertAdmin: vi.fn(async () => ({ id: "admin1", admin: { role: h.state.role } })),
  assertReauth: vi.fn(async () => undefined),
}));
vi.mock("@/server/audit", () => ({ audit: h.audit }));
vi.mock("@/server/mcp/keys", () => ({ invalidateKeyCache: vi.fn(async () => undefined) }));
vi.mock("@/server/queue", () => ({ enqueue: vi.fn(), redisConnection: () => null }));
vi.mock("@/server/privacy/erase", () => ({ EraseBlocked: class extends Error {}, scheduleErase: vi.fn() }));
vi.mock("@/server/collaborator/release", () => ({ releaseOrphanedApplications: vi.fn(async () => 0) }));
vi.mock("@/server/candidates/filter", () => ({
  buildCandidateWhere: vi.fn(),
  candidateFilterSchema: { parse: vi.fn() },
  hasInterestFilter: vi.fn(),
}));

import { checkRoleReset } from "@/server/account/role-reset";
import { resetCandidateRoles } from "@/server/admin/candidates";

beforeEach(() => {
  vi.clearAllMocks();
  h.order.length = 0;
  h.state.role = "SUPPORT";
  h.state.adminTargets = 0;
  h.state.roles = ["CANDIDATE"];
  h.state.livePostings = 0;
  h.state.openApplications = 0;
  h.state.unpaidCommissions = 0;
  h.state.programRows = 0;
  h.state.emptyEmployers = [];
  h.state.companyPages = [];
  h.state.withIdEmployers = [];
});

describe("checkRoleReset", () => {
  it("không có gì vướng thì gỡ được", async () => {
    expect(await checkRoleReset("u1")).toEqual({ roles: ["CANDIDATE"], blockers: [] });
  });

  it("ứng viên còn hồ sơ ứng tuyển chưa rút thì chưa gỡ (rút hồ sơ làm ở khu ứng viên)", async () => {
    h.state.openApplications = 2;
    const r = await checkRoleReset("u1");
    expect(r.blockers).toHaveLength(1);
    expect(r.blockers[0]).toContain("2 hồ sơ ứng tuyển chưa rút");
    expect(h.db.jobApplication.count).toHaveBeenCalledWith({
      where: { applicantId: "u1", status: { not: "WITHDRAWN" } },
    });
  });

  it("doanh nghiệp còn tin đang chờ duyệt hoặc hiển thị thì chưa gỡ; tin đã đóng thì không vướng", async () => {
    h.state.roles = ["EMPLOYER"];
    h.state.livePostings = 3;
    const r = await checkRoleReset("u1");
    expect(r.blockers[0]).toContain("3 tin đang chờ duyệt hoặc đang hiển thị");
    expect(h.db.jobPosting.count).toHaveBeenCalledWith({
      where: { employer: { ownerId: "u1" }, status: { in: ["PENDING", "PUBLISHED"] } },
    });
    // chỉ vai trò doanh nghiệp mới xét tin, chỉ vai trò ứng viên mới xét hồ sơ ứng tuyển
    expect(h.db.jobApplication.count).not.toHaveBeenCalled();
  });

  it("cộng tác viên không vướng điều kiện nào", async () => {
    h.state.roles = ["COLLABORATOR"];
    h.state.livePostings = 9;
    h.state.openApplications = 9;
    expect((await checkRoleReset("u1")).blockers).toEqual([]);
  });

  it("cộng tác viên còn hoa hồng chưa chi thì chưa gỡ", async () => {
    h.state.roles = ["COLLABORATOR"];
    h.state.unpaidCommissions = 2;
    expect((await checkRoleReset("u1")).blockers).toHaveLength(1);
    expect(h.db.placementMilestone.count).toHaveBeenCalledWith({
      where: { placement: { collaboratorId: "u1" }, paidAt: null, cancelledAt: null, payoutVnd: { gt: 0 } },
    });
  });
});

describe("resetCandidateRoles", () => {
  it("gỡ vai trò, ghi nhật ký chỉ có vai trò đã gỡ và cách xác nhận", async () => {
    const r = await resetCandidateRoles({ userId: "u1", method: "EMAIL" });
    expect(r).toMatchObject({ ok: true, data: { removed: ["CANDIDATE"] } });
    expect(h.db.userRole.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
    // vai trò đã mở thêm mà chưa xác nhận cũng bỏ: người dùng chọn lại từ đầu
    expect(h.db.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { grantedRoles: [] } });
    // việc đã lưu chỉ dùng ở khu ứng viên: gỡ vai trò thì xoá luôn
    expect(h.db.savedJob.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
    // khoá hàng người dùng và bỏ khu đang dùng trước khi đếm điều kiện
    expect(h.db.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { activeRole: null } });
    expect(h.order.indexOf("user.update")).toBeLessThan(h.order.indexOf("userRole.deleteMany"));
    expect(h.audit).toHaveBeenCalledWith({
      actorId: "admin1",
      action: "user.role.reset",
      targetType: "user",
      targetId: "u1",
      meta: { removed: ["CANDIDATE"], method: "EMAIL" },
    });
  });

  it("không có ô chữ tự do: cách xác nhận phải thuộc danh sách, không cho vai trò mới", async () => {
    expect((await resetCandidateRoles({ userId: "u1", method: "tuỳ ý" })).ok).toBe(false);
    expect((await resetCandidateRoles({ userId: "u1", method: "EMAIL", role: "COLLABORATOR" } as never)).ok).toBe(true);
    // tham số thừa bị bỏ qua: không có đường nào để quản trị viên đặt vai trò mới
    expect(h.db.userRole.deleteMany).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(h.audit.mock.calls)).not.toContain("COLLABORATOR");
  });

  it("còn lý do vướng thì không gỡ gì và không ghi nhật ký", async () => {
    h.state.openApplications = 1;
    const r = await resetCandidateRoles({ userId: "u1", method: "PHONE" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("hồ sơ ứng tuyển chưa rút");
    expect(h.db.userRole.deleteMany).not.toHaveBeenCalled();
    expect(h.audit).not.toHaveBeenCalled();
  });

  it("tài khoản chưa có vai trò nào thì báo, không ghi nhật ký", async () => {
    h.state.roles = [];
    const r = await resetCandidateRoles({ userId: "u1", method: "EMAIL" });
    expect(r.ok).toBe(false);
    expect(h.db.userRole.deleteMany).not.toHaveBeenCalled();
    expect(h.audit).not.toHaveBeenCalled();
  });

  it("trang giới thiệu công ty bị xoá, chỉ trang từng gửi duyệt mới ghi bản rút đồng ý", async () => {
    h.state.roles = ["EMPLOYER"];
    h.state.companyPages = [
      { employerId: "e1", submittedAt: new Date("2026-12-20T00:00:00Z") },
      { employerId: "e2", submittedAt: null },
    ];
    expect((await resetCandidateRoles({ userId: "u1", method: "EMAIL" })).ok).toBe(true);
    expect(h.db.companyProfile.deleteMany).toHaveBeenCalledWith({ where: { employer: { ownerId: "u1" } } });
    expect(h.db.consentRecord.create).toHaveBeenCalledTimes(1);
    expect(h.db.consentRecord.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: "COMPANY_PAGE_PUBLIC", granted: false, refId: "e1", channel: "admin" }),
    });
  });

  it("doanh nghiệp: hồ sơ chưa có tin bị xoá kèm bản rút cam kết kênh admin, hồ sơ còn tin cũ mất xác minh", async () => {
    h.state.roles = ["EMPLOYER"];
    h.state.emptyEmployers = [
      { id: "e1", submittedAt: new Date("2026-12-01T00:00:00Z") },
      { id: "e2", submittedAt: null },
    ];
    const r = await resetCandidateRoles({ userId: "u1", method: "EMAIL" });
    expect(r.ok).toBe(true);
    expect(h.db.employer.delete).toHaveBeenCalledTimes(2);
    // chỉ hồ sơ đã từng gửi xác minh mới có cam kết để rút
    expect(h.db.consentRecord.create).toHaveBeenCalledTimes(1);
    expect(h.db.consentRecord.create).toHaveBeenCalledWith({
      data: {
        userId: "u1",
        subjectRef: "ref-u1",
        type: "EMPLOYER_COMMITMENT",
        granted: false,
        refId: "e1",
        channel: "admin",
      },
    });
    // không mượn IP / trình duyệt của quản trị viên làm bằng chứng của người dùng
    expect(JSON.stringify(h.db.consentRecord.create.mock.calls)).not.toMatch(/"ip"|userAgent/);
    expect(h.db.employer.updateMany).toHaveBeenCalledWith({
      where: { ownerId: "u1" },
      // số CCCD của chủ hộ (nếu còn chờ xử lý) cũng xoá: người này không còn là doanh nghiệp để được đối chiếu
      data: {
        verifyStatus: "DRAFT",
        verifiedAt: null,
        verifiedById: null,
        verifyMethod: null,
        reviewedAt: null,
        idNumberEnc: null,
        idHash: null,
        idSubmittedAt: null,
        idCheckedAt: null,
        idExpiresAt: null,
      },
    });
  });

  it("doanh nghiệp còn tin mà vẫn giữ dữ liệu CCCD: mỗi hồ sơ có dữ liệu được ghi một bản rút đồng ý (kênh admin)", async () => {
    h.state.roles = ["EMPLOYER"];
    h.state.withIdEmployers = [{ id: "e7" }, { id: "e8" }];
    expect((await resetCandidateRoles({ userId: "u1", method: "EMAIL" })).ok).toBe(true);
    expect(h.db.consentRecord.create).toHaveBeenCalledTimes(2);
    for (const id of ["e7", "e8"])
      expect(h.db.consentRecord.create).toHaveBeenCalledWith({
        data: { userId: "u1", subjectRef: "ref-u1", type: "HOUSEHOLD_ID", granted: false, refId: id, channel: "admin" },
      });
    // truy vấn chỉ lấy hồ sơ còn dữ liệu CCCD của đúng người này
    const arg = h.db.employer.findMany.mock.calls.find(
      (c) => !(c[0] as { where: { postings?: unknown } }).where.postings,
    )![0] as {
      where: { ownerId: string };
    };
    expect(arg.where.ownerId).toBe("u1");
  });

  it("doanh nghiệp là hộ kinh doanh có số CCCD: hồ sơ bị xoá kèm bản rút đồng ý riêng cho số CCCD (kênh admin)", async () => {
    h.state.roles = ["EMPLOYER"];
    h.state.emptyEmployers = [{ id: "e1", submittedAt: null, idSubmittedAt: new Date("2026-12-10T00:00:00Z") }];
    expect((await resetCandidateRoles({ userId: "u1", method: "EMAIL" })).ok).toBe(true);
    expect(h.db.consentRecord.create).toHaveBeenCalledTimes(1);
    expect(h.db.consentRecord.create).toHaveBeenCalledWith({
      data: { userId: "u1", subjectRef: "ref-u1", type: "HOUSEHOLD_ID", granted: false, refId: "e1", channel: "admin" },
    });
  });

  it("cộng tác viên: gỡ vai trò thì xoá luôn họ tên và số CCCD đã nhập, ghi bản rút đồng ý (kênh admin)", async () => {
    h.state.roles = ["COLLABORATOR"];
    expect((await resetCandidateRoles({ userId: "u1", method: "EMAIL" })).ok).toBe(true);
    // gỡ vai trò thì xoá đăng ký chương trình cộng tác viên (link và lượt giới thiệu đi theo)
    expect(h.db.collaborator.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
    expect(h.db.collaboratorIdentity.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
    expect(h.db.consentRecord.create).toHaveBeenCalledWith({
      data: {
        userId: "u1",
        subjectRef: "ref-u1",
        type: "COLLABORATOR_ID",
        granted: false,
        refId: "collaborator",
        channel: "admin",
      },
    });
    // nhật ký vẫn không có thông tin gì về danh tính
    expect(JSON.stringify(h.audit.mock.calls)).not.toMatch(/CCCD|idNumber|fullName/);
  });

  it("cộng tác viên chưa nhập danh tính: không ghi bản rút đồng ý thừa", async () => {
    h.state.roles = ["COLLABORATOR"];
    h.db.collaboratorIdentity.deleteMany.mockResolvedValueOnce({ count: 0 });
    expect((await resetCandidateRoles({ userId: "u1", method: "EMAIL" })).ok).toBe(true);
    expect(h.db.consentRecord.create).not.toHaveBeenCalled();
  });

  it("quản trị viên tự gỡ vai trò của chính mình thì bị từ chối", async () => {
    const r = await resetCandidateRoles({ userId: "admin1", method: "EMAIL" });
    expect(r.ok).toBe(false);
    expect(h.db.userRole.deleteMany).not.toHaveBeenCalled();
  });

  it("Hỗ trợ không gỡ được vai trò của tài khoản quản trị viên", async () => {
    h.state.adminTargets = 1;
    const r = await resetCandidateRoles({ userId: "adminX", method: "EMAIL" });
    expect(r.ok).toBe(false);
    expect(h.db.userRole.deleteMany).not.toHaveBeenCalled();
  });
});
