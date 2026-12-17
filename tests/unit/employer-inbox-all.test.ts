import { beforeEach, describe, expect, it, vi } from "vitest";
import { encrypt } from "@/lib/crypto";

/* Hộp thư tổng hợp và thống kê: chỉ đúng tin của chủ tin, chỉ doanh nghiệp đã xác minh, không kéo ứng viên đã xoá tài khoản. */

const mocks = vi.hoisted(() => ({
  appFindMany: vi.fn(),
  appGroupBy: vi.fn(),
  appCount: vi.fn(),
  accessGroupBy: vi.fn(),
  postingFindMany: vi.fn(),
  queryRaw: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    jobApplication: { findMany: mocks.appFindMany, groupBy: mocks.appGroupBy, count: mocks.appCount },
    jobApplicationAccess: { groupBy: mocks.accessGroupBy },
    jobPosting: { findMany: mocks.postingFindMany },
    $queryRaw: mocks.queryRaw,
  },
}));

import {
  inboxStatusCountsAll,
  listInboxAll,
  lockedApplicationCount,
  postingsWithApplications,
} from "@/server/jobapply/employer";
import { employerStats } from "@/server/jobposting/stats";

const NOW = new Date("2026-12-17T03:00:00Z");

beforeEach(() => {
  vi.resetAllMocks();
});

describe("listInboxAll", () => {
  it("chỉ lấy hồ sơ của tin thuộc người này, doanh nghiệp đã xác minh, ứng viên còn hoạt động", async () => {
    mocks.appFindMany.mockResolvedValue([]);
    await listInboxAll("owner", { status: null, postingId: null });
    const where = mocks.appFindMany.mock.calls[0]![0].where;
    expect(where.applicant).toEqual({ status: "ACTIVE" });
    expect(where.posting).toEqual({ employer: { ownerId: "owner", verifiedAt: { not: null } } });
    expect(where.postingId).toBeUndefined();
    expect(where.status).toBeUndefined();
  });

  it("lọc theo tin và trạng thái nhưng không bao giờ bỏ điều kiện chủ tin / xác minh", async () => {
    mocks.appFindMany.mockResolvedValue([]);
    await listInboxAll("owner", { status: "INTERVIEW", postingId: "tin-cua-nguoi-khac" });
    const where = mocks.appFindMany.mock.calls[0]![0].where;
    expect(where.postingId).toBe("tin-cua-nguoi-khac");
    expect(where.status).toBe("INTERVIEW");
    expect(where.posting.employer.ownerId).toBe("owner");
    expect(where.posting.employer.verifiedAt).toEqual({ not: null });
  });

  it("trả tên tin (ưu tiên bản chụp lúc nộp, không có thì tên tin hiện tại), tên ứng viên đã giải mã", async () => {
    const base = {
      status: "SUBMITTED",
      cvTitle: "CV Kế toán",
      messageEnc: null,
      statusNoteEnc: null,
      createdAt: NOW,
      statusAt: NOW,
      viewedAt: null,
    };
    mocks.appFindMany.mockResolvedValue([
      {
        ...base,
        id: "a1",
        postingId: "p1",
        postingTitle: "Kế toán tổng hợp",
        posting: { title: "Tên mới" },
        applicantNameEnc: encrypt("Nguyễn Lan"),
      },
      {
        ...base,
        id: "a2",
        postingId: "p2",
        postingTitle: "",
        posting: { title: "Nhân viên kinh doanh" },
        applicantNameEnc: null,
      },
    ]);
    mocks.accessGroupBy.mockResolvedValue([{ applicationId: "a1", kind: "VIEW", _count: { _all: 2 } }]);
    const items = await listInboxAll("owner", { status: null, postingId: null });
    expect(items.map((i) => i.postingTitle)).toEqual(["Kế toán tổng hợp", "Nhân viên kinh doanh"]);
    expect(items[0]!.applicantName).toBe("Nguyễn Lan");
    expect(items[0]!.views).toBe(2);
    expect(items[1]!.applicantName).toBeNull();
  });
});

