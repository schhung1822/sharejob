import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActionError } from "@/lib/action";
import { encrypt } from "@/lib/crypto";
import { RECONSENT_MESSAGE } from "@/lib/job-application";

const mocks = vi.hoisted(() => ({
  getViewer: vi.fn(),
  getApplicationWithFile: vi.fn(),
  getSetting: vi.fn(),
  countAccessToday: vi.fn(),
  recordAccess: vi.fn(),
  needsReconsent: vi.fn(),
}));

vi.mock("@/server/auth/session", () => ({ getViewer: mocks.getViewer }));
vi.mock("@/server/legal", () => ({ needsReconsent: mocks.needsReconsent }));
vi.mock("@/server/settings", () => ({ getSetting: mocks.getSetting }));
vi.mock("@/server/jobapply/repo", () => ({ getApplicationWithFile: mocks.getApplicationWithFile }));
vi.mock("@/server/jobapply/employer", () => ({
  countAccessToday: mocks.countAccessToday,
  recordAccess: mocks.recordAccess,
}));

import { GET } from "@/app/api/ung-tuyen/[id]/pdf/route";

const PDF = Buffer.from("%PDF-1.7 ban chup CV da gui");
const ID = "cmapp0000000000000000001";

const application = (patch: Record<string, unknown> = {}, employer: Record<string, unknown> = {}) => ({
  id: ID,
  applicantId: "u1",
  status: "SUBMITTED",
  cvTitle: "CV Kế toán tổng hợp",
  applicant: { status: "ACTIVE" },
  file: { dataEnc: encrypt(PDF.toString("base64")) },
  posting: {
    id: "post1",
    employer: {
      ownerId: "employer-user",
      verifiedAt: new Date("2026-12-01T00:00:00Z"),
      owner: { status: "ACTIVE" },
      ...employer,
    },
  },
  ...patch,
});
const call = (id = ID, query = "") =>
  GET(new Request(`http://localhost/api/ung-tuyen/${id}/pdf${query}`), { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getViewer.mockResolvedValue({ id: "u1", admin: null });
  mocks.getApplicationWithFile.mockResolvedValue(application());
  mocks.getSetting.mockResolvedValue({ applicationViewEnabled: true, applicationViewMaxPerDay: 200 });
  mocks.countAccessToday.mockResolvedValue(0);
  mocks.recordAccess.mockResolvedValue(undefined);
  mocks.needsReconsent.mockResolvedValue([]);
});

describe("route tải bản CV đã gửi - ứng viên", () => {
  it("ứng viên đã nộp tải được đúng bản đã lưu, với header an toàn và không cache", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="Ho-so-ung-tuyen-cv-ke-toan-tong-hop.pdf"',
    );
    expect(Buffer.from(await res.arrayBuffer()).equals(PDF)).toBe(true);
  });

  it("ứng viên xem lại bản của mình không bị ghi nhật ký, không bị giới hạn, kể cả khi công tắc xem hồ sơ của doanh nghiệp tắt", async () => {
    mocks.getSetting.mockResolvedValue({ applicationViewEnabled: false, applicationViewMaxPerDay: 10 });
    mocks.countAccessToday.mockResolvedValue(999);
    expect((await call(ID, "?xem=1")).status).toBe(200);
    expect(mocks.recordAccess).not.toHaveBeenCalled();
    expect(mocks.countAccessToday).not.toHaveBeenCalled();
  });

  it("?xem=1 mở ngay trong trình duyệt", async () => {
    const res = await call(ID, "?xem=1");
    expect(res.headers.get("content-disposition")).toMatch(/^inline;/);
  });

  it("chưa đăng nhập: 401, không đọc dữ liệu", async () => {
    mocks.getViewer.mockResolvedValue(null);
    expect((await call()).status).toBe(401);
    expect(mocks.getApplicationWithFile).not.toHaveBeenCalled();
  });

  it("mã không đúng dạng: 404 mà không truy vấn", async () => {
    for (const id of ["abc", "../../etc/passwd", "a".repeat(41)]) expect((await call(id)).status).toBe(404);
    expect(mocks.getApplicationWithFile).not.toHaveBeenCalled();
  });

  it("hồ sơ không tồn tại: 404", async () => {
    mocks.getApplicationWithFile.mockResolvedValue(null);
    expect((await call()).status).toBe(404);
  });

  it("hồ sơ đã rút (bản PDF đã bị xoá): 410 và chỉ chủ hồ sơ hoặc chủ tin biết điều này", async () => {
    mocks.getApplicationWithFile.mockResolvedValue(application({ file: null, status: "WITHDRAWN" }));
    const res = await call();
    expect(res.status).toBe(410);
    expect((await res.json()).error).toContain("đã được rút");
    // Người khác hỏi hồ sơ đã rút vẫn chỉ nhận 404
    mocks.getViewer.mockResolvedValue({ id: "u2", admin: null });
    expect((await call()).status).toBe(404);
  });

  it("dữ liệu mã hoá hỏng: 500 chung, không lộ chi tiết", async () => {
    mocks.getApplicationWithFile.mockResolvedValue(application({ file: { dataEnc: "v1:xx:yy:zz" } }));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await call();
    err.mockRestore();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("v1:");
  });
});

describe("route tải bản CV đã gửi - người không có quyền", () => {
  it("hồ sơ của người khác: 404 như hồ sơ không tồn tại (kể cả quản trị viên), không trả nội dung", async () => {
    mocks.getViewer.mockResolvedValue({ id: "stranger", admin: null });
    const res = await call();
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toMatch(/json/);
    expect(JSON.stringify(await res.json())).not.toContain("PDF");
    mocks.getViewer.mockResolvedValue({ id: "admin1", admin: { role: "OWNER", totpEnabled: true } });
    expect((await call()).status).toBe(404);
    expect(mocks.recordAccess).not.toHaveBeenCalled();
  });

  it("doanh nghiệp của tin khác (đã xác minh nhưng không phải chủ tin này): 404", async () => {
    mocks.getViewer.mockResolvedValue({ id: "other-employer", admin: null });
    expect((await call()).status).toBe(404);
  });
});

