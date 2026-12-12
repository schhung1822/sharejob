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
      meta: { postingId: "post1", from: "SUBMITTED", to: "INTERVIEW" },
    });
    expect(JSON.stringify(mocks.audit.mock.calls)).not.toContain("Hẹn");

    expect(mocks.notifyApplicantOfStatus).toHaveBeenCalledWith(
      { id: ID, applicantId: "candidate", postingTitle: "Kế toán tổng hợp", companyName: "Công ty Ví Dụ" },
      "INTERVIEW",
    );
    expect(mocks.hitRateLimit).toHaveBeenCalledWith("apply-set:employer", "day", 1000);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/tin-tuyen-dung/post1/ho-so");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/ung-tuyen");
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
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("chưa thay đổi") });
    expect(mocks.hitRateLimit).not.toHaveBeenCalled();
    untouched();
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
