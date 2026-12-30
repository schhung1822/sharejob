import { beforeEach, describe, expect, it, vi } from "vitest";
import { collaboratorTermsText } from "@/lib/collaborator";

/** Ghi nhận người giới thiệu và các thao tác tiền: ai được làm, khi nào bị từ chối. */

const h = vi.hoisted(() => {
  const state = {
    cookie: undefined as string | undefined,
    gateOpen: true,
    link: null as unknown,
    owner: null as { collaboratorId: string } | null,
    placed: 0,
    inviteUsable: true,
    role: "RECRUITER" as "OWNER" | "ADMIN" | "RECRUITER" | "SUPPORT" | "VIEWER",
    viewerRoles: ["COLLABORATOR"] as string[],
    referral: null as unknown,
    milestone: null as unknown,
    reauthFails: false,
    placement: null as unknown,
    /** Lượt đã nghỉ đang chờ người thay thế */
    waiting: null as unknown,
  };
  const db = {
    referralLink: { findUnique: vi.fn(async () => state.link) },
    referral: {
      findFirst: vi.fn(async () => state.owner),
      findMany: vi.fn(async () => []),
      findUnique: vi.fn(async () => state.referral),
      deleteMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async () => ({ id: "ref1" })),
    },
    candidateInvite: {
      updateMany: vi.fn(async () => ({ count: state.inviteUsable ? 1 : 0 })),
      update: vi.fn(async () => ({})),
    },
    collaborator: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 1 })),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    collaboratorPayee: { deleteMany: vi.fn(async () => ({ count: 0 })) },
    // Chưa đặt tiêu chí theo dõi việc: dropJobAlert không ghi gì thêm
    collaboratorJobAlert: { findUnique: vi.fn(async () => null), delete: vi.fn(async () => ({})) },
    collaboratorIdentity: { deleteMany: vi.fn(async () => ({ count: 1 })) },
    consentRecord: { createMany: vi.fn(async (_arg: { data: Array<Record<string, unknown>> }) => ({ count: 1 })) },
    $queryRaw: vi.fn(async () => []),
    placement: {
      count: vi.fn(async () => state.placed),
      create: vi.fn(async () => ({ id: "placement000000000001" })),
      findUnique: vi.fn(async () => state.placement),
      findFirst: vi.fn(async () => state.waiting),
      findMany: vi.fn(async () => []),
      update: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    placementMilestone: {
      findUnique: vi.fn(async () => state.milestone),
      updateMany: vi.fn(async (_arg: { data: Record<string, unknown> }) => ({ count: 1 })),
    },
    setting: { findUnique: vi.fn(async () => null) },
    jobPosting: { findUnique: vi.fn(async (): Promise<unknown> => null) },
    referralJob: {
      upsert: vi.fn(async () => ({})),
      updateMany: vi.fn(async (_arg: { where: unknown; data: unknown }) => ({ count: 1 })),
    },
    $transaction: vi.fn(async (fn: unknown) =>
      typeof fn === "function" ? (fn as (tx: unknown) => unknown)(h.db) : Promise.all(fn as Promise<unknown>[]),
    ),
  };
  return { state, db, recordConsent: vi.fn(async () => undefined), audit: vi.fn(async () => undefined) };
});

