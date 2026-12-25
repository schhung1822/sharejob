import { beforeEach, describe, expect, it, vi } from "vitest";

/** Kênh Tuyển hộ phía máy chủ: ai được mời, lời mời nào còn dùng được, duyệt hồ sơ, nộp trực tiếp. */

const h = vi.hoisted(() => {
  const state = {
    gateOpen: true,
    roles: ["COLLABORATOR"] as string[],
    adminRole: "ADMIN" as "OWNER" | "ADMIN" | "SUPPORT" | "VIEWER",
    member: { status: "ACTIVE" } as { status: string } | null,
    tier: "DONG",
    posting: null as unknown,
    invite: null as unknown,
    load: 0,
    owner: null as { collaboratorId: string } | null,
    referral: null as unknown,
    reviewed: 1,
    held: null as unknown,
    released: 1,
    orphans: [] as { id: string }[],
    mustReconsent: [] as string[],
    expired: null as unknown,
    erased: 1,
    openJobs: 1,
    savedCount: 0,
  };
  const db = {
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(h.db)),
    $queryRaw: vi.fn(async () => []),
    collaborator: { findUnique: vi.fn(async () => state.member) },
    jobPosting: { findUnique: vi.fn(async () => state.posting) },
    headhuntClaim: { upsert: vi.fn(async () => ({})) },
    referralJob: { count: vi.fn(async () => state.openJobs) },
    headhuntSave: {
      count: vi.fn(async () => state.savedCount),
      upsert: vi.fn(async () => ({})),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    candidateInvite: {
      count: vi.fn(async () => state.load),
      create: vi.fn(async (_arg: { data: Record<string, unknown> }) => ({})),
      findUnique: vi.fn(async () => state.invite),
      updateMany: vi.fn(async (_arg: { data: Record<string, unknown> }) => ({ count: 1 })),
      findFirst: vi.fn(async () => state.expired),
      deleteMany: vi.fn(async (_arg: { where: Record<string, unknown> }) => ({ count: state.erased })),
    },
    placement: { count: vi.fn(async () => 0) },
    referral: {
      count: vi.fn(async () => 0),
      findFirst: vi.fn(async () => state.owner),
      findUnique: vi.fn(async () => state.referral),
      updateMany: vi.fn(async () => ({ count: state.reviewed })),
    },
    referralEvent: { create: vi.fn(async () => ({})), deleteMany: vi.fn(async () => ({ count: 1 })) },
    jobApplication: {
      findFirst: vi.fn(async () => state.held),
      findUnique: vi.fn(async () => ({ postingId: "posting00000001" })),
      findMany: vi.fn(async (_arg: { where: Record<string, unknown> }) => state.orphans),
      updateMany: vi.fn(async (_arg: { data: Record<string, unknown> }) => ({ count: state.released })),
    },
  };
  return {
    state,
    db,
    audit: vi.fn(async (_entry: Record<string, unknown>) => undefined),
    recordConsent: vi.fn(async () => undefined),
    notifyEmployer: vi.fn(async () => undefined),
    notForwarded: vi.fn(async () => undefined),
    notifyCollaborator: vi.fn(async () => undefined),
    hit: vi.fn(async () => ({ ok: true })),
  };
});

