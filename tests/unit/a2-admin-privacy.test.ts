import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * - Màn hình Ứng viên: chỉ chủ sở hữu (admins.manage) được khoá/xoá tài khoản quản trị viên.
 * - Xoá tài khoản: xoá phản hồi tự do, thay userId trong nhật ký kiểm toán bằng pseudonym, không gửi email xác nhận 2 lần.
 */

const h = vi.hoisted(() => {
  const state = { role: "SUPPORT" as "OWNER" | "ADMIN" | "SUPPORT", adminTargets: 0, notified: false };
  const db = {
    adminMember: {
      count: vi.fn(async () => state.adminTargets),
      findMany: vi.fn(async () => []),
    },
    user: {
      updateMany: vi.fn(async () => ({ count: 1 })),
      findUnique: vi.fn(async (): Promise<{ id: string; emailEnc: string | null; profile: null }> => ({
        id: "u1",
        emailEnc: null,
        profile: null,
      })),
      delete: vi.fn(async () => ({})),
    },
    consentRecord: { updateMany: vi.fn(async () => ({ count: 0 })) },
    dataSubjectRequest: { updateMany: vi.fn(async () => ({ count: 0 })) },
    messageLog: { findFirst: vi.fn(async () => (state.notified ? { id: "m" } : null)) },
    contentFeedback: { deleteMany: vi.fn(async () => ({ count: 2 })) },
    auditLog: { updateMany: vi.fn(async () => ({ count: 3 })) },
    mcpKey: { findMany: vi.fn(async () => []) },
    analyticsEvent: { updateMany: vi.fn(async () => ({ count: 0 })) },
  };
  const order: string[] = [];
  return {
    state,
    db,
    order,
    sendTransactional: vi.fn(async () => undefined),
    scheduleErase: vi.fn(async () => undefined),
    releaseOrphaned: vi.fn(async () => 0),
    opened: vi.fn(async (): Promise<Array<{ postingId: string }>> => []),
    notifyWithdrawn: vi.fn(async (_postingId: string) => undefined),
  };
});

vi.mock("@/lib/db", () => ({ db: h.db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/session", () => ({
  assertAdmin: vi.fn(async () => ({ id: "admin1", admin: { role: h.state.role } })),
  assertReauth: vi.fn(async () => undefined),
}));
vi.mock("@/server/audit", () => ({ audit: vi.fn(async () => undefined) }));
vi.mock("@/server/mcp/keys", () => ({ invalidateKeyCache: vi.fn(async () => undefined) }));
vi.mock("@/server/queue", () => ({ enqueue: vi.fn(), redisConnection: () => null }));
vi.mock("@/server/messaging/transactional", () => ({ sendTransactional: h.sendTransactional }));
vi.mock("@/server/jobapply/notify", () => ({
  postingsWithOpenedApplications: h.opened,
  notifyEmployerOfWithdrawal: h.notifyWithdrawn,
}));

vi.mock("@/server/collaborator/release", () => ({ releaseOrphanedApplications: h.releaseOrphaned }));

import { deleteCandidates, setCandidatesLocked } from "@/server/admin/candidates";
import { eraseUserJob } from "@/server/privacy/erase";
import { encrypt, subjectRef } from "@/lib/crypto";

beforeEach(() => {
  vi.clearAllMocks();
  h.state.adminTargets = 0;
  h.state.notified = false;
});

describe("khoá / xoá tài khoản quản trị qua màn hình Ứng viên", () => {
  it("Hỗ trợ không khoá được tài khoản quản trị viên", async () => {
    h.state.role = "SUPPORT";
    h.state.adminTargets = 1;
    const r = await setCandidatesLocked({ userIds: ["adminX"], locked: true });
    expect(r.ok).toBe(false);
    expect(h.db.user.updateMany).not.toHaveBeenCalled();
  });

  it("Quản trị không xoá được tài khoản quản trị viên khác", async () => {
    h.state.role = "ADMIN";
    h.state.adminTargets = 1;
    const r = await deleteCandidates({ userIds: ["ownerB"], code: "123456" });
    expect(r.ok).toBe(false);
  });

  it("Ứng viên thường vẫn khoá được", async () => {
    h.state.role = "SUPPORT";
    const r = await setCandidatesLocked({ userIds: ["cand1"], locked: true });
    expect(r.ok).toBe(true);
    expect(h.db.user.updateMany).toHaveBeenCalled();
  });

  it("Chủ sở hữu được thao tác với tài khoản quản trị (không cần đếm)", async () => {
    h.state.role = "OWNER";
    h.state.adminTargets = 1;
    const r = await setCandidatesLocked({ userIds: ["adminX"], locked: false });
    expect(r.ok).toBe(true);
  });
});

describe("eraseUserJob", () => {
  it("xoá phản hồi, ẩn danh nhật ký kiểm toán rồi mới xoá user", async () => {
    await eraseUserJob("u1");
    expect(h.db.contentFeedback.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
    expect(h.db.auditLog.updateMany).toHaveBeenCalledWith({
      where: { targetType: "user", targetId: "u1" },
      data: { targetType: "subject", targetId: subjectRef("u1") },
    });
    expect(h.db.user.delete).toHaveBeenCalledWith({ where: { id: "u1" } });
  });

  it("doanh nghiệp đã mở CV của người bị xoá: lấy danh sách tin TRƯỚC khi xoá, báo họ xoá bản đã tải SAU khi xoá xong", async () => {
    h.opened.mockImplementationOnce(async () => {
      h.order.push("collect");
      return [{ postingId: "p1" }, { postingId: "p2" }];
    });
    h.db.user.delete.mockImplementationOnce(async () => {
      h.order.push("delete");
      return {};
    });
    h.notifyWithdrawn.mockImplementation(async (postingId: string) => {
      h.order.push(`notify:${postingId}`);
    });
    h.order.length = 0;
    await eraseUserJob("u1");
    expect(h.opened).toHaveBeenCalledWith("u1");
    expect(h.order).toEqual(["collect", "delete", "notify:p1", "notify:p2"]);
  });

  it("không có doanh nghiệp nào đã mở CV: không báo ai", async () => {
    await eraseUserJob("u1");
    expect(h.notifyWithdrawn).not.toHaveBeenCalled();
  });

  it("gửi email xác nhận một lần; chạy lại (retry) thì không gửi lần hai", async () => {
    h.db.user.findUnique.mockResolvedValueOnce({ id: "u1", emailEnc: encrypt("an@gmail.com"), profile: null });
    await eraseUserJob("u1");
    expect(h.sendTransactional).toHaveBeenCalledTimes(1);
    h.db.user.findUnique.mockResolvedValueOnce({ id: "u1", emailEnc: encrypt("an@gmail.com"), profile: null });
    h.state.notified = true;
    await eraseUserJob("u1");
    expect(h.sendTransactional).toHaveBeenCalledTimes(1);
  });
});
