import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActionError } from "@/lib/action";
import { decrypt, decryptOptional } from "@/lib/crypto";
import {
  APPLICATION_CONSENT_CHANGED_MESSAGE,
  APPLICATION_DOCS_OUTDATED_MESSAGE,
  APPLY_BLOCK_MESSAGES,
  buildApplicationConsent,
} from "@/lib/job-application";
import { ID_NUMBER_MESSAGE } from "@/lib/sensitive-id";

const mocks = vi.hoisted(() => ({
  assertUser: vi.fn(),
  getSetting: vi.fn(),
  getApplyTarget: vi.fn(),
  getOwnApplicationFor: vi.fn(),
  countApplicationsToday: vi.fn(),
  saveApplication: vi.fn(),
  withdrawApplication: vi.fn(),
  cvFindFirst: vi.fn(),
  renderCvDocument: vi.fn(),
  readContent: vi.fn(),
  notifyEmployerOfApplication: vi.fn(),
  notifyEmployerOfWithdrawal: vi.fn(),
  htmlToPdf: vi.fn(),
  hitRateLimit: vi.fn(),
  refundRateLimit: vi.fn(),
  audit: vi.fn(),
  getPublishedDoc: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/db", () => ({ db: { cvDocument: { findFirst: mocks.cvFindFirst } } }));
vi.mock("@/server/auth/session", () => ({ assertUser: mocks.assertUser }));
vi.mock("@/server/settings", () => ({ getSetting: mocks.getSetting }));
vi.mock("@/server/audit", () => ({ audit: mocks.audit }));
vi.mock("@/server/legal", async () => {
  const { createHash } = await import("node:crypto");
  return {
    getPublishedDoc: mocks.getPublishedDoc,
    hashContent: (s: string) => createHash("sha256").update(s).digest("hex"),
  };
});
vi.mock("@/server/rate-limit", () => ({
  hitRateLimit: mocks.hitRateLimit,
  refundRateLimit: mocks.refundRateLimit,
}));
vi.mock("@/server/cv/pipeline", () => ({
  renderCvDocument: mocks.renderCvDocument,
  readContent: mocks.readContent,
}));
vi.mock("@/server/jobapply/notify", () => ({
  notifyEmployerOfApplication: mocks.notifyEmployerOfApplication,
  notifyEmployerOfWithdrawal: mocks.notifyEmployerOfWithdrawal,
}));
vi.mock("@/server/cv/pdf", () => {
  class PdfBusyError extends Error {}
  return { htmlToPdf: mocks.htmlToPdf, PdfBusyError };
});
vi.mock("@/server/jobapply/repo", () => ({
  getApplyTarget: mocks.getApplyTarget,
  getOwnApplicationFor: mocks.getOwnApplicationFor,
  countApplicationsToday: mocks.countApplicationsToday,
  saveApplication: mocks.saveApplication,
  withdrawApplication: mocks.withdrawApplication,
}));

import { PdfBusyError } from "@/server/cv/pdf";
import { applyToJobAction, withdrawApplicationAction } from "@/server/jobapply/actions";

const FUTURE = new Date(Date.now() + 10 * 86_400_000);
const PDF = Buffer.from("%PDF-1.7 fake pdf bytes");
const docVersions: Record<string, string | null> = { TERMS: "1.4.0", PRIVACY: "1.4.2" };
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
/** Câu đồng ý mà form hiển thị với dữ liệu mặc định của test. */
const CONSENT_TEXT = buildApplicationConsent({
  company: "Công ty Ví Dụ",
  jobTitle: "Kế toán tổng hợp",
  cvTitle: "CV Kế toán",
  retentionDays: 180,
});

const target = (patch: Record<string, unknown> = {}) => ({
  id: "post1",
  slug: "ke-toan-abc12345",
  title: "Kế toán tổng hợp",
  status: "PUBLISHED",
  deadline: FUTURE,
  acceptApplications: true,
  companyName: "Công ty Ví Dụ",
  ownerId: "employer-user",
  ownerStatus: "ACTIVE",
  employerVerified: true,
  ...patch,
});
const cv = (patch: Record<string, unknown> = {}) => ({
  id: "cmcv0000000000000000001",
  userId: "u1",
  status: "READY",
  title: "CV Kế toán",
  ...patch,
});
const input = (patch: Record<string, unknown> = {}) => ({
  slug: "ke-toan-abc12345",
  cvId: "cmcv0000000000000000001",
  message: "Em rất mong được trao đổi thêm.",
  consentShare: true,
  consentText: CONSENT_TEXT,
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertUser.mockResolvedValue({ id: "u1" });
  mocks.getSetting.mockResolvedValue({ applicationsEnabled: true, applicationMaxPerDay: 20, retentionDays: 180 });
  mocks.getApplyTarget.mockResolvedValue(target());
  mocks.getOwnApplicationFor.mockResolvedValue(null);
  mocks.countApplicationsToday.mockResolvedValue(0);
  mocks.cvFindFirst.mockResolvedValue(cv());
  mocks.hitRateLimit.mockResolvedValue({ ok: true, count: 1, limit: 20, retryAfterSec: 0 });
  mocks.renderCvDocument.mockResolvedValue("<html>cv</html>");
  mocks.htmlToPdf.mockResolvedValue(PDF);
  mocks.readContent.mockReturnValue({ profile: { fullName: "  Nguyễn Văn An " } });
  mocks.getPublishedDoc.mockImplementation(async (type: string) =>
    docVersions[type] ? { type, version: docVersions[type], contentHash: `hash-${type}` } : null,
  );
  docVersions.TERMS = "1.4.0";
  docVersions.PRIVACY = "1.4.2";
  mocks.saveApplication.mockResolvedValue({ id: "app1", resubmitted: false });
});

const nothingSaved = () => {
  expect(mocks.saveApplication).not.toHaveBeenCalled();
  expect(mocks.audit).not.toHaveBeenCalled();
};

describe("applyToJobAction - nộp hồ sơ", () => {
  it("nộp thành công: lưu bản PDF và lời nhắn đã mã hoá, ghi nhận đồng ý theo Chính sách bảo mật, nhật ký chỉ có mã", async () => {
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: true, data: { id: "app1" } });

    // Dựng PDF bằng đúng bộ dựng của trang tải CV (nhúng font)
    expect(mocks.renderCvDocument).toHaveBeenCalledWith(expect.objectContaining({ id: "cmcv0000000000000000001" }), {
      embedFonts: true,
    });
    const saved = mocks.saveApplication.mock.calls[0]![0] as {
      userId: string;
      postingId: string;
      cvId: string;
      cvTitle: string;
      messageEnc: string;
      fileEnc: string;
      applicantNameEnc: string;
    };
    expect(saved).toMatchObject({
      userId: "u1",
      postingId: "post1",
      cvId: "cmcv0000000000000000001",
      cvTitle: "CV Kế toán",
      // Bằng chứng: người nhận và nội dung đồng ý tại lúc nộp
      postingTitle: "Kế toán tổng hợp",
      companyName: "Công ty Ví Dụ",
      recipientId: "employer-user",
      consentHash: sha256(CONSENT_TEXT),
      termsVersion: "1.4.0",
      privacyVersion: "1.4.2",
    });
    // Không có dữ liệu cá nhân dạng rõ trong thứ được lưu
    expect(saved.fileEnc).not.toContain(PDF.toString("base64"));
    expect(saved.messageEnc).not.toContain("trao đổi");
    expect(Buffer.from(decrypt(saved.fileEnc), "base64").equals(PDF)).toBe(true);
    expect(decryptOptional(saved.messageEnc)).toBe("Em rất mong được trao đổi thêm.");
    // Họ tên trên CV được lưu mã hoá để doanh nghiệp nhận ra hồ sơ; báo người đăng có hồ sơ mới (không kèm thông tin ứng viên)
    expect(saved.applicantNameEnc).not.toContain("Nguyễn");
    expect(decryptOptional(saved.applicantNameEnc)).toBe("Nguyễn Văn An");
    expect(mocks.notifyEmployerOfApplication).toHaveBeenCalledWith("post1");

    expect(mocks.hitRateLimit).toHaveBeenCalledWith("apply:u1", "day", 20, { refundOnReject: true });
    expect(mocks.refundRateLimit).not.toHaveBeenCalled();
    expect(mocks.audit).toHaveBeenCalledTimes(1);
    expect(mocks.audit).toHaveBeenCalledWith({
      actorId: "u1",
      action: "jobapply.submit",
      targetType: "jobApplication",
      targetId: "app1",
      meta: { postingId: "post1" },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/ung-tuyen");
  });

  it("không có lời nhắn thì không lưu lời nhắn; nộp lại hồ sơ đã rút ghi nhật ký 'resubmit'", async () => {
    mocks.getOwnApplicationFor.mockResolvedValue({ id: "old", status: "WITHDRAWN" });
    mocks.saveApplication.mockResolvedValue({ id: "old", resubmitted: true });
    const r = await applyToJobAction(input({ message: "   " }));
    expect(r.ok).toBe(true);
    expect((mocks.saveApplication.mock.calls[0]![0] as { messageEnc: unknown }).messageEnc).toBeNull();
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "jobapply.resubmit", targetId: "old" }));
  });

  it("chưa đăng nhập: không đụng tới dữ liệu nào", async () => {
    mocks.assertUser.mockRejectedValue(new ActionError("Phiên đăng nhập đã hết hạn. Bạn đăng nhập lại nhé."));
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("đăng nhập") });
    expect(mocks.getSetting).not.toHaveBeenCalled();
    expect(mocks.cvFindFirst).not.toHaveBeenCalled();
    nothingSaved();
  });

  it("công tắc tổng tắt: từ chối ngay, không tra tin, không dựng PDF", async () => {
    mocks.getSetting.mockResolvedValue({ applicationsEnabled: false, applicationMaxPerDay: 20, retentionDays: 180 });
    const r = await applyToJobAction(input());
    expect(r).toEqual({ ok: false, error: APPLY_BLOCK_MESSAGES.disabled, fieldErrors: undefined });
    expect(mocks.getApplyTarget).not.toHaveBeenCalled();
    expect(mocks.renderCvDocument).not.toHaveBeenCalled();
    nothingSaved();
  });

  it("thiếu đồng ý chia sẻ: báo lỗi ở ô đồng ý, không dựng PDF, không lưu", async () => {
    for (const consentShare of [false, undefined, "true"]) {
      const r = await applyToJobAction(input({ consentShare }));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.fieldErrors).toHaveProperty("consentShare");
    }
    expect(mocks.renderCvDocument).not.toHaveBeenCalled();
    nothingSaved();
  });

  it("lời nhắn quá 1000 ký tự hoặc chứa số CCCD bị từ chối", async () => {
    const tooLong = await applyToJobAction(input({ message: "a".repeat(1001) }));
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.fieldErrors).toHaveProperty("message");
    const withId = await applyToJobAction(input({ message: "CCCD của em là 001234567890" }));
    expect(withId.ok).toBe(false);
    if (!withId.ok) expect(withId.fieldErrors?.message).toBe(ID_NUMBER_MESSAGE);
    nothingSaved();
  });

  it("dữ liệu lạ (không phải đối tượng) bị từ chối", async () => {
    for (const bad of [null, undefined, "x", 42, []]) {
      expect((await applyToJobAction(bad)).ok).toBe(false);
    }
    nothingSaved();
  });

  it("tin không tồn tại: báo không tìm thấy", async () => {
    mocks.getApplyTarget.mockResolvedValue(null);
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: "Không tìm thấy tin tuyển dụng này." });
    nothingSaved();
  });

  it("tin của chính mình: từ chối", async () => {
    mocks.getApplyTarget.mockResolvedValue(target({ ownerId: "u1" }));
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: APPLY_BLOCK_MESSAGES["own-posting"] });
    expect(mocks.renderCvDocument).not.toHaveBeenCalled();
    nothingSaved();
  });

  it.each([
    ["doanh nghiệp không bật nhận hồ sơ", { acceptApplications: false }, "not-accepting"],
    ["tin chờ duyệt", { status: "PENDING" }, "not-published"],
    ["tin hết hạn", { deadline: new Date(Date.now() - 1000) }, "expired"],
    ["tài khoản đăng tin bị khoá", { ownerStatus: "LOCKED" }, "owner-inactive"],
  ] as const)("%s: từ chối", async (_name, patch, reason) => {
    mocks.getApplyTarget.mockResolvedValue(target(patch));
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: APPLY_BLOCK_MESSAGES[reason] });
    nothingSaved();
  });

  it("đã nộp rồi (còn hiệu lực): không nộp lần hai", async () => {
    for (const status of ["SUBMITTED", "VIEWED", "REJECTED", "HIRED"]) {
      mocks.getOwnApplicationFor.mockResolvedValue({ id: "a", status });
      const r = await applyToJobAction(input());
      expect(r, status).toMatchObject({ ok: false, error: expect.stringContaining("đã nộp hồ sơ cho tin này") });
    }
    expect(mocks.renderCvDocument).not.toHaveBeenCalled();
    nothingSaved();
  });

  it("CV của người khác (hoặc không tồn tại): chỉ tra CV theo chủ sở hữu và báo lỗi như nhau", async () => {
    mocks.cvFindFirst.mockResolvedValue(null);
    const r = await applyToJobAction(input({ cvId: "cmcv9999999999999999999" }));
    expect(r).toMatchObject({ ok: false, error: "Không tìm thấy CV này.", fieldErrors: { cvId: expect.any(String) } });
    // Điều kiện sở hữu nằm ngay trong truy vấn - không đọc CV rồi mới so sánh
    expect(mocks.cvFindFirst).toHaveBeenCalledWith({ where: { id: "cmcv9999999999999999999", userId: "u1" } });
    expect(mocks.renderCvDocument).not.toHaveBeenCalled();
    nothingSaved();
  });

  it.each(["PENDING", "ANALYZING", "WAITING_TEMPLATE", "BUILDING", "FAILED"])(
    "CV chưa sẵn sàng (%s): từ chối",
    async (status) => {
      mocks.cvFindFirst.mockResolvedValue(cv({ status }));
      const r = await applyToJobAction(input());
      expect(r).toMatchObject({ ok: false, error: expect.stringContaining("chưa tạo xong") });
      expect(mocks.renderCvDocument).not.toHaveBeenCalled();
      nothingSaved();
    },
  );

  it("đủ hạn mức trong ngày (đếm từ cơ sở dữ liệu): từ chối trước khi dựng PDF", async () => {
    mocks.countApplicationsToday.mockResolvedValue(20);
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("20 hồ sơ hôm nay") });
    expect(mocks.hitRateLimit).not.toHaveBeenCalled();
    expect(mocks.renderCvDocument).not.toHaveBeenCalled();
    nothingSaved();
  });

  it("bộ đếm tần suất báo hết lượt: từ chối, không dựng PDF, không hoàn lượt (lượt bị từ chối đã tự hoàn)", async () => {
    mocks.hitRateLimit.mockResolvedValue({ ok: false, count: 20, limit: 20, retryAfterSec: 3600 });
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("tối đa mỗi ngày") });
    expect(mocks.renderCvDocument).not.toHaveBeenCalled();
    expect(mocks.refundRateLimit).not.toHaveBeenCalled();
    nothingSaved();
  });

  it("hạn mức lấy từ cài đặt (applicationMaxPerDay)", async () => {
    mocks.getSetting.mockResolvedValue({ applicationsEnabled: true, applicationMaxPerDay: 3, retentionDays: 180 });
    mocks.countApplicationsToday.mockResolvedValue(3);
    expect(await applyToJobAction(input())).toMatchObject({
      ok: false,
      error: expect.stringContaining("3 hồ sơ hôm nay"),
    });
    mocks.countApplicationsToday.mockResolvedValue(2);
    await applyToJobAction(input());
    expect(mocks.hitRateLimit).toHaveBeenCalledWith("apply:u1", "day", 3, { refundOnReject: true });
  });

  it("máy chủ đang bận tạo PDF: báo thử lại, chưa lưu gì và trả lại lượt", async () => {
    mocks.htmlToPdf.mockRejectedValue(new PdfBusyError());
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("thử lại sau ít giây") });
    nothingSaved();
    expect(mocks.refundRateLimit).toHaveBeenCalledWith("apply:u1", "day");
  });

  it("dựng PDF lỗi bất ngờ: báo chung, không lộ nội dung lỗi, chưa lưu gì", async () => {
    mocks.htmlToPdf.mockRejectedValue(new Error("Họ tên Nguyễn Văn A trong lỗi của trình duyệt"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Không tạo được bản PDF") });
    expect(JSON.stringify(r)).not.toContain("Nguyễn Văn A");
    // Nhật ký chỉ ghi loại lỗi
    expect(JSON.stringify(err.mock.calls)).not.toContain("Nguyễn Văn A");
    err.mockRestore();
    nothingSaved();
    expect(mocks.refundRateLimit).toHaveBeenCalled();
  });

  it("CV không dựng được HTML: báo lỗi, chưa lưu gì", async () => {
    mocks.renderCvDocument.mockResolvedValue(null);
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Không hiển thị được CV") });
    expect(mocks.htmlToPdf).not.toHaveBeenCalled();
    nothingSaved();
  });

  it("PDF quá nặng (trên 8 MB): từ chối", async () => {
    mocks.htmlToPdf.mockResolvedValue(Buffer.alloc(8 * 1024 * 1024 + 1));
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("nặng quá") });
    nothingSaved();
  });

  it("hai lần bấm nộp cùng lúc: lần sau bị chặn bởi khoá duy nhất, báo 'đã nộp' và trả lại lượt", async () => {
    mocks.saveApplication.mockRejectedValue(new ActionError("Bạn đã nộp hồ sơ cho tin này rồi."));
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("đã nộp hồ sơ cho tin này") });
    expect(mocks.refundRateLimit).toHaveBeenCalledWith("apply:u1", "day");
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("lỗi cơ sở dữ liệu khi lưu: báo chung, không lộ chi tiết, trả lại lượt", async () => {
    mocks.saveApplication.mockRejectedValue(new Error("connection refused 10.0.0.5"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await applyToJobAction(input());
    err.mockRestore();
    expect(r).toEqual({ ok: false, error: "Có lỗi xảy ra. Bạn thử lại sau ít phút nhé.", fieldErrors: undefined });
    expect(mocks.refundRateLimit).toHaveBeenCalled();
  });
});

