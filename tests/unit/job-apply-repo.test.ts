import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActionError } from "@/lib/action";
import { encrypt } from "@/lib/crypto";

const mocks = vi.hoisted(() => {
  const tx = {
    jobApplication: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    jobApplicationFile: { upsert: vi.fn(), deleteMany: vi.fn() },
    jobApplicationAccess: { deleteMany: vi.fn() },
    referral: { findFirst: vi.fn(), updateMany: vi.fn() },
    referralEvent: { deleteMany: vi.fn() },
    candidateInvite: { updateMany: vi.fn() },
    consentRecord: { create: vi.fn() },
  };
  return {
    tx,
    findMany: vi.fn(),
    findFirst: vi.fn(),
    count: vi.fn(),
    recordConsent: vi.fn(),
    getPublishedDoc: vi.fn(),
  };
});

vi.mock("@/lib/db", () => ({
  db: {
    jobApplication: { findMany: mocks.findMany, findFirst: mocks.findFirst, count: mocks.count },
    $transaction: async (fn: (tx: typeof mocks.tx) => Promise<unknown>) => fn(mocks.tx),
  },
}));
vi.mock("@/server/legal", () => ({ recordConsent: mocks.recordConsent, getPublishedDoc: mocks.getPublishedDoc }));

import {
  countApplicationsToday,
  listOwnApplications,
  saveApplication,
  withdrawApplication,
} from "@/server/jobapply/repo";

const NOW = new Date("2026-12-12T03:00:00Z"); // 10:00 ngày 12/12 giờ Việt Nam
const save = (patch: Record<string, unknown> = {}) =>
  saveApplication({
    userId: "u1",
    postingId: "post1",
    cvId: "cv1",
    cvTitle: "CV Kế toán",
    fromUpload: false,
    messageEnc: "enc-message",
    applicantNameEnc: "enc-name",
    fileEnc: "enc-file",
    postingTitle: "Kế toán tổng hợp",
    companyName: "Công ty Ví Dụ",
    recipientId: "employer-user",
    consentHash: "consent-sha256",
    termsVersion: "1.4.0",
    privacyVersion: "1.4.2",
    now: NOW,
    ...patch,
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.tx.jobApplication.findUnique.mockResolvedValue(null);
  mocks.tx.jobApplication.create.mockResolvedValue({ id: "app1" });
  mocks.tx.jobApplication.update.mockResolvedValue({ id: "app-old" });
  mocks.tx.jobApplication.updateMany.mockResolvedValue({ count: 1 });
  mocks.getPublishedDoc.mockResolvedValue({ version: "1.4.2", contentHash: "doc-hash" });
  mocks.recordConsent.mockResolvedValue(undefined);
});