vi.mock("@/lib/db", () => ({ db: h.db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/lib/crypto", () => ({
  decryptOptional: (v: string | null) => v,
  encrypt: (v: string) => `enc:${v}`,
  hmac: (v: string) => `hmac:${v}`,
  subjectRef: (v: string) => v,
}));
vi.mock("@/server/audit", () => ({ audit: h.audit }));
vi.mock("@/server/rate-limit", () => ({ hitRateLimit: h.hit }));
vi.mock("@/server/mcp/url", () => ({ appBaseUrl: async () => "https://vidu.test" }));
vi.mock("@/server/legal", () => ({
  getPublishedDoc: async () => ({ version: "2.6.0" }),
  recordConsent: h.recordConsent,
  hashContent: (v: string) => `sha:${v}`,
  needsReconsent: async () => h.state.mustReconsent,
}));
vi.mock("@/server/settings", async (original) => {
  const { settingSchemas } = await original<typeof import("@/server/settings")>();
  return { settingSchemas, getSetting: async (k: keyof typeof settingSchemas) => settingSchemas[k].parse({}) };
});
vi.mock("@/server/jobapply/notify", () => ({
  notifyEmployerOfApplication: h.notifyEmployer,
  notifyApplicantNotForwarded: h.notForwarded,
}));
vi.mock("@/server/collaborator/notify", () => ({
  notifyCollaborator: h.notifyCollaborator,
  notifyProgress: vi.fn(async () => undefined),
}));
vi.mock("@/server/collaborator/data", () => ({ loadRank: async () => ({ tier: h.state.tier }) }));
vi.mock("@/server/collaborator/headhunt-gate", async () => {
  const { settingSchemas } = await import("@/server/settings");
  const cfg = settingSchemas.headhunt.parse({ enabled: true });
  return {
    loadHeadhuntGate: async () =>
      h.state.gateOpen
        ? {
            open: true,
            cfg,
            program: settingSchemas.collaborator.parse({}),
            termsVersion: "2.5.0",
            privacyVersion: "2.6.0",
          }
        : { open: false, cfg },
  };
});
vi.mock("@/server/auth/session", async () => {
  const { can } = await import("@/server/auth/rbac");
  const { ActionError } = await import("@/lib/action");
  return {
    assertUser: vi.fn(async () => ({ id: "ctv000000000000000001", roles: h.state.roles })),
    assertAdmin: vi.fn(async (permission: Parameters<typeof can>[1]) => {
      if (!can(h.state.adminRole, permission)) throw new ActionError("Bạn không có quyền.");
      return { id: "admin1", admin: { role: h.state.adminRole } };
    }),
  };
});

import { INVITE_PLEDGE } from "@/lib/headhunt";
import {
  applyDirectlyAction,
  createInviteAction,
  declineInviteAction,
  renewInviteAction,
  setHeadhuntSavedAction,
} from "@/server/collaborator/headhunt-actions";
import { eraseInviteAction, reviewReferralAction } from "@/server/collaborator/headhunt-admin";
import { dropInvite, resolveInvite } from "@/server/collaborator/invite";
import { releaseOrphanedApplications } from "@/server/collaborator/release";

const CTV = "ctv000000000000000001";
const POSTING = "posting00000001";
const CODE = "abcdefgh23456789";
const PITCH =
  "Đã làm kế toán tổng hợp 4 năm ở công ty sản xuất, tự lập báo cáo tài chính và quyết toán thuế, muốn lên trưởng nhóm.";
const input = { postingId: POSTING, label: "Bạn lớp cũ", pitch: PITCH, talked: true };
const HOUR = 3_600_000;

const posting = (job: Record<string, unknown> = {}, claims: unknown[] = []) => ({
  status: "PUBLISHED",
  deadline: null,
  employer: { ownerId: "owner1" },
  referralJob: { plan: "early", openedAt: new Date(Date.now() - HOUR), closedAt: null, headhunt: true, ...job },
  headhuntClaims: claims,
});
const invite = (patch: Record<string, unknown> = {}, employer: Record<string, unknown> = {}) => ({
  id: "invite1",
  collaboratorId: CTV,
  pitchEnc: PITCH,
  status: "ACTIVE",
  expiresAt: new Date(Date.now() + HOUR),
  posting: {
    slug: "ke-toan",
    title: "Kế toán",
    status: "PUBLISHED",
    deadline: null,
    salaryMin: null,
    salaryMax: null,
    provinceSlugs: [],
    referralJob: { closedAt: null, headhunt: true },
    employer: { id: "emp1", ownerId: "owner1", name: "Công ty A", managed: false, ...employer },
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
    gateOpen: true,
    roles: ["COLLABORATOR"],
    adminRole: "ADMIN",
    member: { status: "ACTIVE" },
    tier: "DONG",
    posting: posting(),
    invite: invite(),
    load: 0,
    owner: null,
    referral: {
      collaboratorId: CTV,
      applicationId: "application0001",
      application: { applicantId: "uv1", postingTitle: "Kế toán", companyName: "Công ty A" },
    },
    reviewed: 1,
    held: { referral: { revokedAt: null, consentHash: "h" } },
    released: 1,
    orphans: [],
    mustReconsent: [],
    expired: null,
    erased: 1,
  });
});