describe("inboxStatusCountsAll / lockedApplicationCount / postingsWithApplications", () => {
  it("đếm theo trạng thái trên tin đã xác minh của người này; trạng thái không có = 0", async () => {
    mocks.appGroupBy.mockResolvedValue([
      { status: "SUBMITTED", _count: { _all: 3 } },
      { status: "INTERVIEW", _count: { _all: 1 } },
    ]);
    const out = await inboxStatusCountsAll("owner", null);
    expect(out.SUBMITTED).toBe(3);
    expect(out.INTERVIEW).toBe(1);
    expect(out.WITHDRAWN).toBe(0);
    const where = mocks.appGroupBy.mock.calls[0]![0].where;
    expect(where.posting.employer).toEqual({ ownerId: "owner", verifiedAt: { not: null } });
    expect(where.applicant).toEqual({ status: "ACTIVE" });
  });

  it("hồ sơ bị giữ vì chưa xác minh: chỉ đếm, của chính người này, chưa rút", async () => {
    mocks.appCount.mockResolvedValue(4);
    expect(await lockedApplicationCount("owner")).toBe(4);
    const where = mocks.appCount.mock.calls[0]![0].where;
    expect(where.status).toEqual({ not: "WITHDRAWN" });
    expect(where.posting.employer).toEqual({ ownerId: "owner", verifiedAt: null });
  });

  it("danh sách tin để lọc chỉ gồm tin của người này, doanh nghiệp đã xác minh, có hồ sơ", async () => {
    mocks.postingFindMany.mockResolvedValue([{ id: "p1", title: "A" }]);
    expect(await postingsWithApplications("owner")).toEqual([{ id: "p1", title: "A" }]);
    const where = mocks.postingFindMany.mock.calls[0]![0].where;
    expect(where.employer).toEqual({ ownerId: "owner", verifiedAt: { not: null } });
    expect(where.applications.some.applicant).toEqual({ status: "ACTIVE" });
  });
});

describe("employerStats", () => {
  it("chưa có tin nào: số 0, không truy vấn lượt xem", async () => {
    mocks.postingFindMany.mockResolvedValue([]);
    const s = await employerStats("owner", 7, NOW);
    expect(s.totals).toEqual({ views: 0, applications: 0, rate: null });
    expect(s.daily).toHaveLength(7);
    expect(mocks.queryRaw).not.toHaveBeenCalled();
  });

  it("gom lượt xem theo đường dẫn tin của chính người này và hồ sơ theo ngày nộp (giờ Việt Nam)", async () => {
    mocks.postingFindMany.mockResolvedValue([
      { id: "p1", slug: "ke-toan-1", title: "Kế toán", status: "PUBLISHED" },
      { id: "p2", slug: "kinh-doanh-2", title: "Kinh doanh", status: "CLOSED" },
    ]);
    mocks.queryRaw.mockResolvedValue([
      { path: "/viec-lam/ke-toan-1", day: "2026-12-16", n: 40 },
      { path: "/viec-lam/ke-toan-1", day: "2026-12-17", n: 10 },
      { path: "/viec-lam/tin-la", day: "2026-12-17", n: 999 }, // không thuộc người này: bị bỏ qua
    ]);
    mocks.appFindMany.mockResolvedValue([
      { postingId: "p1", createdAt: new Date("2026-12-16T18:00:00Z") }, // 01:00 ngày 17/12 giờ Việt Nam
      { postingId: "p1", createdAt: new Date("2026-12-16T03:00:00Z") },
    ]);
    const s = await employerStats("owner", 7, NOW);
    expect(s.totals.views).toBe(50);
    expect(s.totals.applications).toBe(2);
    expect(s.totals.rate).toBeCloseTo(0.04);
    expect(s.postings).toHaveLength(1); // tin đã đóng không có số liệu thì không hiện
    expect(s.postings[0]).toMatchObject({ id: "p1", views: 50, applications: 2 });
    const last = s.daily.at(-1)!;
    expect(last).toEqual({ day: "2026-12-17", views: 10, applications: 1 });
    expect(s.daily.at(-2)).toEqual({ day: "2026-12-16", views: 40, applications: 1 });
    const where = mocks.appFindMany.mock.calls[0]![0].where;
    expect(where.applicant).toEqual({ status: "ACTIVE" });
    expect(where.postingId).toEqual({ in: ["p1", "p2"] });
  });
});