describe("saveApplication", () => {
  it("nộp mới: tạo hồ sơ, lưu bản PDF mã hoá và ghi nhận đồng ý APPLICATION_SHARE trong cùng một giao dịch", async () => {
    await expect(save()).resolves.toEqual({ id: "app1", resubmitted: false });
    expect(mocks.tx.jobApplication.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        postingId: "post1",
        applicantId: "u1",
        cvId: "cv1",
        cvTitle: "CV Kế toán",
        messageEnc: "enc-message",
        status: "SUBMITTED",
        consentAt: NOW,
        // Người nhận và nội dung đồng ý tại lúc nộp
        postingTitle: "Kế toán tổng hợp",
        companyName: "Công ty Ví Dụ",
        recipientId: "employer-user",
        consentHash: "consent-sha256",
        termsVersion: "1.4.0",
        privacyVersion: "1.4.2",
      }),
      select: { id: true },
    });
    expect(mocks.tx.jobApplicationFile.upsert).toHaveBeenCalledWith({
      where: { applicationId: "app1" },
      create: { applicationId: "app1", dataEnc: "enc-file" },
      update: { dataEnc: "enc-file", createdAt: NOW },
    });
    // Đồng ý được ghi bằng chính client của giao dịch (lỗi ở bước nào thì không còn dòng nào được lưu), gắn với mã hồ sơ,
    // contentHash là mã băm câu đồng ý và phiên bản là của Chính sách bảo mật tại lúc đó
    expect(mocks.recordConsent).toHaveBeenCalledWith(
      "u1",
      "APPLICATION_SHARE",
      true,
      { version: "1.4.2", contentHash: "consent-sha256" },
      mocks.tx,
      "app1",
    );
  });

  it.each(["SUBMITTED", "VIEWED", "SHORTLISTED", "INTERVIEW", "OFFERED", "HIRED", "REJECTED"])(
    "đã có hồ sơ %s: không nộp lần hai, không ghi gì",
    async (status) => {
      mocks.tx.jobApplication.findUnique.mockResolvedValue({ id: "app-old", status });
      await expect(save()).rejects.toThrow(ActionError);
      expect(mocks.tx.jobApplication.create).not.toHaveBeenCalled();
      expect(mocks.tx.jobApplication.update).not.toHaveBeenCalled();
      expect(mocks.tx.jobApplicationFile.upsert).not.toHaveBeenCalled();
      expect(mocks.recordConsent).not.toHaveBeenCalled();
    },
  );

  it("hồ sơ đã rút được nộp lại: dùng lại dòng cũ, về 'Đã nộp', xoá ghi chú và lần xem cũ, bản PDF mới", async () => {
    mocks.tx.jobApplication.findUnique.mockResolvedValue({ id: "app-old", status: "WITHDRAWN" });
    await expect(save()).resolves.toEqual({ id: "app-old", resubmitted: true });
    expect(mocks.tx.jobApplication.create).not.toHaveBeenCalled();
    expect(mocks.tx.jobApplication.update).toHaveBeenCalledWith({
      where: { id: "app-old" },
      data: expect.objectContaining({
        status: "SUBMITTED",
        statusNoteEnc: null,
        viewedAt: null,
        statusAt: NOW,
        consentAt: NOW,
        createdAt: NOW,
        messageEnc: "enc-message",
      }),
      select: { id: true },
    });
    expect(mocks.tx.jobApplicationFile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { applicationId: "app-old" } }),
    );
    expect(mocks.recordConsent).toHaveBeenCalledTimes(1);
    // Nộp lại là một lần đồng ý mới, gắn với đúng hồ sơ đó
    expect(mocks.recordConsent).toHaveBeenCalledWith(
      "u1",
      "APPLICATION_SHARE",
      true,
      expect.anything(),
      mocks.tx,
      "app-old",
    );
    expect(mocks.tx.jobApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ consentHash: "consent-sha256", cvTitle: "CV Kế toán" }),
      }),
    );
  });

  it("nộp lại: xoá nhật ký mở/tải của lần nộp trước, để ứng viên không thấy lượt xem của bản CV cũ gắn vào bản mới", async () => {
    mocks.tx.jobApplication.findUnique.mockResolvedValue({ id: "app-old", status: "WITHDRAWN" });
    await save();
    expect(mocks.tx.jobApplicationAccess.deleteMany).toHaveBeenCalledWith({ where: { applicationId: "app-old" } });
  });

  it("nộp lần đầu: không có nhật ký cũ để xoá", async () => {
    await save();
    expect(mocks.tx.jobApplicationAccess.deleteMany).not.toHaveBeenCalled();
  });

  it("hai lần nộp cùng lúc (khoá duy nhất bị vi phạm): báo 'đã nộp' bằng tiếng Việt", async () => {
    mocks.tx.jobApplication.create.mockRejectedValue(Object.assign(new Error("Unique constraint"), { code: "P2002" }));
    await expect(save()).rejects.toThrow(/đã nộp hồ sơ cho tin này/);
  });

  it("lỗi khác thì ném nguyên (lớp action sẽ báo chung)", async () => {
    mocks.tx.jobApplication.create.mockRejectedValue(new Error("db down"));
    await expect(save()).rejects.toThrow("db down");
  });

  it("lỗi khi ghi đồng ý: ném lỗi để giao dịch huỷ cả hồ sơ lẫn bản PDF", async () => {
    mocks.recordConsent.mockRejectedValue(new Error("consent write failed"));
    await expect(save()).rejects.toThrow("consent write failed");
  });
});