describe("createInviteAction", () => {
  it("lưu biệt danh và nhận xét đã mã hoá, trả link; nhật ký không có nội dung", async () => {
    const res = await createInviteAction(input);
    expect(res.ok).toBe(true);
    const { data } = h.db.candidateInvite.create.mock.calls[0]![0];
    expect(data).toMatchObject({ collaboratorId: CTV, labelEnc: "enc:Bạn lớp cũ", pitchEnc: `enc:${PITCH}` });
    expect(data.code).toMatch(/^[a-z0-9]{16}$/);
    expect(data).toMatchObject({ pledgeHash: `sha:${INVITE_PLEDGE}`, termsVersion: "2.5.0" });
    expect(JSON.stringify(h.audit.mock.calls)).not.toMatch(/Bạn lớp cũ|kế toán tổng hợp/);
    expect(JSON.stringify(h.audit.mock.calls)).not.toContain(String(data.code));
  });

  it("kênh đóng, chưa được duyệt hoặc không phải cộng tác viên thì từ chối", async () => {
    h.state.gateOpen = false;
    expect((await createInviteAction(input)).ok).toBe(false);
    h.state.gateOpen = true;
    h.state.member = { status: "PENDING" };
    expect((await createInviteAction(input)).ok).toBe(false);
    h.state.member = { status: "ACTIVE" };
    h.state.roles = ["CANDIDATE"];
    expect((await createInviteAction(input)).ok).toBe(false);
    expect(h.db.candidateInvite.create).not.toHaveBeenCalled();
  });

  it("có văn bản mới chưa đồng ý thì phải đồng ý lại trước khi mời", async () => {
    h.state.mustReconsent = ["TERMS"];
    expect((await createInviteAction(input)).ok).toBe(false);
    expect(h.db.candidateInvite.create).not.toHaveBeenCalled();
  });

  it("chưa tới giờ mở cho hạng thì từ chối; được mời đích danh thì làm được ngay", async () => {
    h.state.posting = posting({ plan: "pro" });
    expect((await createInviteAction(input)).ok).toBe(false);
    h.state.posting = posting({ plan: "pro" }, [{ source: "INVITED" }]);
    expect((await createInviteAction(input)).ok).toBe(true);
  });

  it("chạm trần lời mời + hồ sơ đang chờ của hạng thì từ chối", async () => {
    h.state.load = 3;
    expect((await createInviteAction(input)).ok).toBe(false);
    h.state.tier = "BAC";
    expect((await createInviteAction(input)).ok).toBe(true);
  });

  it("việc đã đóng, tắt kênh Tuyển hộ hoặc là tin của chính mình thì từ chối", async () => {
    for (const p of [
      posting({ closedAt: new Date() }),
      posting({ headhunt: false }),
      { ...posting(), employer: { ownerId: CTV } },
    ]) {
      h.state.posting = p;
      expect((await createInviteAction(input)).ok).toBe(false);
    }
  });
});

describe("mời lại và xoá lời mời", () => {
  const DAY = 24 * HOUR;
  const expired = (daysAgo: number) => ({
    id: "invite00000001",
    postingId: POSTING,
    status: "ACTIVE",
    expiresAt: new Date(Date.now() - HOUR),
    createdAt: new Date(Date.now() - daysAgo * DAY),
  });

  it("mời lại không kéo lời mời quá 14 ngày kể từ lúc tạo", async () => {
    const row = expired(13);
    h.state.expired = row;
    expect((await renewInviteAction(row.id)).ok).toBe(true);
    const { expiresAt } = h.db.candidateInvite.updateMany.mock.calls[0]![0].data;
    expect(expiresAt).toEqual(new Date(row.createdAt.getTime() + 14 * DAY));

    h.db.candidateInvite.updateMany.mockClear();
    h.state.expired = expired(15);
    expect((await renewInviteAction(row.id)).ok).toBe(false);
    expect(h.db.candidateInvite.updateMany).not.toHaveBeenCalled();
  });

  it("nộp mà không tích ô: nhận xét bị xoá, chỉ với đúng tin đó", async () => {
    await dropInvite(CODE, "ke-toan");
    expect(h.db.candidateInvite.updateMany).toHaveBeenCalledWith({
      where: { code: CODE, status: "ACTIVE", posting: { slug: "ke-toan" } },
      data: { status: "DECLINED", respondedAt: expect.any(Date), pitchEnc: null },
    });
    h.db.candidateInvite.updateMany.mockClear();
    await dropInvite("sai", "ke-toan");
    await dropInvite(undefined, "ke-toan");
    expect(h.db.candidateInvite.updateMany).not.toHaveBeenCalled();
  });

  it("quản trị viên xoá theo link: chỉ lời mời chưa thành hồ sơ, nhật ký không có mã", async () => {
    expect((await eraseInviteAction(`https://vidu.test/moi/${CODE}?x=1`)).ok).toBe(true);
    expect(h.db.candidateInvite.deleteMany).toHaveBeenCalledWith({ where: { code: CODE, referralId: null } });
    expect(JSON.stringify(h.audit.mock.calls)).not.toContain(CODE);
    h.state.erased = 0;
    expect((await eraseInviteAction(CODE)).ok).toBe(false);
    expect((await eraseInviteAction("https://vidu.test/moi/")).ok).toBe(false);
    h.state.adminRole = "VIEWER";
    h.state.erased = 1;
    expect((await eraseInviteAction(CODE)).ok).toBe(false);
  });
});

