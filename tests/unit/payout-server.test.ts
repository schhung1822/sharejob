import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { encryptJson } from "@/lib/crypto";
import { payeeConsentText } from "@/lib/payout";

/** Ví và rút tiền ở máy chủ: ai làm được gì, khi nào bị từ chối, và tiền được ghi nhận đúng từng đồng. */

const USER = "ctv000000000000000001";
const WID = "wd0000000000000000001";
const DAY = 86_400_000;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

const h = vi.hoisted(() => {
  const state = {
    roles: ["COLLABORATOR"] as string[],
    adminRole: "FINANCE" as "OWNER" | "ADMIN" | "RECRUITER" | "FINANCE" | "SUPPORT" | "VIEWER",
    reauthFails: false,
    gate: "open" as "open" | "disabled" | "docs",
    requireIdentity: true,
    member: { status: "ACTIVE" } as { status: string } | null,
    payee: null as { userId: string; accountEnc: string; savedAt: Date } | null,
    identity: null as { userId: string; status?: string } | null,
    pendingCount: 0,
    placements: [] as unknown[],
    withdrawal: null as unknown,
    held: null as number | null,
    owed: 0,
  };
  const db = {
    $queryRaw: vi.fn(async () => []),
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(h.db)),
    setting: { findUnique: vi.fn(async () => null) },
    collaborator: {
      findUnique: vi.fn(async () => state.member),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    collaboratorPayee: {
      findUnique: vi.fn(async () => state.payee),
      upsert: vi.fn(async (_arg: { create: { accountEnc: string } }) => ({})),
      deleteMany: vi.fn(async () => ({ count: state.payee ? 1 : 0 })),
    },
    // Chưa đặt tiêu chí theo dõi việc: dropJobAlert không ghi gì thêm
    collaboratorJobAlert: { findUnique: vi.fn(async () => null), delete: vi.fn(async () => ({})) },
    collaboratorIdentity: {
      findUnique: vi.fn(async () => state.identity),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    placement: { findMany: vi.fn(async () => state.placements) },
    placementMilestone: {
      updateMany: vi.fn(async (arg: { where: { id?: unknown }; data: Record<string, unknown> }) => {
        const ids = (arg.where.id as { in?: string[] } | undefined)?.in;
        return { count: state.held ?? ids?.length ?? 1 };
      }),
      count: vi.fn(async () => state.owed),
    },
    withdrawal: {
      count: vi.fn(async () => state.pendingCount),
      create: vi.fn(async (_arg: { data: Record<string, unknown> }) => ({ id: WID })),
      findUnique: vi.fn(async () => state.withdrawal),
      findMany: vi.fn(async () => (state.pendingCount ? [{ id: WID }] : [])),
      updateMany: vi.fn(async (_arg: { data: Record<string, unknown> }) => ({ count: 1 })),
    },
    consentRecord: { create: vi.fn(async () => ({})), createMany: vi.fn(async () => ({})) },
    auditLog: { createMany: vi.fn(async (_arg: { data: Record<string, unknown>[] }) => ({})) },
  };
  return {
    state,
    db,
    audit: vi.fn(async (_entry: Record<string, unknown>) => undefined),
    recordConsent: vi.fn(async (..._args: unknown[]) => undefined),
    notify: vi.fn(async (..._args: unknown[]) => undefined),
    notifyStaff: vi.fn(async () => undefined),
  };
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: h.db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/audit", () => ({ audit: h.audit, requestMeta: async () => ({ ip: "203.0.113.9", userAgent: "x" }) }));
vi.mock("@/server/rate-limit", () => ({ hitRateLimit: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/server/legal", async () => {
  const { createHash: hash } = await import("node:crypto");
  return {
    hashContent: (s: string) => hash("sha256").update(s).digest("hex"),
    needsReconsent: vi.fn(async () => []),
    recordConsent: h.recordConsent,
  };
});
vi.mock("@/server/collaborator/notify", () => ({
  notifyCollaborator: h.notify,
  notifyStaffOfWithdrawal: h.notifyStaff,
}));
vi.mock("@/server/collaborator/release", () => ({ releaseOrphanedApplications: vi.fn(async () => 0) }));
vi.mock("@/server/collaborator/payout-gate", async () => {
  const { settingSchemas } = await import("@/server/settings");
  return {
    PAYOUT_CLOSED_MESSAGES: { disabled: "chưa mở", docs: "chờ văn bản", company: "chờ pháp nhân" },
    loadPayoutGate: async () => {
      const cfg = settingSchemas.payout.parse({ enabled: true, requireIdentity: h.state.requireIdentity });
      return h.state.gate === "open"
        ? { open: true, cfg, company: "Công ty A", termsVersion: "2.3.0", privacyVersion: "2.4.0" }
        : { open: false, cfg, reason: h.state.gate };
    },
  };
});
vi.mock("@/server/auth/session", async () => {
  const { can } = await import("@/server/auth/rbac");
  const { ActionError } = await import("@/lib/action");
  return {
    assertUser: vi.fn(async () => ({ id: "ctv000000000000000001", roles: h.state.roles })),
    assertAdmin: vi.fn(async (permission: Parameters<typeof can>[1]) => {
      if (!can(h.state.adminRole, permission)) throw new ActionError("Bạn không có quyền làm thao tác này.");
      return { id: "admin1", admin: { role: h.state.adminRole } };
    }),
    assertReauth: vi.fn(async () => {
      if (h.state.reauthFails) throw new ActionError("Mã xác thực không đúng.");
    }),
  };
});

import {
  cancelWithdrawalAction,
  deletePayeeAction,
  leaveProgramAction,
  requestWithdrawalAction,
  savePayeeAction,
} from "@/server/collaborator/payout";
import {
  exportPayoutBatchAction,
  payWithdrawalAction,
  rejectWithdrawalAction,
  revealPayeeAction,
} from "@/server/collaborator/payout-admin";

const ACCOUNT = { bank: "Vietcombank", number: "0123456789", holder: "NGUYEN VAN A" };
const savedPayee = () => ({ userId: USER, accountEnc: encryptJson(ACCOUNT), savedAt: new Date() });

/** Một lượt đi làm cách đây 40 ngày, mốc đầu (3 triệu) và mốc ngày 30 (3 triệu) đều đã qua và doanh nghiệp đã trả. */
function placement(over: { secondCollected?: boolean; cancelled?: boolean } = {}) {
  const now = new Date();
  const milestone = (id: string, seq: number, day: number, patch: Record<string, unknown> = {}) => ({
    id,
    placementId: "p1",
    seq,
    day,
    label: `Mốc ${seq}`,
    collectVnd: 15_000_000,
    payoutVnd: 3_000_000,
    collectedAt: now,
    paidAt: null,
    paidById: null,
    taxVnd: null,
    cancelledAt: null,
    withdrawalId: null,
    ...patch,
  });
  return {
    startDate: new Date(now.getTime() - 40 * DAY),
    milestones: [
      milestone("ms0000000000000000001", 1, 0),
      milestone("ms0000000000000000002", 2, 30, {
        collectedAt: over.secondCollected === false ? null : now,
        cancelledAt: over.cancelled ? now : null,
      }),
    ],
  };
}

const form = (patch: Record<string, unknown> = {}) => ({
  bank: "Vietcombank",
  number: "0123 456 789",
  holder: "Nguyễn Văn A",
  consent: true,
  consentHash: sha(payeeConsentText("Công ty A")),
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(h.state, {
    roles: ["COLLABORATOR"],
    adminRole: "FINANCE",
    reauthFails: false,
    gate: "open",
    requireIdentity: true,
    member: { status: "ACTIVE" },
    payee: null,
    identity: null,
    pendingCount: 0,
    placements: [],
    withdrawal: null,
    held: null,
    owed: 0,
  });
});

describe("lưu tài khoản nhận tiền", () => {
  it("lưu bản mã hoá, ghi đồng ý kèm mã băm câu đã đọc, báo email; nhật ký không có tài khoản", async () => {
    const r = await savePayeeAction(form());
    expect(r.ok).toBe(true);
    const saved = h.db.collaboratorPayee.upsert.mock.calls[0]![0].create.accountEnc;
    expect(saved).not.toContain("0123456789");
    expect(saved).not.toContain("NGUYEN");
    expect(h.recordConsent).toHaveBeenCalledWith(
      USER,
      "COLLABORATOR_PAYEE",
      true,
      { version: "2.4.0", contentHash: sha(payeeConsentText("Công ty A")) },
      expect.anything(),
      "payee",
    );
    expect(h.notify).toHaveBeenCalledWith(USER, { kind: "payee_changed" });
    expect(JSON.stringify(h.audit.mock.calls)).not.toMatch(/0123456789|NGUYEN|Vietcombank/);
  });

  it("từ chối: không có vai trò cộng tác viên, chưa đăng ký, cổng đóng, câu đồng ý cũ, ngân hàng lạ", async () => {
    h.state.roles = ["CANDIDATE"];
    expect((await savePayeeAction(form())).ok).toBe(false);
    h.state.roles = ["COLLABORATOR"];
    h.state.member = null;
    expect((await savePayeeAction(form())).ok).toBe(false);
    h.state.member = { status: "ACTIVE" };
    h.state.gate = "disabled";
    expect((await savePayeeAction(form())).ok).toBe(false);
    h.state.gate = "open";
    expect((await savePayeeAction(form({ consentHash: sha("câu cũ") }))).ok).toBe(false);
    expect((await savePayeeAction(form({ bank: "Ngân hàng Tự Đặt" }))).ok).toBe(false);
    expect((await savePayeeAction(form({ consent: false }))).ok).toBe(false);
    expect(h.db.collaboratorPayee.upsert).not.toHaveBeenCalled();
    expect(h.recordConsent).not.toHaveBeenCalled();
  });

  it("đang có yêu cầu chờ chuyển khoản thì không đổi được nơi nhận", async () => {
    h.state.pendingCount = 1;
    const r = await savePayeeAction(form());
    expect(r.ok).toBe(false);
    expect(h.db.collaboratorPayee.upsert).not.toHaveBeenCalled();
  });

  it("xoá tài khoản luôn làm được kể cả khi cổng đóng: huỷ yêu cầu chờ và ghi bản rút đồng ý", async () => {
    h.state.gate = "disabled";
    h.state.payee = savedPayee();
    h.state.pendingCount = 1;
    expect((await deletePayeeAction()).ok).toBe(true);
    expect(h.db.withdrawal.updateMany.mock.calls[0]![0].data).toMatchObject({ status: "CANCELLED" });
    expect(h.db.consentRecord.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: "COLLABORATOR_PAYEE", granted: false, refId: "payee", channel: "web" }),
    });
  });
});

describe("gửi yêu cầu rút", () => {
  const ready = () => {
    h.state.payee = savedPayee();
    h.state.identity = { userId: USER };
    h.state.placements = [placement()];
  };

  it("rút toàn bộ số khả dụng: thuế tính trên cả lần chi, giữ chỗ đúng các mốc, báo hộp thư hỗ trợ", async () => {
    ready();
    const r = await requestWithdrawalAction({ expectedVnd: 6_000_000 });
    expect(r.ok).toBe(true);
    const data = h.db.withdrawal.create.mock.calls[0]![0].data;
    // 6 triệu đạt ngưỡng 5 triệu → khấu trừ 10% (từng mốc 3 triệu thì chưa tới ngưỡng)
    expect(data).toMatchObject({
      grossVnd: 6_000_000,
      taxVnd: 600_000,
      itemCount: 2,
      payeeHint: "Vietcombank ••••6789",
    });
    const hold = h.db.placementMilestone.updateMany.mock.calls[0]![0];
    expect(hold.where).toMatchObject({ withdrawalId: null, paidAt: null, cancelledAt: null });
    expect(hold.data).toEqual({ withdrawalId: WID });
    expect(h.notifyStaff).toHaveBeenCalled();
  });

  it("chỉ gom mốc đã qua ngày VÀ doanh nghiệp đã trả", async () => {
    ready();
    h.state.placements = [placement({ secondCollected: false })];
    expect((await requestWithdrawalAction({ expectedVnd: 6_000_000 })).ok).toBe(false);
    const r = await requestWithdrawalAction({ expectedVnd: 3_000_000 });
    expect(r.ok).toBe(true);
    expect(h.db.withdrawal.create.mock.calls[0]![0].data).toMatchObject({
      grossVnd: 3_000_000,
      taxVnd: 0,
      itemCount: 1,
    });
  });

  it("từ chối khi: cổng đóng, chưa có tài khoản, chưa nhập danh tính, đang có yêu cầu chờ, tạm khoá, dưới mức tối thiểu", async () => {
    ready();
    h.state.gate = "docs";
    expect((await requestWithdrawalAction({ expectedVnd: 6_000_000 })).ok).toBe(false);
    h.state.gate = "open";
    h.state.payee = null;
    expect((await requestWithdrawalAction({ expectedVnd: 6_000_000 })).ok).toBe(false);
    h.state.payee = savedPayee();
    h.state.identity = null;
    expect((await requestWithdrawalAction({ expectedVnd: 6_000_000 })).ok).toBe(false);
    h.state.identity = { userId: USER };
    h.state.pendingCount = 1;
    expect((await requestWithdrawalAction({ expectedVnd: 6_000_000 })).ok).toBe(false);
    h.state.pendingCount = 0;
    h.state.member = { status: "SUSPENDED" };
    expect((await requestWithdrawalAction({ expectedVnd: 6_000_000 })).ok).toBe(false);
    h.state.member = { status: "ACTIVE" };
    h.state.placements = [];
    expect((await requestWithdrawalAction({ expectedVnd: 6_000_000 })).ok).toBe(false);
    expect(h.db.withdrawal.create).not.toHaveBeenCalled();
  });

  it("không bắt danh tính khi cài đặt tắt", async () => {
    ready();
    h.state.identity = null;
    h.state.requireIdentity = false;
    expect((await requestWithdrawalAction({ expectedVnd: 6_000_000 })).ok).toBe(true);
  });

  it("một mốc vừa bị xử lý ở nơi khác thì cả yêu cầu lùi lại", async () => {
    ready();
    h.state.held = 1;
    const r = await requestWithdrawalAction({ expectedVnd: 6_000_000 });
    expect(r.ok).toBe(false);
    expect(h.audit).not.toHaveBeenCalled();
  });

  it("huỷ yêu cầu của chính mình: thả các mốc ra", async () => {
    h.state.pendingCount = 1;
    expect((await cancelWithdrawalAction(WID)).ok).toBe(true);
    expect(h.db.placementMilestone.updateMany.mock.calls[0]![0].data).toEqual({ withdrawalId: null });
    h.state.pendingCount = 0;
    expect((await cancelWithdrawalAction(WID)).ok).toBe(false);
  });
});

describe("rời chương trình", () => {
  it("còn khoản chưa nhận thì chưa rời được; hết thì xoá hồ sơ chương trình và ghi bản rút đồng ý", async () => {
    h.state.owed = 2;
    expect((await leaveProgramAction({ confirm: true })).ok).toBe(false);
    expect(h.db.collaborator.deleteMany).not.toHaveBeenCalled();
    h.state.owed = 0;
    expect((await leaveProgramAction({ confirm: false })).ok).toBe(false);
    expect((await leaveProgramAction({ confirm: true })).ok).toBe(true);
    expect(h.db.collaborator.deleteMany).toHaveBeenCalled();
    expect(h.db.consentRecord.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ type: "COLLABORATOR_PROGRAM", granted: false, channel: "web" })],
    });
  });
});

