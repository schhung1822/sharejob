import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Người dùng tự đăng ký một vai trò; muốn có thêm vai trò khác thì liên hệ sharejob.vn. Quản trị viên chỉ MỞ quyền thêm
 * (`User.grantedRoles`), chính người dùng xác nhận ở trang chọn vai trò - quản trị viên không thêm thay, không ghi được
 * xác nhận đủ 18 tuổi của cộng tác viên. Nhật ký chỉ có vai trò và cách xác nhận.
 */

const h = vi.hoisted(() => {
  const state = {
    role: "SUPPORT" as "OWNER" | "ADMIN" | "SUPPORT" | "VIEWER",
    adminTargets: 0,
    user: { status: "ACTIVE", grantedRoles: [] as string[], roles: [{ role: "EMPLOYER" }] } as {
      status: string;
      grantedRoles: string[];
      roles: Array<{ role: string }>;
    } | null,
  };
  const order: string[] = [];
  const db = {
    adminMember: { count: vi.fn(async () => state.adminTargets) },
    $queryRaw: vi.fn(async () => {
      order.push("lock");
      return [];
    }),
    user: {
      findUnique: vi.fn(async () => {
        order.push("read");
        return state.user;
      }),
      update: vi.fn(async () => {
        order.push("write");
        return {};
      }),
    },
    userRole: { createMany: vi.fn(), deleteMany: vi.fn() },
    consentRecord: { create: vi.fn() },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(h.db)),
  };
  return { state, db, order, audit: vi.fn(async () => undefined) };
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: h.db }));
vi.mock("@/server/audit", () => ({ audit: h.audit }));
vi.mock("@/server/auth/session", () => ({
  assertAdmin: vi.fn(async (permission: string) => {
    const { can } = await import("@/server/auth/rbac");
    const { ActionError } = await import("@/lib/action");
    if (!can(h.state.role, permission as never)) throw new ActionError("Bạn không có quyền thực hiện thao tác này.");
    return { id: "admin1", admin: { role: h.state.role } };
  }),
  assertReauth: vi.fn(),
}));
vi.mock("@/server/mcp/keys", () => ({ invalidateKeyCache: vi.fn() }));
vi.mock("@/server/privacy/erase", () => ({ EraseBlocked: class extends Error {}, scheduleErase: vi.fn() }));
vi.mock("@/server/account/role-reset", () => ({ resetRoles: vi.fn() }));

const { grantCandidateRole, revokeCandidateRoleGrant } = await import("@/server/admin/candidates");

beforeEach(() => {
  vi.clearAllMocks();
  h.order.length = 0;
  h.state.role = "SUPPORT";
  h.state.adminTargets = 0;
  h.state.user = { status: "ACTIVE", grantedRoles: [], roles: [{ role: "EMPLOYER" }] };
});

