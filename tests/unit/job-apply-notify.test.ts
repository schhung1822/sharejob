import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSetting: vi.fn(),
  postingFindUnique: vi.fn(),
  postingUpdateMany: vi.fn(),
  userFindUnique: vi.fn(),
  appFindMany: vi.fn(),
  sendTransactional: vi.fn(),
  hitRateLimit: vi.fn(),
  appBaseUrl: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    jobPosting: { findUnique: mocks.postingFindUnique, updateMany: mocks.postingUpdateMany },
    user: { findUnique: mocks.userFindUnique },
    jobApplication: { findMany: mocks.appFindMany },
  },
}));
vi.mock("@/server/settings", () => ({ getSetting: mocks.getSetting }));
vi.mock("@/server/rate-limit", () => ({ hitRateLimit: mocks.hitRateLimit }));
vi.mock("@/server/messaging/transactional", () => ({ sendTransactional: mocks.sendTransactional }));
vi.mock("@/server/mcp/url", () => ({ appBaseUrl: mocks.appBaseUrl }));

import {
  notifyApplicantOfStatus,
  notifyEmployerOfApplication,
  notifyEmployerOfWithdrawal,
  postingsWithOpenedApplications,
} from "@/server/jobapply/notify";

const NOW = new Date("2026-12-12T03:00:00Z");
const posting = (employer: Record<string, unknown> = {}) => ({
  title: "Kế toán tổng hợp",
  employer: {
    ownerId: "employer",
    verifiedAt: new Date("2026-12-01T00:00:00Z"),
    owner: { status: "ACTIVE" },
    ...employer,
  },
});
const application = {
  id: "a1",
  applicantId: "candidate",
  postingTitle: "Kế toán tổng hợp",
  companyName: "Công ty Ví Dụ",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.appBaseUrl.mockResolvedValue("https://sharejob.example");
  mocks.getSetting.mockResolvedValue({ applicationNotifyEmployer: true, applicationNotifyCandidate: true });
  mocks.postingFindUnique.mockResolvedValue(posting());
  mocks.postingUpdateMany.mockResolvedValue({ count: 1 });
  mocks.userFindUnique.mockResolvedValue({ status: "ACTIVE" });
  mocks.hitRateLimit.mockResolvedValue({ ok: true, count: 1, limit: 5, retryAfterSec: 0 });
  mocks.sendTransactional.mockResolvedValue(undefined);
});

