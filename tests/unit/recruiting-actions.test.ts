import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildFeeSchedule } from "@/lib/fee-schedule";
import { buildServiceConsent } from "@/lib/recruiting";

const mocks = vi.hoisted(() => ({
  assertUser: vi.fn(),
  assertAdmin: vi.fn(),
  gate: vi.fn(),
  postingFindFirst: vi.fn(),
  requestFindUnique: vi.fn(),
  requestUpsert: vi.fn(),
  requestUpdateMany: vi.fn(),
  jobUpsert: vi.fn(),
  recordConsent: vi.fn(),
  audit: vi.fn(),
  notifyOwner: vi.fn(),
  notifyPlatform: vi.fn(),
  planOptions: vi.fn(),
}));

const tx = {
  referralRequest: { upsert: mocks.requestUpsert, updateMany: mocks.requestUpdateMany },
  referralJob: { upsert: mocks.jobUpsert },
};
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    jobPosting: { findFirst: mocks.postingFindFirst },
    referralRequest: { findUnique: mocks.requestFindUnique, updateMany: mocks.requestUpdateMany },
    $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
  },
}));
vi.mock("@/server/auth/session", () => ({ assertUser: mocks.assertUser, assertAdmin: mocks.assertAdmin }));
vi.mock("@/server/audit", () => ({ audit: mocks.audit }));
vi.mock("@/server/legal", () => ({
  hashContent: (s: string) => `hash:${s.length}`,
  needsReconsent: vi.fn().mockResolvedValue([]),
  recordConsent: mocks.recordConsent,
}));
vi.mock("@/server/rate-limit", () => ({ hitRateLimit: vi.fn().mockResolvedValue({ ok: true }) }));
vi.mock("@/server/recruiting/gate", () => ({ loadRecruitingGate: mocks.gate }));
vi.mock("@/server/recruiting/notify", () => ({
  notifyServiceOwner: mocks.notifyOwner,
  notifyPlatformOfRequest: mocks.notifyPlatform,
}));
vi.mock("@/server/recruiting/requests", () => ({ planOptions: mocks.planOptions }));

import {
  approveServiceRequestAction,
  confirmServiceFeeAction,
  requestServiceAction,
} from "@/server/recruiting/actions";
import { settingSchemas } from "@/server/settings";

const plan = buildFeeSchedule(settingSchemas.partner.parse({})).find((p) => p.id === "pro")!;
const POSTING_ID = "cposting000001";
const posting = (patch: Record<string, unknown> = {}) => ({
  id: POSTING_ID,
  title: "Kế toán",
  status: "PUBLISHED",
  deadline: null,
  acceptApplications: true,
  salaryMin: 15,
  salaryMax: 20,
  employer: { name: "Công ty A", ownerId: "u1", verifiedAt: new Date(), owner: { status: "ACTIVE" } },
  referralJob: null,
  referralRequest: null,
  ...patch,
});
const consent = (feeVnd: number) => buildServiceConsent({ company: "Công ty A", jobTitle: "Kế toán", plan, feeVnd });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertUser.mockResolvedValue({ id: "u1" });
  mocks.assertAdmin.mockResolvedValue({ id: "admin1" });
  mocks.gate.mockResolvedValue({ requestOpen: true, docsReady: true, termsVersion: "2.0.0" });
  mocks.postingFindFirst.mockResolvedValue(posting());
  mocks.planOptions.mockResolvedValue([{ plan, feeVnd: 30_000_000 }]);
  mocks.requestUpdateMany.mockResolvedValue({ count: 1 });
});