describe("resolveInvite", () => {
  const resolve = (patch: Record<string, unknown> = {}) =>
    resolveInvite({ code: CODE, slug: "ke-toan", applicantId: "uv1", ...patch });

  it("lời mời còn dùng được: hạng Đồng phải duyệt, hạng Vàng gửi thẳng", async () => {
    expect(await resolve()).toMatchObject({ kind: "HEADHUNT", inviteId: "invite1", name: "Lan", review: true });
    h.state.tier = "VANG";
    expect(await resolve()).toMatchObject({ review: false });
  });

  it("tin sharejob.vn nhận hồ sơ thay thì không duyệt hai lần", async () => {
    h.state.invite = invite({}, { managed: true });
    expect(await resolve()).toMatchObject({ review: false });
  });

  it("hết hạn, đã dùng, sai tin, kênh đóng hoặc cộng tác viên bị khoá thì không ghi nhận", async () => {
    for (const patch of [
      { expiresAt: new Date(Date.now() - 1) },
      { status: "USED" },
      { status: "DECLINED", pitchEnc: null },
    ]) {
      h.state.invite = invite(patch);
      expect(await resolve()).toBeNull();
    }
    h.state.invite = invite();
    expect(await resolve({ slug: "tin-khac" })).toBeNull();
    expect(await resolve({ code: "'; drop" })).toBeNull();
    h.state.invite = invite({ collaborator: { ...invite().collaborator, status: "SUSPENDED" } });
    expect(await resolve()).toBeNull();
    h.state.invite = invite();
    h.state.gateOpen = false;
    expect(await resolve()).toBeNull();
  });

  it("không tự mời mình, không mời người đang thuộc cộng tác viên khác", async () => {
    expect(await resolve({ applicantId: CTV })).toBeNull();
    h.state.owner = { collaboratorId: "ctv-khac" };
    expect(await resolve()).toBeNull();
  });
});

describe("duyệt hồ sơ", () => {
  const referralId = "referral0000001";

  it("duyệt: chuyển hồ sơ, lúc này nhà tuyển dụng mới được báo", async () => {
    expect((await reviewReferralAction({ referralId, decision: "approve" })).ok).toBe(true);
    expect(h.db.jobApplication.updateMany.mock.calls[0]![0].data).toMatchObject({ heldAt: null });
    expect(h.notifyEmployer).toHaveBeenCalledTimes(1);
    expect(h.notForwarded).not.toHaveBeenCalled();
  });

  it("ứng viên rút đúng lúc duyệt: không báo cộng tác viên là đã chuyển", async () => {
    h.state.released = 0;
    await reviewReferralAction({ referralId, decision: "approve" });
    expect(h.notifyCollaborator).not.toHaveBeenCalled();
    expect(h.notifyEmployer).not.toHaveBeenCalled();
  });

  it("không chuyển: giữ hồ sơ, báo ứng viên lý do, không báo nhà tuyển dụng", async () => {
    const reason = "Việc này đã đủ hồ sơ";
    expect((await reviewReferralAction({ referralId, decision: "reject", reason })).ok).toBe(true);
    expect(h.db.jobApplication.updateMany.mock.calls[0]![0].data).not.toHaveProperty("heldAt");
    expect(h.notForwarded).toHaveBeenCalledWith(expect.objectContaining({ applicantId: "uv1" }), reason);
    expect(h.notifyEmployer).not.toHaveBeenCalled();
  });

  it("lý do ngoài danh sách, thiếu quyền, hoặc người khác vừa xử lý thì từ chối", async () => {
    expect((await reviewReferralAction({ referralId, decision: "reject", reason: "Tuỳ tôi" })).ok).toBe(false);
    h.state.adminRole = "VIEWER";
    expect((await reviewReferralAction({ referralId, decision: "approve" })).ok).toBe(false);
    h.state.adminRole = "ADMIN";
    h.state.reviewed = 0;
    expect((await reviewReferralAction({ referralId, decision: "approve" })).ok).toBe(false);
    expect(h.notifyEmployer).not.toHaveBeenCalled();
  });
});

