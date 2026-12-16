import { beforeEach, describe, expect, it, vi } from "vitest";
import { encrypt, subjectRef } from "@/lib/crypto";

/**
 * Hai đường ra của dữ liệu CCCD khi người dùng thực hiện quyền của mình:
 * - Tải dữ liệu cá nhân: chỉ hiện 3 chữ số cuối (tệp tải về dễ bị sao chép hay lộ qua phiên bị chiếm).
 * - Xoá tài khoản: số, mã băm và danh tính cộng tác viên xoá NGAY khi lên lịch (không chờ job xoá cứng), có bản rút đồng ý.
 */

const ID = "012345678901";

const h = vi.hoisted(() => {
  const state = {
    employers: [] as Array<Record<string, unknown>>,
    collaborator: null as Record<string, unknown> | null,
    held: [] as Array<{ id: string }>,
    heldCollaborator: null as { userId: string } | null,
  };
  /** Bảng nào không khai báo thì đọc ra rỗng (findUnique → null, còn lại → []) */
  const model = (overrides: Record<string, unknown> = {}) =>
    new Proxy(overrides, {
      get: (t, k: string) => t[k] ?? (k === "findUnique" || k === "findFirst" ? async () => null : async () => []),
    });
  return { state, model };
});

vi.mock("server-only", () => ({}));
vi.mock("@/server/auth/session", () => ({ getViewer: vi.fn(async () => ({ id: "u1" })) }));
vi.mock("@/server/profile/repo", () => ({ getProfile: vi.fn(async () => null) }));
vi.mock("@/server/employer/repo", () => ({ readContact: () => null }));
vi.mock("@/server/audit", () => ({ audit: vi.fn(async () => undefined) }));
vi.mock("@/server/privacy/dsr", () => ({ createDsr: vi.fn(async () => undefined) }));
vi.mock("@/server/survey/repo", () => ({ exportSurveys: vi.fn(async () => []) }));

const erase = vi.hoisted(() => ({
  employerFindMany: vi.fn(async () => h.state.held),
  employerUpdateMany: vi.fn(async (_arg: unknown) => ({ count: 1 })),
  collabFindUnique: vi.fn(async () => h.state.heldCollaborator),
  collabDeleteMany: vi.fn(async () => ({ count: 1 })),
  consentCreateMany: vi.fn(async () => ({ count: 0 })),
  userUpdate: vi.fn(async () => ({})),
  enqueue: vi.fn(async () => undefined),
  auditFn: vi.fn(async () => undefined),
}));

vi.mock("@/lib/db", () => {
  const user = {
    findUnique: vi.fn(async (arg?: { include?: { admin?: boolean } }) =>
      arg?.include?.admin
        ? { id: "u1", admin: null, profile: null, emailHash: "eh", verifiedPhoneHash: null }
        : {
            id: "u1",
            emailEnc: null,
            nameEnc: null,
            tags: [],
            roles: [],
            verifiedPhoneEnc: null,
            createdAt: new Date(),
          },
    ),
    update: erase.userUpdate,
  };
  const employer = {
    findMany: vi.fn(async (arg?: { include?: unknown }) =>
      arg?.include ? h.state.employers : erase.employerFindMany(),
    ),
    updateMany: erase.employerUpdateMany,
  };
  const collaboratorIdentity = {
    findUnique: vi.fn(async (arg?: { select?: unknown }) =>
      arg?.select ? erase.collabFindUnique() : h.state.collaborator,
    ),
    deleteMany: erase.collabDeleteMany,
  };
  const db = new Proxy(
    {
      user: h.model(user),
      employer: h.model(employer),
      collaboratorIdentity: h.model(collaboratorIdentity),
      consentRecord: h.model({ createMany: erase.consentCreateMany }),
      mcpKey: h.model({ updateMany: vi.fn(async () => ({ count: 0 })) }),
      jobInterest: h.model({ deleteMany: vi.fn(async () => ({ count: 0 })) }),
      $transaction: async (ops: Array<Promise<unknown>>) => Promise.all(ops),
    } as Record<string, unknown>,
    { get: (t, k: string) => t[k] ?? h.model() },
  );
  return { db };
});
vi.mock("@/server/tracking/retention", () => ({ detachUserFromAnalytics: vi.fn() }));
vi.mock("@/server/queue", () => ({ enqueue: erase.enqueue, redisConnection: () => null }));
vi.mock("@/server/messaging/transactional", () => ({ sendTransactional: vi.fn() }));
vi.mock("@/server/mcp/keys", () => ({ invalidateKeyCache: vi.fn(async () => undefined) }));
vi.mock("@/server/jobapply/notify", () => ({
  notifyEmployerOfWithdrawal: vi.fn(),
  postingsWithOpenedApplications: vi.fn(async () => []),
}));

import { GET } from "@/app/api/privacy/export/route";
import { scheduleErase } from "@/server/privacy/erase";

beforeEach(() => {
  vi.clearAllMocks();
  h.state.employers = [];
  h.state.collaborator = null;
  h.state.held = [];
  h.state.heldCollaborator = null;
});