describe("doanh nghiệp gửi đề nghị tuyển hộ", () => {
  const send = (patch: Record<string, unknown> = {}) =>
    requestServiceAction({
      postingId: POSTING_ID,
      plan: "pro",
      agreed: true,
      consentText: consent(30_000_000),
      ...patch,
    });

  it("chỉ tìm tin của chính người đang đăng nhập", async () => {
    mocks.postingFindFirst.mockResolvedValue(null);
    expect(await send()).toMatchObject({ ok: false });
    expect(mocks.postingFindFirst.mock.calls[0]![0].where).toEqual({ id: POSTING_ID, employer: { ownerId: "u1" } });
    expect(mocks.requestUpsert).not.toHaveBeenCalled();
  });

  it("chưa mở, tin không đủ điều kiện hay câu đồng ý không khớp thì không ghi gì", async () => {
    mocks.gate.mockResolvedValueOnce({ requestOpen: false });
    expect(await send()).toMatchObject({ ok: false });
    mocks.postingFindFirst.mockResolvedValueOnce(posting({ status: "PENDING" }));
    expect(await send()).toMatchObject({ ok: false });
    expect(await send({ consentText: consent(1_000_000) })).toMatchObject({ ok: false });
    expect(mocks.requestUpsert).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("hợp lệ: lưu mức phí và bảng mốc đã đọc, ghi đồng ý gắn mã tin", async () => {
    expect(await send()).toMatchObject({ ok: true });
    expect(mocks.requestUpsert.mock.calls[0]![0].create).toMatchObject({ agreedFeeVnd: 30_000_000, schedule: plan });
    expect(mocks.recordConsent.mock.calls[0]).toMatchObject(["u1", "REFERRAL_SERVICE", true, {}, tx, POSTING_ID]);
    expect(mocks.jobUpsert).not.toHaveBeenCalled();
  });
});

describe("quản trị viên duyệt đề nghị", () => {
  const request = (patch: Record<string, unknown> = {}) => ({
    status: "PENDING",
    plan: "pro",
    schedule: plan,
    agreedFeeVnd: 30_000_000,
    consentText: consent(30_000_000),
    posting: posting(),
    ...patch,
  });
  const approve = (feeMillion: number) => approveServiceRequestAction({ postingId: POSTING_ID, feeMillion });

  it("đúng mức doanh nghiệp đã đồng ý thì mở tuyển hộ", async () => {
    mocks.requestFindUnique.mockResolvedValue(request());
    expect(await approve(30)).toMatchObject({ ok: true });
    expect(mocks.jobUpsert.mock.calls[0]![0].create).toMatchObject({ feeVnd: 30_000_000, agreedBy: "ONLINE" });
    expect(mocks.notifyOwner).toHaveBeenCalledWith(POSTING_ID, "approved");
  });

  it("mức khác: không bao giờ mở, chờ doanh nghiệp đồng ý", async () => {
    mocks.requestFindUnique.mockResolvedValue(request());
    expect(await approve(35)).toMatchObject({ ok: true });
    expect(mocks.jobUpsert).not.toHaveBeenCalled();
    expect(mocks.requestUpdateMany.mock.calls[0]![0].data).toMatchObject({
      status: "CONFIRM",
      quotedFeeVnd: 35_000_000,
    });
    expect(mocks.notifyOwner).toHaveBeenCalledWith(POSTING_ID, "confirm");
  });

  it("tên công ty hay tên tin đã đổi so với câu đã đồng ý: chờ đồng ý lại", async () => {
    mocks.requestFindUnique.mockResolvedValue(request({ posting: posting({ title: "Kế toán trưởng" }) }));
    expect(await approve(30)).toMatchObject({ ok: true });
    expect(mocks.jobUpsert).not.toHaveBeenCalled();
    expect(mocks.requestUpdateMany.mock.calls[0]![0].data).toMatchObject({ status: "CONFIRM" });
  });

  it("không có quyền thì không làm gì", async () => {
    mocks.assertAdmin.mockRejectedValue(new Error("forbidden"));
    expect(await approve(30)).toMatchObject({ ok: false });
    expect(mocks.requestFindUnique).not.toHaveBeenCalled();
  });
});

describe("doanh nghiệp đồng ý mức phí mới", () => {
  const quoted = posting({
    referralRequest: { status: "CONFIRM", plan: "pro", schedule: plan, quotedFeeVnd: 35_000_000, decidedById: "admin1" },
  });
  const confirm = (feeVnd: number) =>
    confirmServiceFeeAction({ postingId: POSTING_ID, agreed: true, consentText: consent(feeVnd) });

  it("chỉ nhận đúng câu của mức đang chờ", async () => {
    mocks.postingFindFirst.mockResolvedValue(quoted);
    expect(await confirm(30_000_000)).toMatchObject({ ok: false });
    expect(mocks.jobUpsert).not.toHaveBeenCalled();
    expect(await confirm(35_000_000)).toMatchObject({ ok: true });
    expect(mocks.jobUpsert.mock.calls[0]![0].create).toMatchObject({ feeVnd: 35_000_000, openedById: "admin1" });
  });

  it("quản trị viên vừa đổi mức thì đồng ý cũ không được nhận", async () => {
    mocks.postingFindFirst.mockResolvedValue(quoted);
    mocks.requestUpdateMany.mockResolvedValue({ count: 0 });
    expect(await confirm(35_000_000)).toMatchObject({ ok: false });
    expect(mocks.jobUpsert).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });
});