describe("withdrawApplication - rút hồ sơ", () => {
  it("trong cùng một giao dịch: xoá PDF, xoá tên CV, mã CV, lời nhắn, ghi chú và lần xem; giữ bằng chứng tối thiểu", async () => {
    mocks.findFirst.mockResolvedValue({ postingId: "post1", consentHash: "consent-sha256", _count: { accesses: 0 } });
    await expect(withdrawApplication("u1", "app1", NOW)).resolves.toEqual({
      postingId: "post1",
      employerOpened: false,
    });
    expect(mocks.tx.jobApplication.updateMany).toHaveBeenCalledWith({
      where: { id: "app1", applicantId: "u1", status: { not: "WITHDRAWN" } },
      data: {
        status: "WITHDRAWN",
        statusAt: NOW,
        cvTitle: "",
        cvId: null,
        messageEnc: null,
        applicantNameEnc: null,
        statusNoteEnc: null,
        interviewAt: null,
        interviewPlaceEnc: null,
        interviewRound: null,
        interviewRemindedAt: null,
        screeningEnc: null,
        rejectReasonEnc: null,
        offerEnc: null,
        firstResponseAt: null,
        viewedAt: null,
      },
    });
    expect(mocks.tx.jobApplicationFile.deleteMany).toHaveBeenCalledWith({ where: { applicationId: "app1" } });
    // Bằng chứng giữ lại: không đụng tới tên tin, tên công ty, mã băm câu đồng ý, lúc đồng ý, người nhận
    const data = mocks.tx.jobApplication.updateMany.mock.calls[0]![0].data as Record<string, unknown>;
    for (const kept of [
      "postingTitle",
      "companyName",
      "consentHash",
      "consentAt",
      "recipientId",
      "termsVersion",
      "privacyVersion",
    ])
      expect(data, kept).not.toHaveProperty(kept);
  });

  it("cho biết doanh nghiệp đã mở xem hoặc tải CV chưa, để báo họ xoá bản đã tải; giữ nguyên nhật ký mở/tải", async () => {
    mocks.findFirst.mockResolvedValue({ postingId: "post1", consentHash: "h", _count: { accesses: 2 } });
    await expect(withdrawApplication("u1", "app1", NOW)).resolves.toEqual({ postingId: "post1", employerOpened: true });
  });

  it("ghi ConsentRecord rút đồng ý (granted=false) gắn mã hồ sơ, phiên bản Chính sách bảo mật hiện hành, cùng giao dịch", async () => {
    mocks.findFirst.mockResolvedValue({ postingId: "post1", consentHash: "consent-sha256", _count: { accesses: 0 } });
    await withdrawApplication("u1", "app1", NOW);
    expect(mocks.recordConsent).toHaveBeenCalledTimes(1);
    expect(mocks.recordConsent).toHaveBeenCalledWith(
      "u1",
      "APPLICATION_SHARE",
      false,
      { version: "1.4.2", contentHash: "consent-sha256" },
      mocks.tx,
      "app1",
    );
  });

  it("chưa có Chính sách bảo mật đã công bố: vẫn rút được, bản ghi rút đồng ý không có phiên bản", async () => {
    mocks.getPublishedDoc.mockResolvedValue(null);
    mocks.findFirst.mockResolvedValue({ postingId: "post1", consentHash: "consent-sha256", _count: { accesses: 0 } });
    await withdrawApplication("u1", "app1", NOW);
    expect(mocks.recordConsent).toHaveBeenCalledWith("u1", "APPLICATION_SHARE", false, null, mocks.tx, "app1");
    expect(mocks.tx.jobApplicationFile.deleteMany).toHaveBeenCalled();
  });

  it("hồ sơ qua cộng tác viên: rút hồ sơ thì ngừng chia sẻ và ghi bản rút đồng ý chia sẻ", async () => {
    mocks.findFirst.mockResolvedValue({ postingId: "post1", consentHash: "consent-sha256", _count: { accesses: 0 } });
    mocks.tx.referral.findFirst.mockResolvedValueOnce({ consentHash: "referral-sha256" });
    await withdrawApplication("u1", "app1", NOW);
    expect(mocks.tx.referral.updateMany).toHaveBeenCalledWith({
      where: { applicationId: "app1", revokedAt: null },
      data: { revokedAt: NOW },
    });
    expect(mocks.recordConsent).toHaveBeenCalledWith(
      "u1",
      "REFERRAL_SHARE",
      false,
      { version: "1.4.2", contentHash: "referral-sha256" },
      mocks.tx,
      "app1",
    );
  });

  it("chỉ rút được hồ sơ của chính mình: tra theo người nộp, không thấy thì không đụng tới gì", async () => {
    mocks.findFirst.mockResolvedValue(null);
    await expect(withdrawApplication("u2", "app1", NOW)).rejects.toThrow(/Không tìm thấy hồ sơ/);
    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: { id: "app1", applicantId: "u2", status: { not: "WITHDRAWN" } },
      select: { postingId: true, consentHash: true, _count: { select: { accesses: true } } },
    });
    expect(mocks.tx.jobApplication.updateMany).not.toHaveBeenCalled();
    expect(mocks.tx.jobApplicationFile.deleteMany).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("hồ sơ bị rút ở giữa hai bước (không còn dòng nào khớp): báo lỗi, không xoá file, không ghi rút đồng ý", async () => {
    mocks.findFirst.mockResolvedValue({ postingId: "post1", consentHash: "consent-sha256", _count: { accesses: 0 } });
    mocks.tx.jobApplication.updateMany.mockResolvedValue({ count: 0 });
    await expect(withdrawApplication("u1", "app1", NOW)).rejects.toThrow(ActionError);
    expect(mocks.tx.jobApplicationFile.deleteMany).not.toHaveBeenCalled();
    expect(mocks.recordConsent).not.toHaveBeenCalled();
  });

  it("lỗi khi ghi rút đồng ý: ném lỗi để giao dịch huỷ cả việc xoá (hồ sơ không rơi vào trạng thái nửa vời)", async () => {
    mocks.findFirst.mockResolvedValue({ postingId: "post1", consentHash: "consent-sha256", _count: { accesses: 0 } });
    mocks.recordConsent.mockRejectedValue(new Error("consent write failed"));
    await expect(withdrawApplication("u1", "app1", NOW)).rejects.toThrow("consent write failed");
  });
});