describe("notifyEmployerOfApplication - có hồ sơ mới", () => {
  it("gửi cho người đăng email application_received kèm link hộp thư của đúng tin, không kèm thông tin ứng viên", async () => {
    await notifyEmployerOfApplication("post1", NOW);
    expect(mocks.sendTransactional).toHaveBeenCalledWith("employer", "application_received", {
      jobTitle: "Kế toán tổng hợp",
      link: "https://sharejob.example/tiep-tuc?den=%2Fapp%2Ftin-tuyen-dung%2Fpost1%2Fho-so",
    });
  });

  it("giữ chỗ nguyên tử mỗi giờ một lần cho mỗi tin: điều kiện nằm trong câu cập nhật", async () => {
    await notifyEmployerOfApplication("post1", NOW);
    expect(mocks.postingUpdateMany).toHaveBeenCalledWith({
      where: {
        id: "post1",
        OR: [
          { lastApplicationNoticeAt: null },
          { lastApplicationNoticeAt: { lt: new Date("2026-12-12T02:00:00.000Z") } },
        ],
      },
      data: { lastApplicationNoticeAt: NOW },
    });
  });

  it("đã gửi trong vòng một giờ (không giữ chỗ được): không gửi thêm", async () => {
    mocks.postingUpdateMany.mockResolvedValue({ count: 0 });
    await notifyEmployerOfApplication("post1", NOW);
    expect(mocks.sendTransactional).not.toHaveBeenCalled();
  });

  it("cài đặt tắt: không giữ chỗ, không gửi", async () => {
    mocks.getSetting.mockResolvedValue({ applicationNotifyEmployer: false });
    await notifyEmployerOfApplication("post1", NOW);
    expect(mocks.postingUpdateMany).not.toHaveBeenCalled();
    expect(mocks.sendTransactional).not.toHaveBeenCalled();
  });

  it("tin sharejob.vn nhận hồ sơ thay: cài đặt tắt vẫn báo, vì không ai khác biết có hồ sơ", async () => {
    mocks.getSetting.mockResolvedValue({ applicationNotifyEmployer: false, supportEmail: "hotro@sharejob.example" });
    mocks.postingFindUnique.mockResolvedValue(posting({ managed: true }));
    await notifyEmployerOfApplication("post1", NOW);
    expect(mocks.sendTransactional).toHaveBeenCalledWith(
      "employer",
      "application_received",
      { jobTitle: "Kế toán tổng hợp", link: "https://sharejob.example/admin/tin-tuyen-dung/post1/ho-so" },
      { toEmail: "hotro@sharejob.example" },
    );
  });

  it.each([
    ["doanh nghiệp chưa xác minh (chưa xem được hồ sơ)", posting({ verifiedAt: null })],
    ["tài khoản người đăng không còn hoạt động", posting({ owner: { status: "SUSPENDED" } })],
    ["tin không còn", null],
  ])("%s: không gửi và không giữ chỗ", async (_name, row) => {
    mocks.postingFindUnique.mockResolvedValue(row);
    await notifyEmployerOfApplication("post1", NOW);
    expect(mocks.postingUpdateMany).not.toHaveBeenCalled();
    expect(mocks.sendTransactional).not.toHaveBeenCalled();
  });

  it("gửi lỗi không bao giờ ném ra ngoài (không làm hỏng việc nộp hồ sơ)", async () => {
    mocks.sendTransactional.mockRejectedValue(new Error("smtp down"));
    await expect(notifyEmployerOfApplication("post1", NOW)).resolves.toBeUndefined();
    mocks.postingFindUnique.mockRejectedValue(new Error("db down"));
    await expect(notifyEmployerOfApplication("post1", NOW)).resolves.toBeUndefined();
  });
});

describe("notifyApplicantOfStatus - báo ứng viên đổi trạng thái", () => {
  it.each([
    ["SHORTLISTED", "vào danh sách rút gọn"],
    ["INTERVIEW", "được mời phỏng vấn"],
    ["OFFERED", "đã nhận đề nghị làm việc"],
    ["HIRED", "đã được nhận việc"],
    ["REJECTED", "chưa phù hợp với vị trí này"],
  ] as const)("%s: gửi application_status, chỉ có tên vị trí, công ty, trạng thái và link", async (status, text) => {
    await notifyApplicantOfStatus(application, status);
    const [to, key, vars] = mocks.sendTransactional.mock.calls[0]!;
    expect([to, key]).toEqual(["candidate", "application_status"]);
    expect(vars).toMatchObject({
      jobTitle: "Kế toán tổng hợp",
      company: "Công ty Ví Dụ",
      link: "https://sharejob.example/tiep-tuc?den=%2Fapp%2Fung-tuyen",
    });
    expect(vars.statusText).toContain(text.split(" ")[0]);
    // Không có ghi chú hay dữ liệu hồ sơ trong biến email
    expect(Object.keys(vars).sort()).toEqual(["company", "jobTitle", "link", "statusText"]);
  });

  it.each(["VIEWED", "SUBMITTED", "WITHDRAWN"] as const)(
    "%s: không gửi (tự động, không có ý nghĩa với ứng viên)",
    async (status) => {
      await notifyApplicantOfStatus(application, status);
      expect(mocks.sendTransactional).not.toHaveBeenCalled();
      expect(mocks.hitRateLimit).not.toHaveBeenCalled();
    },
  );

  it("giới hạn 5 email mỗi hồ sơ mỗi ngày; vượt thì im lặng", async () => {
    await notifyApplicantOfStatus(application, "INTERVIEW");
    expect(mocks.hitRateLimit).toHaveBeenCalledWith("apply-status:a1", "day", 5);
    mocks.hitRateLimit.mockResolvedValue({ ok: false, count: 6, limit: 5, retryAfterSec: 100 });
    mocks.sendTransactional.mockClear();
    await notifyApplicantOfStatus(application, "HIRED");
    expect(mocks.sendTransactional).not.toHaveBeenCalled();
  });

  it("cài đặt tắt hoặc ứng viên không còn hoạt động: không gửi", async () => {
    mocks.getSetting.mockResolvedValue({ applicationNotifyCandidate: false });
    await notifyApplicantOfStatus(application, "INTERVIEW");
    expect(mocks.sendTransactional).not.toHaveBeenCalled();

    mocks.getSetting.mockResolvedValue({ applicationNotifyCandidate: true });
    for (const user of [null, { status: "DELETED" }, { status: "SUSPENDED" }]) {
      mocks.userFindUnique.mockResolvedValue(user);
      await notifyApplicantOfStatus(application, "INTERVIEW");
    }
    expect(mocks.sendTransactional).not.toHaveBeenCalled();
  });

  it("gửi lỗi không bao giờ ném ra ngoài (không làm hỏng việc đổi trạng thái)", async () => {
    mocks.sendTransactional.mockRejectedValue(new Error("smtp down"));
    await expect(notifyApplicantOfStatus(application, "INTERVIEW")).resolves.toBeUndefined();
  });
});