describe("quản trị: xem tài khoản, ghi đã chuyển, không chi", () => {
  const pending = (over: Record<string, unknown> = {}) => {
    const p = placement();
    return {
      status: "PENDING",
      grossVnd: 6_000_000,
      taxVnd: 600_000,
      collaboratorId: USER,
      collaborator: {
        id: USER,
        status: "ACTIVE",
        collaborator: { status: "ACTIVE" },
        collaboratorIdentity: { status: "VERIFIED" },
        collaboratorPayee: { userId: USER, accountEnc: encryptJson(ACCOUNT) },
      },
      milestones: p.milestones.map((m) => ({
        ...m,
        withdrawalId: WID,
        placement: { startDate: p.startDate, milestones: p.milestones },
      })),
      ...over,
    };
  };

  it("chỉ người có quyền chi hoa hồng (Kế toán, Chủ sở hữu; người chốt đi làm thì không) và phải qua mã 2FA", async () => {
    h.state.withdrawal = pending();
    for (const role of ["ADMIN", "RECRUITER", "SUPPORT", "VIEWER"] as const) {
      h.state.adminRole = role;
      expect((await revealPayeeAction({ withdrawalId: WID, code: "123456" })).ok).toBe(false);
      expect((await payWithdrawalAction({ withdrawalId: WID, code: "123456" })).ok).toBe(false);
      expect((await rejectWithdrawalAction({ withdrawalId: WID, reason: "REVIEW" })).ok).toBe(false);
      expect((await exportPayoutBatchAction({ code: "123456" })).ok).toBe(false);
    }
    h.state.adminRole = "FINANCE";
    h.state.reauthFails = true;
    expect((await revealPayeeAction({ withdrawalId: WID, code: "000000" })).ok).toBe(false);
    expect((await payWithdrawalAction({ withdrawalId: WID, code: "000000" })).ok).toBe(false);
    expect(h.db.auditLog.createMany).not.toHaveBeenCalled();
    expect(h.db.withdrawal.updateMany).not.toHaveBeenCalled();
  });

  it("xem tài khoản: ghi nhật ký trước rồi mới trả số, số thực chuyển và nội dung chuyển khoản", async () => {
    h.state.withdrawal = pending();
    const r = await revealPayeeAction({ withdrawalId: WID, code: "123456" });
    expect(r).toMatchObject({ ok: true, data: { ...ACCOUNT, netVnd: 5_400_000 } });
    const log = h.db.auditLog.createMany.mock.calls[0]![0];
    expect(log.data).toEqual([
      { actorId: "admin1", action: "collaborator.payee.view", targetType: "user", targetId: USER, ip: "203.0.113.9" },
    ]);
  });

  it("ghi nhật ký lỗi thì không trả tài khoản", async () => {
    h.state.withdrawal = pending();
    h.db.auditLog.createMany.mockRejectedValueOnce(new Error("db down"));
    const r = await revealPayeeAction({ withdrawalId: WID, code: "123456" });
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain("0123456789");
  });

  it("ghi đã chuyển: thuế chia về từng mốc khớp tổng, báo cộng tác viên, nhật ký không có tài khoản", async () => {
    h.state.withdrawal = pending();
    const r = await payWithdrawalAction({ withdrawalId: WID, code: "123456", bankRef: "FT123" });
    expect(r.ok).toBe(true);
    expect(h.db.withdrawal.updateMany.mock.calls[0]![0].data).toMatchObject({ status: "PAID", bankRef: "FT123" });
    const paid = h.db.placementMilestone.updateMany.mock.calls.map((c) => c[0].data);
    expect(paid.map((d) => d.taxVnd)).toEqual([300_000, 300_000]);
    expect(paid.every((d) => d.paidAt instanceof Date && d.paidById === "admin1")).toBe(true);
    expect(h.notify).toHaveBeenCalledWith(USER, { kind: "withdrawal_paid" });
    expect(JSON.stringify(h.audit.mock.calls)).not.toMatch(/0123456789|NGUYEN|Vietcombank|FT123/);
  });

  it("không ghi đã chuyển khi: danh tính chưa đối chiếu, cộng tác viên tạm khoá, mất tài khoản nhận tiền, mốc không còn đủ điều kiện", async () => {
    const base = pending();
    const cases = [
      { ...base, collaborator: { ...base.collaborator, collaboratorIdentity: { status: "SUBMITTED" } } },
      { ...base, collaborator: { ...base.collaborator, collaboratorIdentity: null } },
      { ...base, collaborator: { ...base.collaborator, collaborator: { status: "SUSPENDED" } } },
      { ...base, collaborator: { ...base.collaborator, status: "DELETED" } },
      { ...base, collaborator: { ...base.collaborator, collaboratorPayee: null } },
      { ...base, milestones: base.milestones.map((m, i) => (i ? { ...m, cancelledAt: new Date() } : m)) },
      { ...base, milestones: base.milestones.slice(0, 1) },
      { ...base, status: "PAID" },
    ];
    for (const row of cases) {
      h.state.withdrawal = row;
      expect((await payWithdrawalAction({ withdrawalId: WID, code: "123456" })).ok).toBe(false);
    }
    expect(h.db.withdrawal.updateMany).not.toHaveBeenCalled();
    expect(h.db.placementMilestone.updateMany).not.toHaveBeenCalled();
  });

  it("mức khấu trừ thuế đổi sau lúc gửi yêu cầu thì không chi theo số cũ", async () => {
    h.state.withdrawal = { ...pending(), taxVnd: 0 };
    const r = await payWithdrawalAction({ withdrawalId: WID, code: "123456" });
    expect(r.ok).toBe(false);
    expect(h.db.withdrawal.updateMany).not.toHaveBeenCalled();
  });

  it("danh tính không bắt buộc thì chưa đối chiếu vẫn chi được", async () => {
    const base = pending();
    h.state.withdrawal = { ...base, collaborator: { ...base.collaborator, collaboratorIdentity: null } };
    h.state.requireIdentity = false;
    // Cài đặt đọc qua getSetting thật (DB giả trả null = mặc định bật): thay bằng bản tắt
    h.db.setting.findUnique.mockResolvedValue({ value: { enabled: true, requireIdentity: false } } as never);
    expect((await payWithdrawalAction({ withdrawalId: WID, code: "123456" })).ok).toBe(true);
    h.db.setting.findUnique.mockResolvedValue(null);
  });

  it("không chi: thả các mốc ra, lưu lý do trong danh sách cố định, báo cộng tác viên", async () => {
    h.state.withdrawal = { status: "PENDING", collaboratorId: USER };
    const r = await rejectWithdrawalAction({ withdrawalId: WID, reason: "ACCOUNT_NAME" });
    expect(r.ok).toBe(true);
    expect(h.db.withdrawal.updateMany.mock.calls[0]![0].data).toMatchObject({
      status: "REJECTED",
      rejectReason: "ACCOUNT_NAME",
    });
    expect(h.db.placementMilestone.updateMany.mock.calls[0]![0].data).toEqual({ withdrawalId: null });
    expect(h.notify).toHaveBeenCalledWith(USER, { kind: "withdrawal_rejected", reason: "ACCOUNT_NAME" });
    expect((await rejectWithdrawalAction({ withdrawalId: WID, reason: "viết tự do" })).ok).toBe(false);
  });
});
