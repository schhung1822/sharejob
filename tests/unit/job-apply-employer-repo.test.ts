import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActionError } from "@/lib/action";
import { encryptOptional } from "@/lib/crypto";

const mocks = vi.hoisted(() => {
  const tx = {
    jobApplication: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    jobApplicationAccess: { create: vi.fn() },
  };
  return {
    tx,
    postingFindFirst: vi.fn(),
    appGroupBy: vi.fn(),
    appFindMany: vi.fn(),
    appFindUnique: vi.fn(),
    appUpdateMany: vi.fn(),
    accessGroupBy: vi.fn(),
    accessCount: vi.fn(),
  };
});

vi.mock("@/lib/db", () => ({
  db: {
    jobPosting: { findFirst: mocks.postingFindFirst },
    jobApplication: {
      groupBy: mocks.appGroupBy,
      findMany: mocks.appFindMany,
      findUnique: mocks.appFindUnique,
      updateMany: mocks.appUpdateMany,
    },
    jobApplicationAccess: { groupBy: mocks.accessGroupBy, count: mocks.accessCount },
    $transaction: async (fn: (tx: typeof mocks.tx) => Promise<unknown>) => fn(mocks.tx),
  },
}));

import {
  applicationCountsByPosting,
  countAccessToday,
  getApplicationForEmployer,
  getInboxPosting,
  inboxStatusCounts,
  listInbox,
  recordAccess,
  setApplicationStatus,
} from "@/server/jobapply/employer";

const NOW = new Date("2026-12-12T03:00:00Z"); // 10:00 ngày 12/12 giờ Việt Nam
const ACTIVE = { status: "ACTIVE" };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getInboxPosting - chỉ tin của chính người đăng", () => {
  const row = (patch: Record<string, unknown> = {}) => ({
    id: "post1",
    slug: "ke-toan-abc",
    title: "Kế toán",
    status: "PUBLISHED",
    deadline: null,
    employer: { name: "Công ty A", taxCode: "0312345678", legalName: "CÔNG TY TNHH A", verifiedAt: new Date() },
    ...patch,
  });

  it("lọc theo chủ tin ngay trong truy vấn (tin người khác → null, không lộ có hay không)", async () => {
    mocks.postingFindFirst.mockResolvedValue(null);
    expect(await getInboxPosting("someone-else", "post1")).toBeNull();
    expect(mocks.postingFindFirst.mock.calls[0]![0].where).toEqual({
      id: "post1",
      employer: { ownerId: "someone-else" },
    });
  });

  it("trả thông tin tin và tình trạng xác minh doanh nghiệp", async () => {
    mocks.postingFindFirst.mockResolvedValue(row());
    expect(await getInboxPosting("owner", "post1")).toMatchObject({
      id: "post1",
      companyName: "Công ty A",
      taxCode: "0312345678",
      legalName: "CÔNG TY TNHH A",
      verified: true,
    });
    mocks.postingFindFirst.mockResolvedValue(
      row({ employer: { name: "Công ty A", taxCode: null, legalName: null, verifiedAt: null } }),
    );
    expect(await getInboxPosting("owner", "post1")).toMatchObject({ verified: false, taxCode: null });
  });
});

describe("applicationCountsByPosting - số hồ sơ trên danh sách tin", () => {
  it("chỉ đếm hồ sơ còn hiệu lực của tin thuộc người này; 'mới' = chưa xem", async () => {
    mocks.appGroupBy.mockResolvedValue([
      { postingId: "p1", status: "SUBMITTED", _count: { _all: 3 } },
      { postingId: "p1", status: "INTERVIEW", _count: { _all: 2 } },
      { postingId: "p2", status: "VIEWED", _count: { _all: 1 } },
    ]);
    const out = await applicationCountsByPosting("owner");
    expect(out.get("p1")).toEqual({ total: 5, fresh: 3 });
    expect(out.get("p2")).toEqual({ total: 1, fresh: 0 });
    expect(out.get("p3")).toBeUndefined();
    expect(mocks.appGroupBy.mock.calls[0]![0].where).toEqual({
      status: { not: "WITHDRAWN" },
      heldAt: null,
      applicant: { status: "ACTIVE" },
      posting: { employer: { ownerId: "owner" } },
    });
  });
});