describe("applyToJobAction - doanh nghiệp chưa xác minh", () => {
  it("doanh nghiệp chưa được quản trị viên xác minh: từ chối, chưa dựng PDF, chưa ghi gì, không báo ai", async () => {
    mocks.getApplyTarget.mockResolvedValue(target({ employerVerified: false }));
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: APPLY_BLOCK_MESSAGES["employer-unverified"] });
    expect(mocks.renderCvDocument).not.toHaveBeenCalled();
    expect(mocks.notifyEmployerOfApplication).not.toHaveBeenCalled();
    nothingSaved();
  });

  it("CV không có họ tên: vẫn nộp được, không lưu tên", async () => {
    mocks.readContent.mockReturnValue({ profile: { fullName: "   " } });
    expect((await applyToJobAction(input())).ok).toBe(true);
    expect((mocks.saveApplication.mock.calls[0]![0] as { applicantNameEnc: unknown }).applicantNameEnc).toBeNull();
  });

  it("lỗi khi báo người đăng không làm hỏng việc nộp (hàm báo tự nuốt lỗi)", async () => {
    mocks.notifyEmployerOfApplication.mockResolvedValue(undefined);
    expect((await applyToJobAction(input())).ok).toBe(true);
  });
});

describe("applyToJobAction - bằng chứng đồng ý và điều kiện văn bản pháp lý", () => {
  it.each([
    ["thiếu Điều khoản đã công bố", { TERMS: null }],
    ["thiếu Chính sách bảo mật đã công bố", { PRIVACY: null }],
    ["Điều khoản cũ hơn 1.4.0", { TERMS: "1.3.9" }],
    ["Chính sách bảo mật cũ hơn 1.4.0", { PRIVACY: "1.3.0" }],
    ["phiên bản không đọc được", { PRIVACY: "bản nháp" }],
    ["bản tiền phát hành 1.4.0-rc1", { TERMS: "1.4.0-rc1" }],
  ])("%s: từ chối với thông báo thân thiện, chưa dựng PDF, chưa ghi gì", async (_name, patch) => {
    Object.assign(docVersions, patch);
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: APPLICATION_DOCS_OUTDATED_MESSAGE });
    expect(mocks.cvFindFirst).not.toHaveBeenCalled();
    expect(mocks.hitRateLimit).not.toHaveBeenCalled();
    expect(mocks.renderCvDocument).not.toHaveBeenCalled();
    nothingSaved();
  });

  it("đủ bản 1.4.0 trở lên thì nhận, và lưu đúng phiên bản của từng văn bản", async () => {
    docVersions.TERMS = "1.10.0";
    docVersions.PRIVACY = "2.0.0";
    expect((await applyToJobAction(input())).ok).toBe(true);
    expect(mocks.saveApplication.mock.calls[0]![0]).toMatchObject({ termsVersion: "1.10.0", privacyVersion: "2.0.0" });
  });

  it("câu đồng ý do máy chủ dựng lại từ DB: lưu mã băm của câu ĐÓ, không phải thứ máy khách tự khai", async () => {
    mocks.getSetting.mockResolvedValue({ applicationsEnabled: true, applicationMaxPerDay: 20, retentionDays: 90 });
    mocks.getApplyTarget.mockResolvedValue(target({ title: "Kế toán trưởng", companyName: "Công ty Khác" }));
    mocks.cvFindFirst.mockResolvedValue(cv({ title: "CV Kế toán trưởng" }));
    const shown = buildApplicationConsent({
      company: "Công ty Khác",
      jobTitle: "Kế toán trưởng",
      cvTitle: "CV Kế toán trưởng",
      retentionDays: 90,
    });
    expect((await applyToJobAction(input({ consentText: shown }))).ok).toBe(true);
    const saved = mocks.saveApplication.mock.calls[0]![0] as {
      consentHash: string;
      postingTitle: string;
      companyName: string;
    };
    expect(saved.consentHash).toBe(sha256(shown));
    expect(saved).toMatchObject({ postingTitle: "Kế toán trưởng", companyName: "Công ty Khác" });
  });

  it.each([
    [
      "tên công ty đổi sau khi mở trang",
      () => mocks.getApplyTarget.mockResolvedValue(target({ companyName: "Công ty Mới" })),
    ],
    ["tên tin đổi", () => mocks.getApplyTarget.mockResolvedValue(target({ title: "Vị trí khác" }))],
    ["CV bị đổi tên", () => mocks.cvFindFirst.mockResolvedValue(cv({ title: "CV đã đổi tên" }))],
    [
      "thời hạn lưu đổi",
      () =>
        mocks.getSetting.mockResolvedValue({ applicationsEnabled: true, applicationMaxPerDay: 20, retentionDays: 60 }),
    ],
  ])("%s: câu đã hiển thị không còn khớp → báo tải lại, không dựng PDF, không ghi", async (_name, change) => {
    change();
    const r = await applyToJobAction(input());
    expect(r).toMatchObject({ ok: false, error: APPLICATION_CONSENT_CHANGED_MESSAGE });
    expect(mocks.hitRateLimit).not.toHaveBeenCalled();
    expect(mocks.renderCvDocument).not.toHaveBeenCalled();
    nothingSaved();
  });

  it("máy khách gửi câu đồng ý khác hẳn (hoặc rỗng): từ chối", async () => {
    for (const consentText of ["", "Tôi đồng ý.", CONSENT_TEXT + " "]) {
      expect((await applyToJobAction(input({ consentText }))).ok).toBe(false);
    }
    nothingSaved();
  });
});