describe("grantCandidateRole", () => {
  it("chỉ ghi vai trò được mở sau khi khoá hàng người dùng, không thêm vai trò thay người dùng", async () => {
    const r = await grantCandidateRole({ userId: "u1", role: "CANDIDATE", method: "EMAIL" });
    expect(r.ok).toBe(true);
    expect(h.order).toEqual(["lock", "read", "write"]);
    expect(h.db.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { grantedRoles: ["CANDIDATE"] } });
    expect(h.db.userRole.createMany).not.toHaveBeenCalled();
    expect(h.db.consentRecord.create).not.toHaveBeenCalled();
  });

  it("nhật ký chỉ có vai trò và cách xác nhận", async () => {
    await grantCandidateRole({ userId: "u1", role: "COLLABORATOR", method: "PHONE" });
    expect(h.audit).toHaveBeenCalledWith({
      actorId: "admin1",
      action: "user.role.grant",
      targetType: "user",
      targetId: "u1",
      meta: { role: "COLLABORATOR", method: "PHONE" },
    });
  });

  it("giữ các vai trò đã mở trước đó", async () => {
    h.state.user!.grantedRoles = ["CANDIDATE"];
    expect((await grantCandidateRole({ userId: "u1", role: "COLLABORATOR", method: "OTHER" })).ok).toBe(true);
    expect(h.db.user.update).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { grantedRoles: ["CANDIDATE", "COLLABORATOR"] },
    });
  });

  it("từ chối: chưa có vai trò nào, đã có vai trò đó, đã mở rồi, tài khoản không hoạt động hoặc không tồn tại", async () => {
    const refused = async () => {
      const r = await grantCandidateRole({ userId: "u1", role: "CANDIDATE", method: "EMAIL" });
      expect(r.ok).toBe(false);
    };
    h.state.user = { status: "ACTIVE", grantedRoles: [], roles: [] };
    await refused();
    h.state.user = { status: "ACTIVE", grantedRoles: [], roles: [{ role: "CANDIDATE" }] };
    await refused();
    h.state.user = { status: "ACTIVE", grantedRoles: ["CANDIDATE"], roles: [{ role: "EMPLOYER" }] };
    await refused();
    h.state.user = { status: "LOCKED", grantedRoles: [], roles: [{ role: "EMPLOYER" }] };
    await refused();
    h.state.user = null;
    await refused();
    expect(h.db.user.update).not.toHaveBeenCalled();
    expect(h.audit).not.toHaveBeenCalled();
  });

  it("dữ liệu vào sai (vai trò lạ, thiếu cách xác nhận) bị từ chối trước khi đụng cơ sở dữ liệu", async () => {
    expect((await grantCandidateRole({ userId: "u1", role: "ADMIN", method: "EMAIL" })).ok).toBe(false);
    expect((await grantCandidateRole({ userId: "u1", role: "CANDIDATE", method: "" })).ok).toBe(false);
    expect(h.db.$transaction).not.toHaveBeenCalled();
  });

  it("cần quyền sửa ứng viên; không tự mở cho chính mình; tài khoản quản trị chỉ Chủ sở hữu đụng tới", async () => {
    h.state.role = "VIEWER";
    expect((await grantCandidateRole({ userId: "u1", role: "CANDIDATE", method: "EMAIL" })).ok).toBe(false);
    h.state.role = "SUPPORT";
    expect((await grantCandidateRole({ userId: "admin1", role: "CANDIDATE", method: "EMAIL" })).ok).toBe(false);
    h.state.adminTargets = 1;
    expect((await grantCandidateRole({ userId: "u1", role: "CANDIDATE", method: "EMAIL" })).ok).toBe(false);
    expect(h.db.$transaction).not.toHaveBeenCalled();
    h.state.role = "OWNER";
    expect((await grantCandidateRole({ userId: "u1", role: "CANDIDATE", method: "EMAIL" })).ok).toBe(true);
  });
});

describe("revokeCandidateRoleGrant", () => {
  it("bỏ đúng vai trò đang chờ xác nhận, ghi nhật ký", async () => {
    h.state.user!.grantedRoles = ["CANDIDATE", "COLLABORATOR"];
    expect((await revokeCandidateRoleGrant({ userId: "u1", role: "CANDIDATE" })).ok).toBe(true);
    expect(h.db.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { grantedRoles: ["COLLABORATOR"] } });
    expect(h.audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "user.role.grant.revoke", meta: { role: "CANDIDATE" } }),
    );
    // vai trò người dùng đã thêm rồi không bị đụng tới
    expect(h.db.userRole.deleteMany).not.toHaveBeenCalled();
  });

  it("vai trò không còn chờ (người dùng vừa xác nhận) thì báo, không ghi gì", async () => {
    expect((await revokeCandidateRoleGrant({ userId: "u1", role: "CANDIDATE" })).ok).toBe(false);
    expect(h.db.user.update).not.toHaveBeenCalled();
    expect(h.audit).not.toHaveBeenCalled();
  });
});