describe("inboxStatusCounts", () => {
  it("điền 0 cho trạng thái không có hồ sơ", async () => {
    mocks.appGroupBy.mockResolvedValue([
      { status: "SUBMITTED", _count: { _all: 4 } },
      { status: "WITHDRAWN", _count: { _all: 1 } },
    ]);
    expect(await inboxStatusCounts("p1")).toEqual({
      SUBMITTED: 4,
      VIEWED: 0,
      SHORTLISTED: 0,
      INTERVIEW: 0,
      OFFERED: 0,
      HIRED: 0,
      REJECTED: 0,
      WITHDRAWN: 1,
    });
  });

  it("không đếm hồ sơ của ứng viên đã xoá tài khoản", async () => {
    mocks.appGroupBy.mockResolvedValue([]);
    await inboxStatusCounts("p1");
    expect(mocks.appGroupBy.mock.calls[0]![0].where).toEqual({
      postingId: "p1",
      heldAt: null,
      applicant: { status: "ACTIVE" },
    });
  });
});

describe("listInbox - danh sách hồ sơ của một tin", () => {
  const app = (patch: Record<string, unknown> = {}) => ({
    id: "a1",
    postingId: "p1",
    postingTitle: "Kế toán tổng hợp",
    posting: { title: "Kế toán tổng hợp" },
    status: "SUBMITTED",
    applicantNameEnc: encryptOptional("Nguyễn Văn An"),
    cvTitle: "CV Kế toán",
    messageEnc: encryptOptional("Em rất mong được trao đổi."),
    statusNoteEnc: null,
    createdAt: NOW,
    statusAt: NOW,
    viewedAt: null,
    ...patch,
  });

  it("giải mã tên, lời nhắn, ghi chú và gắn số lần xem / tải của từng hồ sơ", async () => {
    mocks.appFindMany.mockResolvedValue([
      app({ statusNoteEnc: encryptOptional("Hẹn 9h thứ Hai") }),
      app({ id: "a2", applicantNameEnc: null, messageEnc: null, status: "WITHDRAWN", cvTitle: "" }),
    ]);
    mocks.accessGroupBy.mockResolvedValue([
      { applicationId: "a1", kind: "VIEW", _count: { _all: 2 } },
      { applicationId: "a1", kind: "DOWNLOAD", _count: { _all: 1 } },
    ]);
    const out = await listInbox("p1", null);
    expect(out[0]).toMatchObject({
      id: "a1",
      applicantName: "Nguyễn Văn An",
      message: "Em rất mong được trao đổi.",
      statusNote: "Hẹn 9h thứ Hai",
      views: 2,
      downloads: 1,
    });
    // Hồ sơ đã rút: không còn tên hay lời nhắn
    expect(out[1]).toMatchObject({ id: "a2", applicantName: null, message: null, views: 0, downloads: 0 });
    // Truy vấn nhật ký chỉ trên các hồ sơ vừa đọc
    expect(mocks.accessGroupBy.mock.calls[0]![0].where).toEqual({ applicationId: { in: ["a1", "a2"] } });
  });

  it("lọc theo trạng thái, mới nhất trước, tối đa 200 dòng", async () => {
    mocks.appFindMany.mockResolvedValue([]);
    await listInbox("p1", "INTERVIEW");
    const arg = mocks.appFindMany.mock.calls[0]![0];
    expect(arg.where).toEqual({ postingId: "p1", heldAt: null, applicant: { status: "ACTIVE" }, status: "INTERVIEW" });
    expect(arg.orderBy).toEqual({ createdAt: "desc" });
    expect(arg.take).toBe(200);
    await listInbox("p1", null);
    expect(mocks.appFindMany.mock.calls[1]![0].where).toEqual({
      postingId: "p1",
      heldAt: null,
      applicant: { status: "ACTIVE" },
    });
  });

  it("không có hồ sơ thì không truy vấn nhật ký", async () => {
    mocks.appFindMany.mockResolvedValue([]);
    expect(await listInbox("p1", null)).toEqual([]);
    expect(mocks.accessGroupBy).not.toHaveBeenCalled();
  });

  it("không lấy bản PDF: danh sách không kéo dữ liệu nặng hay nội dung CV", async () => {
    mocks.appFindMany.mockResolvedValue([]);
    await listInbox("p1", null);
    const select = Object.keys(mocks.appFindMany.mock.calls[0]![0].select);
    expect(select).not.toContain("file");
    expect(select).not.toContain("fileEnc");
    expect(select).not.toContain("cvId");
  });
});