vi.mock("@/lib/db", () => ({ db: h.db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (h.state.cookie ? { value: h.state.cookie } : undefined) }),
}));
vi.mock("@/lib/crypto", () => ({
  decryptOptional: (v: string | null) => v,
  encrypt: (v: string) => `enc:${v}`,
  subjectRef: (id: string) => `ref-${id}`,
}));
vi.mock("@/server/collaborator/gate", () => ({
  loadCollaboratorGate: async () => {
    const { settingSchemas } = await import("@/server/settings");
    const cfg = settingSchemas.collaborator.parse({ enabled: h.state.gateOpen });
    return h.state.gateOpen
      ? { open: true, cfg, termsVersion: "1.8.0", privacyVersion: "1.8.0" }
      : { open: false, cfg };
  },
}));
vi.mock("@/server/legal", async () => {
  const { createHash } = await import("node:crypto");
  return {
    hashContent: (s: string) => createHash("sha256").update(s).digest("hex"),
    needsReconsent: vi.fn(async () => []),
    recordConsent: h.recordConsent,
  };
});
vi.mock("@/server/audit", () => ({ audit: h.audit }));
vi.mock("@/server/rate-limit", () => ({ hitRateLimit: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/server/auth/session", async () => {
  const { can } = await import("@/server/auth/rbac");
  const { ActionError } = await import("@/lib/action");
  return {
    assertUser: vi.fn(async () => ({ id: "ctv000000000000000001", roles: h.state.viewerRoles })),
    assertAdmin: vi.fn(async (permission: Parameters<typeof can>[1]) => {
      if (!can(h.state.role, permission)) throw new ActionError("Bạn không có quyền làm thao tác này.");
      return { id: "admin1", admin: { role: h.state.role } };
    }),
    assertReauth: vi.fn(async () => {
      if (h.state.reauthFails) throw new ActionError("Mã xác thực không đúng.");
    }),
  };
});

import { joinProgramAction } from "@/server/collaborator/actions";
import {
  confirmPlacementAction,
  dismissReplacementAction,
  markLeftAction,
  markPaidAction,
  openReferralJobAction,
  rejectCollaboratorAction,
  reviewCollaboratorAction,
} from "@/server/collaborator/admin";
import {
  attachReferral,
  parseReferralCookie,
  resolveReferrer,
  writeReferralCookie,
} from "@/server/collaborator/referral";

const CTV = "ctv000000000000000001";
const SLUG = "ke-toan-abc";
const CODE = "abcd2345";
const DAY_S = 86_400;
/** Cookie của một lần bấm link cách đây `daysAgo` ngày. */
const clicked = (daysAgo = 0) => `${SLUG}:${CODE}:${Math.floor(Date.now() / 1000) - daysAgo * DAY_S}`;

const affiliate = {
  kind: "AFFILIATE" as const,
  collaboratorId: CTV,
  linkId: "link1",
  inviteId: null,
  name: "Lan",
  pitch: null,
  review: false,
};
const headhunt = {
  ...affiliate,
  kind: "HEADHUNT" as const,
  linkId: null,
  inviteId: "invite1",
  pitch: "Nhận xét",
  review: true,
};

const link = (patch: Record<string, unknown> = {}) => ({
  id: "link1",
  collaboratorId: CTV,
  createdAt: new Date(),
  posting: {
    slug: SLUG,
    referralJob: { closedAt: null, affiliate: true },
    employer: { id: "emp1", ownerId: "owner1" },
  },
  collaborator: {
    status: "ACTIVE",
    displayNameEnc: "Lan",
    user: { status: "ACTIVE", roles: [{ role: "COLLABORATOR" }] },
  },
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(h.state, {
    cookie: clicked(),
    gateOpen: true,
    link: link(),
    owner: null,
    placed: 0,
    inviteUsable: true,
    role: "RECRUITER",
    viewerRoles: ["COLLABORATOR"],
    referral: null,
    milestone: null,
    reauthFails: false,
  });
});

describe("cookie link giới thiệu", () => {
  const now = new Date("2026-12-19T00:00:00Z");
  const at = (daysAgo: number) => now.getTime() / 1000 - daysAgo * DAY_S;

  it("bỏ mục hỏng, bấm link sau thắng link trước, tối đa 10 tin", () => {
    const raw = `a:abcd2345:${at(1)}|bad|b:xx:${at(1)}|c:abcd2345|a:zzzz9999:${at(1)}`;
    expect([...parseReferralCookie(raw, 30, now)]).toEqual([["a", { code: "abcd2345", at: at(1) }]]);
    expect(writeReferralCookie(`a:abcd2345:${at(2)}|b:efgh2345:${at(2)}`, "b", "wxyz6789", 30, now)).toBe(
      `b:wxyz6789:${at(0)}|a:abcd2345:${at(2)}`,
    );
    let value = "";
    for (let i = 0; i < 15; i++) value = writeReferralCookie(value, `tin-${i}`, "abcd2345", 30, now);
    expect(parseReferralCookie(value, 30, now).size).toBe(10);
  });

  it("bấm link của tin khác không kéo dài thời hạn ghi nhận của tin cũ", () => {
    const value = writeReferralCookie(`cu:abcd2345:${at(29)}`, "moi", "abcd2345", 30, now);
    const later = new Date(now.getTime() + 2 * DAY_S * 1000);
    expect([...parseReferralCookie(value, 30, later).keys()]).toEqual(["moi"]);
  });
});

describe("resolveReferrer", () => {
  const resolve = (applicantId: string | null = "uv1") => resolveReferrer({ slug: SLUG, applicantId });

  it("link hợp lệ trả tên người giới thiệu", async () => {
    expect(await resolve()).toEqual(affiliate);
  });

  it("tin chỉ mở kênh Tuyển hộ (tắt Chia sẻ link) thì link không ghi nhận", async () => {
    h.state.link = link({
      posting: {
        slug: SLUG,
        referralJob: { closedAt: null, affiliate: false },
        employer: { id: "emp1", ownerId: "owner1" },
      },
    });
    expect(await resolve()).toBeNull();
  });

  it("không giới thiệu lại người chính mình vừa đưa đi làm trong 12 tháng", async () => {
    h.state.placed = 1;
    expect(await resolve()).toBeNull();
  });

  it("không có cookie cho tin này hoặc chương trình đóng thì không ghi nhận", async () => {
    h.state.cookie = undefined;
    expect(await resolve()).toBeNull();
    h.state.cookie = clicked();
    h.state.gateOpen = false;
    expect(await resolve()).toBeNull();
    expect(h.db.referralLink.findUnique).not.toHaveBeenCalled();
  });

  it("tin đã đóng tuyển hộ, cộng tác viên bị khoá hoặc mất vai trò thì không ghi nhận", async () => {
    h.state.link = link({
      posting: {
        slug: SLUG,
        referralJob: { closedAt: new Date(), affiliate: true },
        employer: { id: "emp1", ownerId: "o" },
      },
    });
    expect(await resolve()).toBeNull();
    h.state.link = link({
      collaborator: { status: "SUSPENDED", displayNameEnc: "Lan", user: { status: "ACTIVE", roles: [{}] } },
    });
    expect(await resolve()).toBeNull();
    h.state.link = link({
      collaborator: { status: "ACTIVE", displayNameEnc: "Lan", user: { status: "ACTIVE", roles: [] } },
    });
    expect(await resolve()).toBeNull();
  });

  it("không tự giới thiệu mình hay công ty của mình", async () => {
    expect(await resolve(CTV)).toBeNull();
    expect(await resolve("owner1")).toBeNull();
  });

  it("ứng viên đã thuộc cộng tác viên khác với doanh nghiệp này thì không ghi nhận người mới", async () => {
    h.state.owner = { collaboratorId: "ctv-khac" };
    expect(await resolve()).toBeNull();
    h.state.owner = { collaboratorId: CTV };
    expect(await resolve()).not.toBeNull();
  });
});

describe("attachReferral", () => {
  const input = { applicationId: "app1", applicantId: "uv1", consentHash: "h", privacyVersion: "1.8.0" };

  it("không có đồng ý: chỉ bỏ bản ghi cũ", async () => {
    await attachReferral({ ...input, referrer: null });
    expect(h.db.referral.create).not.toHaveBeenCalled();
    expect(h.recordConsent).not.toHaveBeenCalled();
  });

  it("có đồng ý: ghi lượt giới thiệu và bằng chứng đồng ý", async () => {
    await attachReferral({ ...input, referrer: affiliate });
    expect(h.db.referral.create).toHaveBeenCalledWith({
      data: {
        kind: "AFFILIATE",
        review: "NONE",
        applicationId: "app1",
        collaboratorId: CTV,
        linkId: "link1",
        consentHash: "h",
        events: { create: { step: "SUBMITTED" } },
      },
      select: { id: true },
    });
    expect(h.db.candidateInvite.updateMany).not.toHaveBeenCalled();
    expect(h.recordConsent).toHaveBeenCalledWith(
      "uv1",
      "REFERRAL_SHARE",
      true,
      { version: "1.8.0", contentHash: "h" },
      expect.anything(),
      "app1",
    );
  });

  it("lời mời riêng: dùng đúng một lần, xoá biệt danh, hồ sơ vào hàng chờ duyệt", async () => {
    await attachReferral({ ...input, referrer: headhunt });
    expect(h.db.candidateInvite.updateMany).toHaveBeenCalledWith({
      where: { id: "invite1", status: "ACTIVE", expiresAt: { gt: expect.any(Date) } },
      data: { status: "USED", respondedAt: expect.any(Date), labelEnc: null },
    });
    expect(h.db.referral.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ kind: "HEADHUNT", review: "PENDING", linkId: null }) }),
    );
    expect(h.db.candidateInvite.update).toHaveBeenCalledWith({
      where: { id: "invite1" },
      data: { referralId: "ref1" },
    });
  });

  it("lời mời đã dùng, huỷ hoặc hết hạn: báo lỗi, không ghi lượt giới thiệu hay đồng ý", async () => {
    h.state.inviteUsable = false;
    await expect(attachReferral({ ...input, referrer: headhunt })).rejects.toThrow("Lời mời này");
    expect(h.db.referral.create).not.toHaveBeenCalled();
    expect(h.recordConsent).not.toHaveBeenCalled();
  });
});