const employerRow = (patch: Record<string, unknown> = {}) => ({
  id: "emp1",
  name: "Hộ Ví Dụ",
  verifyStatus: "VERIFIED",
  submittedAt: null,
  reviewedAt: null,
  verifiedAt: null,
  verifyMethod: null,
  verifyNote: null,
  businessType: "HOUSEHOLD",
  taxCode: null,
  legalName: "Hộ kinh doanh Ví Dụ",
  idNumberEnc: null,
  idHash: null,
  idSubmittedAt: null,
  idCheckedAt: null,
  idExpiresAt: null,
  hqAddressEnc: null,
  contactEnc: null,
  website: null,
  fieldSlug: null,
  sizeBand: null,
  provinceSlug: null,
  postings: [],
  ...patch,
});

describe("tải dữ liệu cá nhân: số CCCD chỉ hiện 3 chữ số cuối", () => {
  it("số CCCD của chủ hộ: bản tải về không chứa số đầy đủ, có cờ cho biết còn giữ mã băm", async () => {
    h.state.employers = [
      employerRow({ idNumberEnc: encrypt(ID), idHash: "hash", idExpiresAt: new Date("2027-01-01") }),
    ];
    const res = await GET();
    const text = await res.text();
    expect(text).not.toContain(ID);
    const body = JSON.parse(text) as { employerVerification: Array<Record<string, unknown>> };
    expect(body.employerVerification[0]).toMatchObject({
      householdIdNumberMasked: "•••••••••901",
      householdIdHashHeld: true,
    });
    expect(body.employerVerification[0]).not.toHaveProperty("householdIdNumber");
    // không xuất chính mã băm (không đọc ngược được, nhưng cũng không có lý do để đưa ra)
    expect(text).not.toContain('hash"');
  });

  it("số đã xoá: không có số, cờ mã băm theo thực tế", async () => {
    h.state.employers = [employerRow({ idHash: "h", idCheckedAt: new Date("2026-12-10") })];
    const body = JSON.parse(await (await GET()).text()) as { employerVerification: Array<Record<string, unknown>> };
    expect(body.employerVerification[0]).toMatchObject({ householdIdNumberMasked: null, householdIdHashHeld: true });
  });

  it("danh tính cộng tác viên: họ tên đầy đủ (của chính họ), số CCCD chỉ 3 chữ số cuối, nói rõ còn mã băm", async () => {
    h.state.collaborator = {
      fullNameEnc: encrypt("Nguyễn Văn An"),
      idNumberEnc: encrypt(ID),
      status: "SUBMITTED",
      submittedAt: new Date("2026-12-10"),
      checkedAt: null,
    };
    const text = await (await GET()).text();
    expect(text).not.toContain(ID);
    const body = JSON.parse(text) as { collaboratorIdentity: Record<string, unknown> };
    expect(body.collaboratorIdentity).toMatchObject({ fullName: "Nguyễn Văn An", idNumberMasked: "•••••••••901" });
    expect(body.collaboratorIdentity).not.toHaveProperty("idNumber");
    expect(String(body.collaboratorIdentity.note)).toMatch(/mã băm một chiều/);
  });
});

describe("xoá tài khoản: dữ liệu CCCD xoá ngay khi lên lịch xoá", () => {
  it("xoá số, mã băm, mốc thời gian của mọi hồ sơ doanh nghiệp và danh tính cộng tác viên, ghi bản rút đồng ý kênh system", async () => {
    h.state.held = [{ id: "emp1" }, { id: "emp2" }];
    h.state.heldCollaborator = { userId: "u1" };
    await scheduleErase("u1", { actorId: null, reason: "self" });
    expect(erase.employerUpdateMany).toHaveBeenCalledWith({
      where: { ownerId: "u1" },
      data: { idNumberEnc: null, idHash: null, idSubmittedAt: null, idCheckedAt: null, idExpiresAt: null },
    });
    expect(erase.collabDeleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
    const base = { userId: "u1", subjectRef: subjectRef("u1"), granted: false, channel: "system" };
    expect(erase.consentCreateMany).toHaveBeenCalledWith({
      data: [
        { ...base, type: "HOUSEHOLD_ID", refId: "emp1" },
        { ...base, type: "HOUSEHOLD_ID", refId: "emp2" },
        { ...base, type: "COLLABORATOR_ID", refId: "collaborator" },
      ],
    });
    // vẫn xếp job xoá cứng như trước
    expect(erase.enqueue).toHaveBeenCalledWith("privacy.erase", expect.objectContaining({ userId: "u1" }));
  });

  it("không có dữ liệu CCCD: không ghi bản rút đồng ý thừa", async () => {
    await scheduleErase("u1", { actorId: null, reason: "self" });
    expect(erase.consentCreateMany).toHaveBeenCalledWith({ data: [] });
  });

  it("chỉ chọn hồ sơ còn dữ liệu CCCD của đúng người này", async () => {
    await scheduleErase("u1", { actorId: null, reason: "self" });
    // db.employer.findMany nhận tham số, nhưng mock chỉ chuyển tiếp: kiểm tra qua lời gọi đã ghi
    expect(erase.employerFindMany).toHaveBeenCalledTimes(1);
    expect(erase.employerUpdateMany.mock.calls[0]![0]).toMatchObject({ where: { ownerId: "u1" } });
  });
});