describe("getApplicationForEmployer", () => {
  it("kèm chủ tin, tình trạng xác minh và trạng thái tài khoản người đăng để action kiểm tra quyền", async () => {
    mocks.appFindUnique.mockResolvedValue(null);
    await getApplicationForEmployer("a1");
    const select = mocks.appFindUnique.mock.calls[0]![0].select;
    expect(select.posting.select.employer.select).toMatchObject({
      ownerId: true,
      verifiedAt: true,
      owner: { select: { status: true } },
    });
    expect(Object.keys(select)).not.toContain("applicantNameEnc");
    // Trạng thái tài khoản ứng viên: ứng viên đã xoá thì doanh nghiệp không được xử lý hồ sơ nữa
    expect(select.applicant).toEqual({ select: { status: true } });
  });
});

describe("countAccessToday - hạn mức xem / tải mỗi ngày", () => {
  it("đếm từ 0 giờ hôm nay theo giờ Việt Nam, theo từng tài khoản", async () => {
    mocks.accessCount.mockResolvedValue(7);
    expect(await countAccessToday("owner", NOW)).toBe(7);
    expect(mocks.accessCount.mock.calls[0]![0].where).toEqual({
      viewerId: "owner",
      at: { gte: new Date("2026-12-11T17:00:00.000Z") },
    });
  });
});

describe("recordAccess - nhật ký mở xem / tải CV", () => {
  it("lần mở đầu của hồ sơ mới nộp: ghi nhật ký, đặt 'đã xem' và thời điểm xem lần đầu - trong một giao dịch", async () => {
    mocks.tx.jobApplication.findUnique.mockResolvedValue({ status: "SUBMITTED", viewedAt: null, applicant: ACTIVE });
    await recordAccess("a1", "owner", "VIEW", NOW);
    expect(mocks.tx.jobApplicationAccess.create).toHaveBeenCalledWith({
      data: { applicationId: "a1", viewerId: "owner", kind: "VIEW", at: NOW },
    });
    expect(mocks.tx.jobApplication.updateMany).toHaveBeenCalledWith({
      where: { id: "a1", status: "SUBMITTED" },
      data: { status: "VIEWED", statusAt: NOW, viewedAt: NOW },
    });
    expect(mocks.tx.jobApplication.update).not.toHaveBeenCalled();
  });

  it("tải về cũng ghi nhật ký với loại DOWNLOAD", async () => {
    mocks.tx.jobApplication.findUnique.mockResolvedValue({ status: "SUBMITTED", viewedAt: null, applicant: ACTIVE });
    await recordAccess("a1", "owner", "DOWNLOAD", NOW);
    expect(mocks.tx.jobApplicationAccess.create.mock.calls[0]![0].data.kind).toBe("DOWNLOAD");
  });

  it("hồ sơ đã được doanh nghiệp xử lý (phỏng vấn...): chỉ thêm nhật ký, KHÔNG kéo trạng thái lùi về 'đã xem'", async () => {
    mocks.tx.jobApplication.findUnique.mockResolvedValue({
      status: "INTERVIEW",
      viewedAt: new Date("2026-12-10T00:00:00Z"),
      applicant: ACTIVE,
    });
    await recordAccess("a1", "owner", "VIEW", NOW);
    expect(mocks.tx.jobApplicationAccess.create).toHaveBeenCalledTimes(1);
    expect(mocks.tx.jobApplication.updateMany).not.toHaveBeenCalled();
    expect(mocks.tx.jobApplication.update).not.toHaveBeenCalled();
  });

  it("hồ sơ đã chuyển trạng thái nhưng chưa có thời điểm xem: bổ sung viewedAt, giữ nguyên trạng thái", async () => {
    mocks.tx.jobApplication.findUnique.mockResolvedValue({ status: "SHORTLISTED", viewedAt: null, applicant: ACTIVE });
    await recordAccess("a1", "owner", "VIEW", NOW);
    expect(mocks.tx.jobApplication.update).toHaveBeenCalledWith({ where: { id: "a1" }, data: { viewedAt: NOW } });
    expect(mocks.tx.jobApplication.updateMany).not.toHaveBeenCalled();
  });

  it("giữ thời điểm xem lần đầu khi chuyển 'đã nộp' → 'đã xem' mà viewedAt đã có", async () => {
    const first = new Date("2026-12-09T00:00:00Z");
    mocks.tx.jobApplication.findUnique.mockResolvedValue({ status: "SUBMITTED", viewedAt: first, applicant: ACTIVE });
    await recordAccess("a1", "owner", "VIEW", NOW);
    expect(mocks.tx.jobApplication.updateMany.mock.calls[0]![0].data.viewedAt).toBe(first);
  });

  it("hồ sơ đã rút hoặc không còn: báo lỗi và KHÔNG ghi nhật ký (không có gì để mở)", async () => {
    mocks.tx.jobApplication.findUnique.mockResolvedValue({ status: "WITHDRAWN", viewedAt: null });
    await expect(recordAccess("a1", "owner", "VIEW", NOW)).rejects.toBeInstanceOf(ActionError);
    mocks.tx.jobApplication.findUnique.mockResolvedValue(null);
    await expect(recordAccess("a1", "owner", "VIEW", NOW)).rejects.toBeInstanceOf(ActionError);
    expect(mocks.tx.jobApplicationAccess.create).not.toHaveBeenCalled();
  });

  it("ứng viên đã xoá tài khoản (chờ job xoá cứng): không ghi nhật ký, không cho mở", async () => {
    mocks.tx.jobApplication.findUnique.mockResolvedValue({
      status: "SUBMITTED",
      viewedAt: null,
      applicant: { status: "DELETED" },
    });
    await expect(recordAccess("a1", "owner", "VIEW", NOW)).rejects.toBeInstanceOf(ActionError);
    expect(mocks.tx.jobApplicationAccess.create).not.toHaveBeenCalled();
    expect(mocks.tx.jobApplication.updateMany).not.toHaveBeenCalled();
  });
});