describe("quyền của ứng viên", () => {
  it("nộp trực tiếp: rút đồng ý với cộng tác viên, xoá dấu vết rồi chuyển hồ sơ; làm được cả khi kênh đóng", async () => {
    h.state.gateOpen = false;
    expect((await applyDirectlyAction("application0001")).ok).toBe(true);
    expect(h.recordConsent).toHaveBeenCalledWith(
      CTV,
      "REFERRAL_SHARE",
      false,
      expect.objectContaining({ contentHash: "h" }),
      expect.anything(),
      "application0001",
    );
    expect(h.db.referralEvent.deleteMany).toHaveBeenCalled();
    expect(h.notifyEmployer).toHaveBeenCalledTimes(1);
  });

  it("hồ sơ không bị giữ thì không có gì để nộp lại", async () => {
    h.state.held = null;
    expect((await applyDirectlyAction("application0001")).ok).toBe(false);
    expect(h.notifyEmployer).not.toHaveBeenCalled();
  });

  it("bấm Không quan tâm: xoá nhận xét ngay, chỉ với lời mời còn chờ", async () => {
    expect((await declineInviteAction(CODE)).ok).toBe(true);
    expect(h.db.candidateInvite.updateMany).toHaveBeenCalledWith({
      where: { code: CODE, status: "ACTIVE" },
      data: { status: "DECLINED", respondedAt: expect.any(Date), pitchEnc: null },
    });
    expect((await declineInviteAction("sai")).ok).toBe(false);
  });

  it("cộng tác viên biến mất thì hồ sơ đang giữ được chuyển đi, không kẹt lại; hồ sơ đã có lý do thì chờ ứng viên", async () => {
    h.state.orphans = [{ id: "a1" }, { id: "a2" }];
    expect(await releaseOrphanedApplications()).toBe(2);
    expect(h.db.jobApplication.findMany.mock.calls[0]![0].where).toMatchObject({ rejectReasonEnc: null });
  });
});

describe("lưu việc tuyển hộ", () => {
  it("lưu được việc đang mở, bỏ lưu được cả khi kênh đóng", async () => {
    expect((await setHeadhuntSavedAction({ postingId: POSTING, saved: true })).ok).toBe(true);
    expect(h.db.headhuntSave.upsert).toHaveBeenCalledOnce();
    h.state.gateOpen = false;
    expect((await setHeadhuntSavedAction({ postingId: POSTING, saved: true })).ok).toBe(false);
    expect((await setHeadhuntSavedAction({ postingId: POSTING, saved: false })).ok).toBe(true);
    expect(h.db.headhuntSave.deleteMany).toHaveBeenCalledWith({ where: { collaboratorId: CTV, postingId: POSTING } });
    h.state.gateOpen = true;
  });

  it("việc đã đóng hoặc quá trần thì không lưu", async () => {
    h.db.headhuntSave.upsert.mockClear();
    h.state.openJobs = 0;
    expect((await setHeadhuntSavedAction({ postingId: POSTING, saved: true })).ok).toBe(false);
    h.state.openJobs = 1;
    h.state.savedCount = 200;
    expect((await setHeadhuntSavedAction({ postingId: POSTING, saved: true })).ok).toBe(false);
    h.state.savedCount = 0;
    expect(h.db.headhuntSave.upsert).not.toHaveBeenCalled();
  });
});
