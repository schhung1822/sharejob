import { beforeEach, describe, expect, it, vi } from "vitest";
import { decryptOptional, encryptOptional } from "@/lib/crypto";
import { EMPLOYER_UNVERIFIED_MESSAGE, RECONSENT_MESSAGE, VIEW_DISABLED_MESSAGE } from "@/lib/job-application";
import { ID_NUMBER_MESSAGE } from "@/lib/sensitive-id";

const mocks = vi.hoisted(() => ({
  assertUser: vi.fn(),
  getSetting: vi.fn(),
  getApplicationForEmployer: vi.fn(),
  setApplicationStatus: vi.fn(),
  notifyApplicantOfStatus: vi.fn(),
  hitRateLimit: vi.fn(),
  audit: vi.fn(),
  revalidatePath: vi.fn(),
  needsReconsent: vi.fn(),
  loadHiringGate: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/server/legal", () => ({ needsReconsent: mocks.needsReconsent }));
vi.mock("@/server/auth/session", () => ({ assertUser: mocks.assertUser }));
vi.mock("@/server/settings", () => ({ getSetting: mocks.getSetting }));
vi.mock("@/server/audit", () => ({ audit: mocks.audit }));
vi.mock("@/server/rate-limit", () => ({ hitRateLimit: mocks.hitRateLimit }));
vi.mock("@/server/jobapply/employer", () => ({
  getApplicationForEmployer: mocks.getApplicationForEmployer,
  setApplicationStatus: mocks.setApplicationStatus,
}));
vi.mock("@/server/jobapply/notify", () => ({ notifyApplicantOfStatus: mocks.notifyApplicantOfStatus }));
vi.mock("@/server/jobapply/hiring", () => ({ loadHiringGate: mocks.loadHiringGate }));

import { updateApplicationStatusAction } from "@/server/jobapply/employer-actions";

const ID = "cmapp0000000000000000001";
const app = (patch: Record<string, unknown> = {}, employer: Record<string, unknown> = {}) => ({
  id: ID,
  applicantId: "candidate",
  status: "SUBMITTED",
  statusNoteEnc: null,
  postingTitle: "Kế toán tổng hợp",
  companyName: "Công ty Ví Dụ",
  applicant: { status: "ACTIVE" },
  posting: {
    id: "post1",
    title: "Kế toán tổng hợp",
    employer: {
      name: "Công ty Ví Dụ",
      ownerId: "employer",
      verifiedAt: new Date("2026-12-01T00:00:00Z"),
      owner: { status: "ACTIVE" },
      ...employer,
    },
  },
  ...patch,
});
const input = (patch: Record<string, unknown> = {}) => ({
  id: ID,
  status: "INTERVIEW",
  note: "Hẹn 9h thứ Hai.",
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertUser.mockResolvedValue({ id: "employer" });
  mocks.getSetting.mockResolvedValue({ applicationViewEnabled: true });
  mocks.getApplicationForEmployer.mockResolvedValue(app());
  mocks.needsReconsent.mockResolvedValue([]);
  mocks.hitRateLimit.mockResolvedValue({ ok: true, count: 1, limit: 1000, retryAfterSec: 0 });
  mocks.setApplicationStatus.mockResolvedValue(undefined);
  // Mặc định: văn bản chưa công bố đủ mới nên chưa có lý do từ chối, đề nghị làm việc
  mocks.loadHiringGate.mockResolvedValue({ docsReady: false, rejectReasons: [], screeningMax: 0 });
});

const untouched = () => {
  expect(mocks.setApplicationStatus).not.toHaveBeenCalled();
  expect(mocks.audit).not.toHaveBeenCalled();
  expect(mocks.notifyApplicantOfStatus).not.toHaveBeenCalled();
  expect(mocks.revalidatePath).not.toHaveBeenCalled();
};

describe("updateApplicationStatusAction", () => {
  it("đổi trạng thái: lưu ghi chú đã mã hoá, nhật ký chỉ có mã và trạng thái, báo ứng viên, làm mới các trang", async () => {
    const r = await updateApplicationStatusAction(input());
    expect(r).toMatchObject({ ok: true, message: "Đã cập nhật hồ sơ." });

    const [id, status, noteEnc] = mocks.setApplicationStatus.mock.calls[0]!;
    expect([id, status]).toEqual([ID, "INTERVIEW"]);
    expect(noteEnc).not.toContain("Hẹn");
    expect(decryptOptional(noteEnc)).toBe("Hẹn 9h thứ Hai.");

    // Nhật ký kiểm toán: không tên ứng viên, không nội dung ghi chú
    expect(mocks.audit).toHaveBeenCalledWith({
      actorId: "employer",
      action: "jobapply.status",
      targetType: "jobApplication",
      targetId: ID,
      meta: { postingId: "post1", from: "SUBMITTED", to: "INTERVIEW", scheduled: false },
    });
    expect(JSON.stringify(mocks.audit.mock.calls)).not.toContain("Hẹn");

    expect(mocks.notifyApplicantOfStatus).toHaveBeenCalledWith(
      {
        id: ID,
        applicantId: "candidate",
        postingTitle: "Kế toán tổng hợp",
        companyName: "Công ty Ví Dụ",
        interviewAt: null,
      },
      "INTERVIEW",
    );
    expect(mocks.hitRateLimit).toHaveBeenCalledWith("apply-set:employer", "day", 1000);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/tin-tuyen-dung/post1/ho-so");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/ung-tuyen");
  });

  describe("lịch phỏng vấn", () => {
    const future = () => {
      const d = new Date(Date.now() + 2 * 86_400_000 + 3 * 3_600_000);
      const vn = new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 16);
      return { local: vn, date: new Date(vn + ":00+07:00") };
    };

    it("lưu giờ hẹn và địa điểm (địa điểm mã hoá), báo ứng viên kèm giờ hẹn, nhật ký không có địa điểm", async () => {
      const { local, date } = future();
      const r = await updateApplicationStatusAction(
        input({ interviewAt: local, interviewPlace: "Tầng 5, 12 Nguyễn Huệ" }),
      );
      expect(r).toMatchObject({ ok: true });
      const interview = mocks.setApplicationStatus.mock.calls[0]![3] as { at: Date; placeEnc: string };
      expect(interview.at.getTime()).toBe(date.getTime());
      expect(interview.placeEnc).not.toContain("Nguyễn Huệ");
      expect(decryptOptional(interview.placeEnc)).toBe("Tầng 5, 12 Nguyễn Huệ");
      expect(mocks.notifyApplicantOfStatus.mock.calls[0]![0]).toMatchObject({ interviewAt: interview.at });
      expect(mocks.audit.mock.calls[0]![0].meta).toMatchObject({ scheduled: true });
      expect(JSON.stringify(mocks.audit.mock.calls)).not.toContain("Nguyễn Huệ");
    });

    it("từ chối giờ hẹn ở quá khứ hoặc không hợp lệ, địa điểm có đường dẫn: không ghi gì", async () => {
      for (const bad of [
        { interviewAt: "2020-01-01T09:00" },
        { interviewAt: "không phải giờ" },
        { interviewAt: future().local, interviewPlace: "Họp tại https://example.com/meet" },
      ]) {
        const r = await updateApplicationStatusAction(input(bad));
        expect(r.ok).toBe(false);
      }
      untouched();
    });

    it("đổi sang trạng thái khác thì xoá lịch (không lưu giờ hẹn kể cả khi form gửi lên)", async () => {
      const { local } = future();
      await updateApplicationStatusAction(input({ status: "OFFERED", interviewAt: local, interviewPlace: "Tầng 5" }));
      expect(mocks.setApplicationStatus.mock.calls[0]![3]).toEqual({ at: null, placeEnc: null });
    });

    it("giữ nguyên giờ đã đặt (đã qua) thì vẫn sửa được ghi chú, không báo ứng viên lại", async () => {
      const past = new Date("2026-12-10T02:00:00.000Z");
      mocks.getApplicationForEmployer.mockResolvedValue(
        app({ status: "INTERVIEW", statusNoteEnc: encryptOptional("Cũ"), interviewAt: past, interviewPlaceEnc: null }),
      );
      const r = await updateApplicationStatusAction(input({ note: "Mới", interviewAt: "2026-12-10T09:00" }));
      expect(r).toMatchObject({ ok: true });
      expect(mocks.notifyApplicantOfStatus).not.toHaveBeenCalled();
    });

    it("đổi giờ hẹn khi trạng thái vẫn là phỏng vấn thì báo ứng viên giờ mới", async () => {
      const { local } = future();
      mocks.getApplicationForEmployer.mockResolvedValue(
        app({
          status: "INTERVIEW",
          statusNoteEnc: encryptOptional("Hẹn 9h thứ Hai."),
          interviewAt: new Date("2030-01-01T00:00:00Z"),
        }),
      );
      await updateApplicationStatusAction(input({ interviewAt: local }));
      expect(mocks.notifyApplicantOfStatus).toHaveBeenCalledTimes(1);
    });
  });

  it("ghi chú để trống thì lưu null (xoá ghi chú cũ)", async () => {
    await updateApplicationStatusAction(input({ note: "" }));
    expect(mocks.setApplicationStatus.mock.calls[0]![2]).toBeNull();
  });

  it("chỉ sửa ghi chú, trạng thái giữ nguyên: lưu nhưng KHÔNG gửi email nữa cho ứng viên", async () => {
    mocks.getApplicationForEmployer.mockResolvedValue(
      app({ status: "INTERVIEW", statusNoteEnc: encryptOptional("Cũ") }),
    );
    const r = await updateApplicationStatusAction(input({ note: "Dời sang 10h thứ Hai." }));
    expect(r).toMatchObject({ ok: true });
    expect(mocks.setApplicationStatus).toHaveBeenCalledTimes(1);
    expect(mocks.audit).toHaveBeenCalledTimes(1);
    expect(mocks.notifyApplicantOfStatus).not.toHaveBeenCalled();
  });

  it("không thay đổi gì so với hiện tại: báo lại, không ghi, không tốn hạn mức", async () => {
    mocks.getApplicationForEmployer.mockResolvedValue(
      app({ status: "INTERVIEW", statusNoteEnc: encryptOptional("Hẹn 9h thứ Hai.") }),
    );
    const r = await updateApplicationStatusAction(input());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("chưa có gì thay đổi") });
    expect(mocks.hitRateLimit).not.toHaveBeenCalled();
    untouched();
  });

  describe("lý do từ chối và đề nghị làm việc", () => {
    const REASONS = ["Chưa đủ kinh nghiệm cho vị trí", "Vị trí đã tuyển đủ người"];
    beforeEach(() => {
      mocks.loadHiringGate.mockResolvedValue({ docsReady: true, rejectReasons: REASONS, screeningMax: 3 });
    });
    const details = () =>
      mocks.setApplicationStatus.mock.calls[0]![3] as { rejectReasonEnc?: string; offerEnc?: string };

    it("chuyển sang 'Chưa phù hợp' phải chọn một lý do trong danh mục", async () => {
      const none = await updateApplicationStatusAction(input({ status: "REJECTED" }));
      expect(none).toMatchObject({ ok: false, fieldErrors: { rejectReason: expect.any(String) } });
      const other = await updateApplicationStatusAction(input({ status: "REJECTED", rejectReason: "Lý do tự đặt" }));
      expect(other).toMatchObject({ ok: false, fieldErrors: { rejectReason: expect.any(String) } });
      untouched();
    });

    it("lý do được mã hoá; nhật ký chỉ ghi là có lý do", async () => {
      const r = await updateApplicationStatusAction(input({ status: "REJECTED", rejectReason: REASONS[0] }));
      expect(r).toMatchObject({ ok: true });
      expect(details().rejectReasonEnc).not.toContain("kinh nghiệm");
      expect(decryptOptional(details().rejectReasonEnc)).toBe(REASONS[0]);
      expect(mocks.audit.mock.calls[0]![0].meta).toMatchObject({ reason: true });
      expect(JSON.stringify(mocks.audit.mock.calls)).not.toContain("kinh nghiệm");
    });

    it("lý do đã lưu được giữ dù Admin đã bỏ khỏi danh mục", async () => {
      mocks.getApplicationForEmployer.mockResolvedValue(
        app({ status: "REJECTED", rejectReasonEnc: encryptOptional("Lý do cũ") }),
      );
      const r = await updateApplicationStatusAction(input({ status: "REJECTED", note: "Cảm ơn bạn." }));
      expect(r).toMatchObject({ ok: true });
      expect(decryptOptional(details().rejectReasonEnc)).toBe("Lý do cũ");
    });

    it("sang trạng thái khác thì không lưu lý do dù form gửi lên", async () => {
      await updateApplicationStatusAction(input({ status: "SHORTLISTED", rejectReason: REASONS[0] }));
      expect(details().rejectReasonEnc).toBeUndefined();
    });

    it("mức lương đề nghị và ngày đi làm: mã hoá, báo ứng viên, nhật ký không có con số", async () => {
      const r = await updateApplicationStatusAction(input({ status: "OFFERED", offerSalary: "18,5" }));
      expect(r).toMatchObject({ ok: true });
      expect(details().offerEnc).not.toContain("18.5");
      expect(decryptOptional(details().offerEnc)).toContain("18.5");
      expect(mocks.audit.mock.calls[0]![0].meta).toMatchObject({ offer: true });
      expect(JSON.stringify(mocks.audit.mock.calls)).not.toContain("18");
      expect(mocks.notifyApplicantOfStatus).toHaveBeenCalledTimes(1);
    });

    it("mức lương không hợp lệ: báo đúng ô, không ghi", async () => {
      const r = await updateApplicationStatusAction(input({ status: "OFFERED", offerSalary: "rất cao" }));
      expect(r).toMatchObject({ ok: false, fieldErrors: { offerSalary: expect.any(String) } });
      untouched();
    });

    it("văn bản chưa đủ mới: không thu lý do hay mức lương", async () => {
      mocks.loadHiringGate.mockResolvedValue({ docsReady: false, rejectReasons: [], screeningMax: 0 });
      await updateApplicationStatusAction(input({ status: "OFFERED", offerSalary: "18" }));
      expect(details().offerEnc).toBeUndefined();
    });
  });

  it("chưa đăng nhập: không đụng tới dữ liệu", async () => {
    mocks.assertUser.mockRejectedValue(new Error("unauthenticated"));
    const r = await updateApplicationStatusAction(input());
    expect(r.ok).toBe(false);
    expect(mocks.getApplicationForEmployer).not.toHaveBeenCalled();
    untouched();
  });

  it("hồ sơ của tin người khác hoặc không tồn tại: cùng một câu 'không tìm thấy' (không lộ hồ sơ có thật)", async () => {
    mocks.assertUser.mockResolvedValue({ id: "stranger" });
    const other = await updateApplicationStatusAction(input());
    mocks.assertUser.mockResolvedValue({ id: "employer" });
    mocks.getApplicationForEmployer.mockResolvedValue(null);
    const missing = await updateApplicationStatusAction(input());
    expect(other).toEqual(missing);
    expect(other).toMatchObject({ ok: false, error: "Không tìm thấy hồ sơ này." });
    untouched();
  });

  it("chính ứng viên (không phải chủ tin) không đổi được trạng thái hồ sơ của mình", async () => {
    mocks.assertUser.mockResolvedValue({ id: "candidate" });
    const r = await updateApplicationStatusAction(input());
    expect(r).toMatchObject({ ok: false, error: "Không tìm thấy hồ sơ này." });
    untouched();
  });

  it("quản trị viên không được xem hay đổi hồ sơ ứng viên như một doanh nghiệp", async () => {
    mocks.assertUser.mockResolvedValue({ id: "admin", role: "ADMIN" });
    const r = await updateApplicationStatusAction(input());
    expect(r).toMatchObject({ ok: false, error: "Không tìm thấy hồ sơ này." });
    untouched();
  });

  it("doanh nghiệp chưa được xác minh: không đổi được trạng thái", async () => {
    mocks.getApplicationForEmployer.mockResolvedValue(app({}, { verifiedAt: null }));
    const r = await updateApplicationStatusAction(input());
    expect(r).toMatchObject({ ok: false, error: EMPLOYER_UNVERIFIED_MESSAGE });
    untouched();
  });

  it("công tắc khẩn cấp (applicationViewEnabled) tắt: dừng ngay", async () => {
    mocks.getSetting.mockResolvedValue({ applicationViewEnabled: false });
    const r = await updateApplicationStatusAction(input());
    expect(r).toMatchObject({ ok: false, error: VIEW_DISABLED_MESSAGE });
    untouched();
  });

  it("tài khoản người đăng bị khoá: không xem được nên không đổi được", async () => {
    mocks.getApplicationForEmployer.mockResolvedValue(app({}, { owner: { status: "SUSPENDED" } }));
    const r = await updateApplicationStatusAction(input());
    expect(r).toMatchObject({ ok: false, error: "Không tìm thấy hồ sơ này." });
    untouched();
  });

  it("ứng viên đã xoá tài khoản (chờ job xoá cứng): doanh nghiệp không đổi được trạng thái, không gửi email", async () => {
    mocks.getApplicationForEmployer.mockResolvedValue(app({ applicant: { status: "DELETED" } }));
    const r = await updateApplicationStatusAction(input());
    expect(r).toMatchObject({ ok: false, error: "Không tìm thấy hồ sơ này." });
    untouched();
  });

  it("doanh nghiệp chưa đồng ý bản Điều khoản / Chính sách bảo mật mới: dừng trước khi ghi, báo cách đồng ý lại", async () => {
    mocks.needsReconsent.mockResolvedValue([{ type: "TERMS", version: "1.4.0", title: "Điều khoản", summary: null }]);
    const r = await updateApplicationStatusAction(input());
    expect(r).toMatchObject({ ok: false, error: RECONSENT_MESSAGE });
    expect(mocks.hitRateLimit).not.toHaveBeenCalled();
    untouched();
  });

  it("hồ sơ đã rút: không đổi được trạng thái", async () => {
    mocks.getApplicationForEmployer.mockResolvedValue(app({ status: "WITHDRAWN" }));
    const r = await updateApplicationStatusAction(input());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("rút hồ sơ") });
    untouched();
  });

  it("ứng viên rút hồ sơ đúng lúc ghi: lỗi từ tầng dữ liệu được báo, không audit, không gửi email", async () => {
    const { ActionError } = await import("@/lib/action");
    mocks.setApplicationStatus.mockRejectedValue(
      new ActionError("Ứng viên đã rút hồ sơ này nên bạn không cập nhật được."),
    );
    const r = await updateApplicationStatusAction(input());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("rút hồ sơ") });
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.notifyApplicantOfStatus).not.toHaveBeenCalled();
  });

  it("vượt hạn mức đổi trạng thái mỗi ngày: từ chối trước khi ghi", async () => {
    mocks.hitRateLimit.mockResolvedValue({ ok: false, count: 1001, limit: 1000, retryAfterSec: 3600 });
    const r = await updateApplicationStatusAction(input());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("quá nhiều") });
    untouched();
  });

  it.each([
    ["trạng thái không được đặt", { status: "WITHDRAWN" }],
    ["trạng thái lạ", { status: "DELETED" }],
    ["mã hồ sơ sai dạng", { id: "../etc" }],
    ["ghi chú quá dài", { note: "a".repeat(301) }],
    ["ghi chú có link", { note: "Xem https://congty.vn/lich" }],
    ["ghi chú thu tiền", { note: "Bạn đặt cọc 500.000đ giữ chỗ phỏng vấn" }],
    ["ghi chú có số giấy tờ", { note: "Mang theo CCCD 012345678901" }],
  ])("dữ liệu sai (%s): từ chối trước khi đọc DB, không ghi gì", async (_name, patch) => {
    const r = await updateApplicationStatusAction(input(patch));
    expect(r.ok).toBe(false);
    expect(mocks.getApplicationForEmployer).not.toHaveBeenCalled();
    untouched();
  });

  it("ghi chú có số giấy tờ: báo đúng câu của hệ thống", async () => {
    const r = await updateApplicationStatusAction(input({ note: "Mang theo CCCD 012345678901" }));
    expect(r).toMatchObject({ ok: false, fieldErrors: { note: ID_NUMBER_MESSAGE } });
  });

  it("đầu vào không phải object: từ chối", async () => {
    for (const bad of [null, undefined, "x", 5, []]) {
      const r = await updateApplicationStatusAction(bad);
      expect(r.ok).toBe(false);
    }
    untouched();
  });

  it("lấy tên vị trí và công ty từ hồ sơ đã lưu lúc nộp; hồ sơ cũ chưa có thì dùng tên hiện tại của tin", async () => {
    mocks.getApplicationForEmployer.mockResolvedValue(app({ postingTitle: "", companyName: "" }));
    await updateApplicationStatusAction(input({ status: "OFFERED" }));
    expect(mocks.notifyApplicantOfStatus.mock.calls[0]![0]).toMatchObject({
      postingTitle: "Kế toán tổng hợp",
      companyName: "Công ty Ví Dụ",
    });
  });
});