describe("route tải bản CV đã gửi - doanh nghiệp (chủ tin)", () => {
  beforeEach(() => {
    mocks.getViewer.mockResolvedValue({ id: "employer-user", admin: null });
  });

  it("xem CV: trả đúng bản, ghi nhật ký VIEW trước khi trả file", async () => {
    const res = await call(ID, "?xem=1");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toMatch(/^inline;/);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(Buffer.from(await res.arrayBuffer()).equals(PDF)).toBe(true);
    expect(mocks.recordAccess).toHaveBeenCalledWith(ID, "employer-user", "VIEW");
  });

  it("tải CV: ghi nhật ký DOWNLOAD", async () => {
    const res = await call();
    expect(res.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(mocks.recordAccess).toHaveBeenCalledWith(ID, "employer-user", "DOWNLOAD");
  });

  it("doanh nghiệp chưa xác minh: 403 kèm lý do cho chủ tin, không trả file, không ghi nhật ký", async () => {
    mocks.getApplicationWithFile.mockResolvedValue(application({}, { verifiedAt: null }));
    const res = await call();
    expect(res.status).toBe(403);
    expect((await res.json()).error).toContain("chưa được sharejob.vn xác minh");
    expect(mocks.recordAccess).not.toHaveBeenCalled();
  });

  it("công tắc khẩn cấp xem hồ sơ đang tắt: 403, không trả file", async () => {
    mocks.getSetting.mockResolvedValue({ applicationViewEnabled: false, applicationViewMaxPerDay: 200 });
    const res = await call();
    expect(res.status).toBe(403);
    expect((await res.json()).error).toContain("tạm ngừng cho doanh nghiệp xem hồ sơ");
    expect(mocks.recordAccess).not.toHaveBeenCalled();
  });

  it("tài khoản đăng tin bị khoá: không xem được (404, không lộ lý do)", async () => {
    mocks.getApplicationWithFile.mockResolvedValue(application({}, { owner: { status: "LOCKED" } }));
    expect((await call()).status).toBe(404);
    expect(mocks.recordAccess).not.toHaveBeenCalled();
  });

  it("ứng viên đã xoá tài khoản (chờ job xoá cứng): doanh nghiệp không xem được (404), không ghi nhật ký", async () => {
    mocks.getApplicationWithFile.mockResolvedValue(application({ applicant: { status: "DELETED" } }));
    const res = await call();
    expect(res.status).toBe(404);
    expect(mocks.recordAccess).not.toHaveBeenCalled();
  });

  it("doanh nghiệp chưa đồng ý bản Điều khoản / Chính sách bảo mật mới: 403 kèm cách đồng ý lại, không trả file, không ghi nhật ký", async () => {
    mocks.needsReconsent.mockResolvedValue([
      { type: "PRIVACY", version: "1.4.0", title: "Chính sách bảo mật", summary: null },
    ]);
    const res = await call(ID, "?xem=1");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: RECONSENT_MESSAGE });
    expect(mocks.recordAccess).not.toHaveBeenCalled();
    expect(mocks.countAccessToday).not.toHaveBeenCalled();
  });

  it("ứng viên không bị bắt đồng ý lại để xem lại CV của chính mình", async () => {
    mocks.getViewer.mockResolvedValue({ id: "u1", admin: null });
    mocks.needsReconsent.mockResolvedValue([{ type: "TERMS", version: "1.4.0", title: "Điều khoản", summary: null }]);
    expect((await call()).status).toBe(200);
    expect(mocks.needsReconsent).not.toHaveBeenCalled();
  });

  it("hồ sơ đã rút: 410 cho chủ tin, không ghi nhật ký", async () => {
    mocks.getApplicationWithFile.mockResolvedValue(application({ status: "WITHDRAWN", file: null }));
    const res = await call();
    expect(res.status).toBe(410);
    expect(mocks.recordAccess).not.toHaveBeenCalled();
  });

  it("đủ hạn mức xem/tải trong ngày: 429, không trả file, không ghi thêm", async () => {
    mocks.countAccessToday.mockResolvedValue(200);
    const res = await call();
    expect(res.status).toBe(429);
    expect((await res.json()).error).toContain("200 bản CV");
    expect(mocks.recordAccess).not.toHaveBeenCalled();
  });

  it("hạn mức lấy từ cài đặt (applicationViewMaxPerDay)", async () => {
    mocks.getSetting.mockResolvedValue({ applicationViewEnabled: true, applicationViewMaxPerDay: 15 });
    mocks.countAccessToday.mockResolvedValue(14);
    expect((await call()).status).toBe(200);
    mocks.countAccessToday.mockResolvedValue(15);
    expect((await call()).status).toBe(429);
  });

  it("không ghi được nhật ký: không trả file (500 chung)", async () => {
    mocks.recordAccess.mockRejectedValue(new Error("db down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await call();
    err.mockRestore();
    expect(res.status).toBe(500);
    expect(res.headers.get("content-type")).toMatch(/json/);
  });

  it("ứng viên rút hồ sơ đúng lúc đang mở: 410, không trả file", async () => {
    mocks.recordAccess.mockRejectedValue(new ActionError("Ứng viên đã rút hồ sơ này."));
    expect((await call()).status).toBe(410);
  });
});