describe("setApplicationStatus", () => {
  it("ghi trạng thái, ghi chú đã mã hoá và thời điểm; điều kiện 'chưa rút' nằm ngay trong câu cập nhật", async () => {
    mocks.appUpdateMany.mockResolvedValue({ count: 1 });
    await setApplicationStatus("a1", "INTERVIEW", "enc-note", undefined, NOW);
    expect(mocks.appUpdateMany).toHaveBeenCalledWith({
      // Hồ sơ còn chờ sharejob.vn duyệt (heldAt) thì doanh nghiệp không đổi được trạng thái
      where: { id: "a1", heldAt: null, status: { not: "WITHDRAWN" } },
      data: {
        status: "INTERVIEW",
        interviewRound: null,
        statusNoteEnc: "enc-note",
        statusAt: NOW,
        interviewAt: null,
        interviewPlaceEnc: null,
        interviewRemindedAt: null,
        rejectReasonEnc: null,
        offerEnc: null,
      },
    });
    // Lần phản hồi đầu tiên được ghi một lần (chỉ khi còn trống)
    expect(mocks.appUpdateMany).toHaveBeenLastCalledWith({
      where: { id: "a1", firstResponseAt: null },
      data: { firstResponseAt: NOW },
    });
  });

  it("đánh dấu 'Đã xem' chưa tính là phản hồi", async () => {
    mocks.appUpdateMany.mockResolvedValue({ count: 1 });
    await setApplicationStatus("a1", "VIEWED", null, undefined, NOW);
    expect(mocks.appUpdateMany).toHaveBeenCalledTimes(1);
  });

  it("ứng viên rút hồ sơ giữa chừng (không dòng nào được cập nhật): báo lỗi, không ghi đè 'Đã rút'", async () => {
    mocks.appUpdateMany.mockResolvedValue({ count: 0 });
    await expect(setApplicationStatus("a1", "HIRED", null, undefined, NOW)).rejects.toThrow("rút hồ sơ");
  });
});