describe("withdrawApplicationAction - rút hồ sơ", () => {
  it("rút hồ sơ của chính mình, ghi nhật ký chỉ có mã; không phụ thuộc công tắc tổng", async () => {
    mocks.getSetting.mockResolvedValue({ applicationsEnabled: false });
    mocks.withdrawApplication.mockResolvedValue({ postingId: "post1", employerOpened: false });
    const r = await withdrawApplicationAction("app1");
    expect(r.ok).toBe(true);
    // Doanh nghiệp chưa mở CV thì không có bản nào để nhắc xoá
    expect(mocks.notifyEmployerOfWithdrawal).not.toHaveBeenCalled();
    expect(mocks.withdrawApplication).toHaveBeenCalledWith("u1", "app1");
    expect(mocks.audit).toHaveBeenCalledWith({
      actorId: "u1",
      action: "jobapply.withdraw",
      targetType: "jobApplication",
      targetId: "app1",
      meta: { postingId: "post1" },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/ung-tuyen");
  });

  it("doanh nghiệp đã mở xem hoặc tải CV: báo họ xoá bản đã tải về (Điều khoản mục 4b.7)", async () => {
    mocks.withdrawApplication.mockResolvedValue({ postingId: "post1", employerOpened: true });
    expect((await withdrawApplicationAction("app1")).ok).toBe(true);
    expect(mocks.notifyEmployerOfWithdrawal).toHaveBeenCalledWith("post1");
  });

  it("chưa đăng nhập: không rút được", async () => {
    mocks.assertUser.mockRejectedValue(new ActionError("Phiên đăng nhập đã hết hạn. Bạn đăng nhập lại nhé."));
    expect((await withdrawApplicationAction("app1")).ok).toBe(false);
    expect(mocks.withdrawApplication).not.toHaveBeenCalled();
  });

  it("mã không hợp lệ bị từ chối; hồ sơ không phải của mình báo không tìm thấy", async () => {
    expect((await withdrawApplicationAction("")).ok).toBe(false);
    expect((await withdrawApplicationAction("x".repeat(41))).ok).toBe(false);
    expect(mocks.withdrawApplication).not.toHaveBeenCalled();
    mocks.withdrawApplication.mockRejectedValue(new ActionError("Không tìm thấy hồ sơ này, hoặc bạn đã rút rồi."));
    const r = await withdrawApplicationAction("app-cua-nguoi-khac");
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Không tìm thấy hồ sơ") });
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});