describe("listOwnApplications", () => {
  const row = (patch: Record<string, unknown> = {}) => ({
    id: "app1",
    status: "SHORTLISTED",
    cvTitle: "CV Kế toán",
    fromUpload: false,
    interviewRound: null,
    heldAt: null,
    postingTitle: "Kế toán tổng hợp",
    companyName: "Công ty Ví Dụ",
    messageEnc: encrypt("Em xin được trao đổi."),
    statusNoteEnc: encrypt("Hẹn phỏng vấn tuần sau."),
    interviewAt: null,
    interviewPlaceEnc: null,
    createdAt: new Date("2026-12-10T03:00:00Z"),
    statusAt: new Date("2026-12-11T03:00:00Z"),
    file: { applicationId: "app1" },
    viewedAt: null,
    _count: { accesses: 0 },
    posting: {
      slug: "ke-toan-abc",
      title: "Kế toán tổng hợp",
      status: "PUBLISHED",
      deadline: new Date("2027-01-01T00:00:00Z"),
      employer: { name: "Công ty Ví Dụ", managed: false, owner: { status: "ACTIVE" } },
    },
    ...patch,
  });

  it("chỉ đọc hồ sơ của người này, không kéo dữ liệu PDF, giải mã lời nhắn và ghi chú", async () => {
    mocks.findMany.mockResolvedValue([row()]);
    const list = await listOwnApplications("u1", NOW);
    const arg = mocks.findMany.mock.calls[0]![0] as { where: unknown; select: { file: unknown } };
    expect(arg.where).toEqual({ applicantId: "u1" });
    // Danh sách chỉ hỏi "có file hay không" - không bao giờ đọc cột dataEnc
    expect(arg.select.file).toEqual({ select: { applicationId: true } });
    expect(list).toEqual([
      {
        id: "app1",
        status: "SHORTLISTED",
        cvTitle: "CV Kế toán",
        message: "Em xin được trao đổi.",
        statusNote: "Hẹn phỏng vấn tuần sau.",
        interviewAt: null,
        interviewPlace: null,
        screening: [],
        rejectReason: null,
        offer: null,
        createdAt: new Date("2026-12-10T03:00:00Z"),
        statusAt: new Date("2026-12-11T03:00:00Z"),
        hasFile: true,
        fromUpload: false,
        managed: false,
        interviewRound: null,
        held: null,
        headhunt: false,
        viewedAt: null,
        downloads: 0,
        referrerName: null,
        posting: { slug: "ke-toan-abc", title: "Kế toán tổng hợp", company: "Công ty Ví Dụ", visible: true },
      },
    ]);
  });

  it("cho ứng viên thấy lần đầu doanh nghiệp mở CV và số lần tải; đếm tải bằng bộ đếm quan hệ, không kéo cả nhật ký", async () => {
    const viewedAt = new Date("2026-12-11T05:00:00Z");
    mocks.findMany.mockResolvedValue([row({ viewedAt, _count: { accesses: 3 } })]);
    const list = await listOwnApplications("u1", NOW);
    expect(list[0]).toMatchObject({ viewedAt, downloads: 3 });
    const arg = mocks.findMany.mock.calls[0]![0] as { select: { _count: unknown } };
    expect(arg.select._count).toEqual({ select: { accesses: { where: { kind: "DOWNLOAD" } } } });
  });

  it("hiện tên tin và công ty tại lúc đồng ý, không đổi theo các lần sửa tin sau đó; hồ sơ cũ chưa có bản chụp thì dùng tên hiện tại", async () => {
    mocks.findMany.mockResolvedValue([
      row({ postingTitle: "Tên tin lúc nộp", companyName: "Công ty lúc nộp" }),
      row({ postingTitle: "", companyName: "" }),
    ]);
    const list = await listOwnApplications("u1", NOW);
    expect(list[0]!.posting).toMatchObject({ title: "Tên tin lúc nộp", company: "Công ty lúc nộp" });
    expect(list[1]!.posting).toMatchObject({ title: "Kế toán tổng hợp", company: "Công ty Ví Dụ" });
  });

  it("hồ sơ đã rút không còn file; tin đã đóng, hết hạn hoặc chủ tin bị khoá thì không còn link xem tin", async () => {
    const expiredPosting = { ...row().posting, deadline: new Date("2026-12-01T00:00:00Z") };
    const closedPosting = { ...row().posting, status: "CLOSED" };
    const lockedPosting = { ...row().posting, employer: { name: "Công ty Ví Dụ", owner: { status: "LOCKED" } } };
    mocks.findMany.mockResolvedValue([
      row({ file: null, messageEnc: null, statusNoteEnc: null, cvTitle: "", status: "WITHDRAWN" }),
      row({ posting: expiredPosting }),
      row({ posting: closedPosting }),
      row({ posting: lockedPosting }),
    ]);
    const list = await listOwnApplications("u1", NOW);
    expect(list[0]).toMatchObject({
      hasFile: false,
      message: null,
      statusNote: null,
      cvTitle: "",
      status: "WITHDRAWN",
    });
    expect(list.slice(1).map((a) => a.posting.visible)).toEqual([false, false, false]);
  });
});

describe("countApplicationsToday", () => {
  it("đếm hồ sơ của người này từ 0 giờ hôm nay theo giờ Việt Nam", async () => {
    mocks.count.mockResolvedValue(4);
    await expect(countApplicationsToday("u1", NOW)).resolves.toBe(4);
    expect(mocks.count).toHaveBeenCalledWith({
      where: { applicantId: "u1", createdAt: { gte: new Date("2026-12-11T17:00:00Z") } },
    });
  });
});