describe("đăng ký chương trình", () => {
  const input = { displayName: "Lan", accept: true, termsText: collaboratorTermsText("Lan") };

  it("tài khoản không có vai trò cộng tác viên bị từ chối", async () => {
    h.state.viewerRoles = ["CANDIDATE"];
    expect((await joinProgramAction(input)).ok).toBe(false);
    expect(h.db.collaborator.create).not.toHaveBeenCalled();
  });

  it("câu đã đọc khác câu máy chủ dựng lại thì không ghi nhận", async () => {
    expect((await joinProgramAction({ ...input, termsText: collaboratorTermsText("Hoa") })).ok).toBe(false);
    expect(h.db.collaborator.create).not.toHaveBeenCalled();
  });

  it("chương trình đóng thì không đăng ký được", async () => {
    h.state.gateOpen = false;
    expect((await joinProgramAction(input)).ok).toBe(false);
  });

  it("đăng ký vào hàng chờ duyệt, tên được mã hoá", async () => {
    expect((await joinProgramAction(input)).ok).toBe(true);
    expect(h.db.collaborator.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: CTV, status: "PENDING", displayNameEnc: "enc:Lan" }),
    });
  });
});

describe("thao tác quản trị", () => {
  const MILESTONE = "milestone000000000001";
  const milestone = (collectedAt: Date | null) => {
    const row = {
      id: MILESTONE,
      seq: 1,
      day: 0,
      collectVnd: 24_000_000,
      payoutVnd: 13_500_000,
      collectedAt,
      paidAt: null,
      cancelledAt: null,
    };
    return { ...row, placement: { startDate: new Date("2026-10-01"), milestones: [row] } };
  };

  it("người chỉ xem và người chăm sóc người dùng không duyệt được cộng tác viên", async () => {
    for (const role of ["VIEWER", "SUPPORT"] as const) {
      h.state.role = role;
      expect((await reviewCollaboratorAction({ userId: CTV, decision: "approve" })).ok).toBe(false);
    }
    expect(h.db.collaborator.updateMany).not.toHaveBeenCalled();
  });

  it("từ chối chỉ xoá đăng ký đang chờ duyệt, ghi bản rút đồng ý kênh admin", async () => {
    h.state.role = "RECRUITER";
    expect((await rejectCollaboratorAction({ userId: CTV })).ok).toBe(true);
    expect(h.db.collaborator.deleteMany).toHaveBeenCalledWith({ where: { userId: CTV, status: "PENDING" } });
    const records = h.db.consentRecord.createMany.mock.calls[0][0].data;
    expect(records.map((r) => [r.type, r.granted, r.channel])).toEqual([
      ["COLLABORATOR_PROGRAM", false, "admin"],
      ["COLLABORATOR_ID", false, "admin"],
    ]);
  });

  it("đăng ký vừa được duyệt ở nơi khác thì không ghi bản rút; không đủ quyền thì không đụng gì", async () => {
    h.state.role = "RECRUITER";
    h.db.collaborator.deleteMany.mockResolvedValueOnce({ count: 0 });
    expect((await rejectCollaboratorAction({ userId: CTV })).ok).toBe(false);
    expect(h.db.consentRecord.createMany).not.toHaveBeenCalled();

    h.db.collaborator.deleteMany.mockClear();
    h.state.role = "SUPPORT";
    expect((await rejectCollaboratorAction({ userId: CTV })).ok).toBe(false);
    expect(h.db.collaborator.deleteMany).not.toHaveBeenCalled();
  });

  it("người chốt đi làm (Tuyển dụng, Quản lý vận hành) không được đánh dấu đã chi", async () => {
    h.state.milestone = milestone(new Date());
    for (const role of ["RECRUITER", "ADMIN"] as const) {
      h.state.role = role;
      expect((await markPaidAction({ milestoneId: MILESTONE, code: "123456" })).ok).toBe(false);
    }
    expect(h.db.placementMilestone.updateMany).not.toHaveBeenCalled();
  });

  it("sai mã 2 bước thì không chi", async () => {
    h.state.role = "OWNER";
    h.state.reauthFails = true;
    h.state.milestone = milestone(new Date());
    expect((await markPaidAction({ milestoneId: MILESTONE, code: "000000" })).ok).toBe(false);
    expect(h.db.placementMilestone.updateMany).not.toHaveBeenCalled();
  });

  it("doanh nghiệp chưa trả phí thì không chi, trả rồi thì chi và khấu trừ thuế", async () => {
    h.state.role = "OWNER";
    h.state.milestone = milestone(null);
    expect((await markPaidAction({ milestoneId: MILESTONE, code: "123456" })).ok).toBe(false);
    h.state.milestone = milestone(new Date("2026-10-02"));
    expect((await markPaidAction({ milestoneId: MILESTONE, code: "123456" })).ok).toBe(true);
    expect(h.db.placementMilestone.updateMany.mock.calls[0]![0].data).toMatchObject({ taxVnd: 1_350_000 });
  });

  it("tin đang có đề nghị tuyển hộ thì không mở tay được (tránh đè mức doanh nghiệp đang xem)", async () => {
    const target = { postingId: "cposting000001", plan: "pro", feeMillion: 20, agreedBy: "EMAIL" };
    for (const status of ["PENDING", "CONFIRM"]) {
      h.db.jobPosting.findUnique.mockResolvedValueOnce({
        status: "PUBLISHED",
        acceptApplications: true,
        employer: { verifiedAt: new Date() },
        referralRequest: { status },
      });
      expect(await openReferralJobAction(target)).toMatchObject({
        ok: false,
        error: expect.stringContaining("đề nghị"),
      });
    }
    expect(h.db.referralJob.upsert).not.toHaveBeenCalled();
  });

  it("phí chốt khác mức doanh nghiệp đã thoả thuận thì không chốt", async () => {
    h.state.referral = {
      collaboratorId: CTV,
      revokedAt: null,
      consentAt: new Date("2026-10-01"),
      placement: null,
      application: {
        status: "HIRED",
        postingTitle: "T",
        companyName: "C",
        posting: { referralJob: { plan: "pro", feeVnd: 30_000_000 } },
      },
    };
    const r = await confirmPlacementAction({
      referralId: "referral0000000000001",
      feeMillion: 60,
      startDate: "2026-10-05",
    });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("thoả thuận") });
    expect(h.db.placement.create).not.toHaveBeenCalled();
  });

  it("người mới nghỉ trong bảo hành: doanh nghiệp chọn thay thế thì mới đánh dấu tin", async () => {
    h.state.role = "RECRUITER";
    const left = (plan: string, replace: boolean, level = "junior") => {
      h.db.placement.update.mockClear();
      h.db.referralJob.updateMany.mockClear();
      h.state.placement = {
        id: "placement000000000001",
        plan,
        startDate: new Date("2026-10-01T00:00:00+07:00"),
        leftAt: null,
        referral: { application: { postingId: "cposting000001", posting: { level } } },
        milestones: [
          { seq: 1, day: 0 },
          { seq: 2, day: 60 },
        ],
      };
      return markLeftAction({ placementId: "placement000000000001", leftDate: "2026-10-20", replace });
    };
    h.state.waiting = { leftAt: new Date("2026-10-20") };
    expect((await left("pro", true)).ok).toBe(true);
    expect(h.db.placement.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ replacementPostingId: "cposting000001" }) }),
    );
    expect(h.db.referralJob.updateMany).toHaveBeenCalledWith({
      where: { postingId: "cposting000001" },
      data: { replacementAt: expect.any(Date) },
    });
    // Doanh nghiệp chọn dừng các đợt còn lại: chỉ huỷ mốc
    expect((await left("pro", false)).ok).toBe(true);
    expect(h.db.referralJob.updateMany).not.toHaveBeenCalled();
    // Lao động phổ thông và thực tập sinh không có người thay thế
    expect((await left("worker", true)).ok).toBe(false);
    expect((await left("early", true, "intern")).ok).toBe(false);
    expect(h.db.placement.update).not.toHaveBeenCalled();
  });

  it("doanh nghiệp không cần thay thế: chỉ bỏ dấu của tin khi không còn lượt nào chờ", async () => {
    const target = "placement000000000001";
    h.state.placement = { replacementPostingId: "cposting000001" };
    h.state.role = "VIEWER";
    expect((await dismissReplacementAction(target)).ok).toBe(false);
    expect(h.db.referralJob.updateMany).not.toHaveBeenCalled();
    h.state.role = "RECRUITER";
    const other = new Date("2026-11-02");
    for (const [waiting, replacementAt] of [
      [{ leftAt: other }, other],
      [null, null],
    ] as const) {
      h.state.waiting = waiting;
      expect((await dismissReplacementAction(target)).ok).toBe(true);
      expect(h.db.referralJob.updateMany).toHaveBeenLastCalledWith({
        where: { postingId: "cposting000001" },
        data: { replacementAt },
      });
    }
    h.state.placement = { replacementPostingId: null };
    expect((await dismissReplacementAction(target)).ok).toBe(false);
  });

  it("chốt người thay thế: phí bằng các đợt đã huỷ của người nghỉ, không nhận mức phí tự nhập", async () => {
    h.state.role = "RECRUITER";
    h.state.referral = {
      collaboratorId: CTV,
      kind: "HEADHUNT",
      revokedAt: null,
      consentAt: new Date("2026-10-01"),
      placement: null,
      application: {
        status: "HIRED",
        applicantId: "uv1",
        postingTitle: "T",
        companyName: "C",
        postingId: "cposting000001",
        posting: { referralJob: { plan: "pro", feeVnd: 30_000_000 } },
      },
    };
    const m = (collectVnd: number, cancelled: boolean) => ({
      collectVnd,
      collectedAt: null,
      cancelledAt: cancelled ? new Date() : null,
    });
    const confirm = () =>
      confirmPlacementAction({
        referralId: "referral0000000000001",
        replacesId: "placement000000000001",
        feeMillion: 99,
        startDate: "2026-10-05",
      });
    h.state.waiting = null;
    expect((await confirm()).ok).toBe(false);
    expect(h.db.placement.create).not.toHaveBeenCalled();
    h.state.waiting = { leftAt: null, milestones: [m(12_000_000, false), m(9_000_000, true), m(9_000_000, true)] };
    expect(await confirm()).toMatchObject({ ok: true });
    expect(h.db.placement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ feeVnd: 18_000_000, replacesId: "placement000000000001" }),
      }),
    );
  });

  it("doanh nghiệp chưa đánh dấu nhận việc thì không chốt được", async () => {
    h.state.referral = {
      collaboratorId: CTV,
      revokedAt: null,
      consentAt: new Date("2026-10-01"),
      placement: null,
      application: {
        status: "OFFERED",
        postingTitle: "T",
        companyName: "C",
        posting: { referralJob: { plan: "pro" } },
      },
    };
    const r = await confirmPlacementAction({
      referralId: "referral0000000000001",
      feeMillion: 60,
      startDate: "2026-10-05",
    });
    expect(r.ok).toBe(false);
    expect(h.db.placement.create).not.toHaveBeenCalled();
  });
});