describe("notifyEmployerOfWithdrawal - ứng viên rút hồ sơ", () => {
  it("nhắc người đăng xoá bản đã tải: gửi application_withdrawn kèm link hộp thư của tin", async () => {
    await notifyEmployerOfWithdrawal("post1");
    expect(mocks.sendTransactional).toHaveBeenCalledWith("employer", "application_withdrawn", {
      jobTitle: "Kế toán tổng hợp",
      link: "https://sharejob.example/tiep-tuc?den=%2Fapp%2Ftin-tuyen-dung%2Fpost1%2Fho-so",
    });
  });

  it("không gửi khi tin không còn hoặc tài khoản người đăng không hoạt động; lỗi không ném ra ngoài", async () => {
    mocks.postingFindUnique.mockResolvedValue(null);
    await notifyEmployerOfWithdrawal("post1");
    mocks.postingFindUnique.mockResolvedValue(posting({ owner: { status: "DELETED" } }));
    await notifyEmployerOfWithdrawal("post1");
    expect(mocks.sendTransactional).not.toHaveBeenCalled();
    mocks.postingFindUnique.mockResolvedValue(posting());
    mocks.sendTransactional.mockRejectedValue(new Error("x"));
    await expect(notifyEmployerOfWithdrawal("post1")).resolves.toBeUndefined();
  });
});

describe("postingsWithOpenedApplications - trước khi xoá tài khoản ứng viên", () => {
  it("chỉ tin có hồ sơ còn hiệu lực đã bị doanh nghiệp mở xem hoặc tải, mỗi tin một lần", async () => {
    mocks.appFindMany.mockResolvedValue([{ postingId: "p1" }, { postingId: "p2" }, { postingId: "p1" }]);
    expect(await postingsWithOpenedApplications("candidate")).toEqual([{ postingId: "p1" }, { postingId: "p2" }]);
    expect(mocks.appFindMany.mock.calls[0]![0].where).toEqual({
      applicantId: "candidate",
      status: { not: "WITHDRAWN" },
      accesses: { some: {} },
    });
  });

  it("không có hồ sơ nào bị mở: danh sách rỗng", async () => {
    mocks.appFindMany.mockResolvedValue([]);
    expect(await postingsWithOpenedApplications("candidate")).toEqual([]);
  });
});
