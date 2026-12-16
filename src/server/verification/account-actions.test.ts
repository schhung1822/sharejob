import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActionError } from "@/lib/action";
import { PHONE_VERIFY_BUDGET_MESSAGE, accountPhoneConsentText } from "@/lib/phone-verify";

/** sendPhoneOtp theo mục đích: "account" (đợt 4) phải qua cổng + câu đồng ý có mã băm; "mcp" giữ nguyên luồng gốc. */

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const HASH = sha(accountPhoneConsentText("Công ty A"));

const { db, tx, issueOtp, deliverOtp, recordConsent, getSetting, loadTemplate, state } = vi.hoisted(() => {
  const tx = {
    user: { updateMany: vi.fn() },
    verificationCode: { updateMany: vi.fn() },
    consentRecord: { findFirst: vi.fn() },
  };
  const state = {
    viewer: { id: "user-1", email: "a@example.test", admin: null as null | { role: string }, roles: ["CANDIDATE"] },
    mcpEnabled: false,
    company: "Công ty A",
    phoneEnabled: true,
    privacy: { version: "1.6.0", contentHash: "policy-hash" } as { version: string; contentHash: string } | null,
  };
  return {
    state,
    tx,
    db: {
      user: { findFirst: vi.fn() },
      consentRecord: { findFirst: vi.fn() },
      $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    },
    issueOtp: vi.fn(),
    deliverOtp: vi.fn(),
    loadTemplate: vi.fn(),
    recordConsent: vi.fn(),
    getSetting: vi.fn(async (key: string) => {
      if (key === "mcp") return { enabled: state.mcpEnabled };
      if (key === "company") return { name: state.company };
      if (key === "accountVerification") return { phoneEnabled: state.phoneEnabled, dailyOtpBudget: 300 };
      return {};
    }),
  };
});

vi.mock("@/lib/db", () => ({ db }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/session", () => ({ assertUser: vi.fn(async () => state.viewer) }));
vi.mock("@/server/audit", () => ({ audit: vi.fn() }));
vi.mock("@/server/mcp/keys", () => ({ invalidateKeyCache: vi.fn() }));
vi.mock("@/server/legal", () => ({
  getPublishedDoc: vi.fn(async () => state.privacy),
  recordConsent,
  hashContent: (s: string) => createHash("sha256").update(s).digest("hex"),
}));
vi.mock("@/server/settings", () => ({ getSetting }));
vi.mock("@/server/messaging/send", () => ({ loadTemplate }));
vi.mock("./otp", async (orig) => ({ ...(await orig<typeof import("./otp")>()), issueOtp, discardOtp: vi.fn() }));
vi.mock("./deliver", () => ({ deliverOtp }));

import { removeVerifiedPhone, sendPhoneOtp } from "./actions";

const send = (extra: Record<string, unknown> = {}) =>
  sendPhoneOtp({ phone: "0912345678", consent: true, purpose: "account", consentHash: HASH, ...extra });

beforeEach(() => {
  vi.clearAllMocks();
  state.viewer = { id: "user-1", email: "a@example.test", admin: null, roles: ["CANDIDATE"] };
  state.mcpEnabled = false;
  state.company = "Công ty A";
  state.phoneEnabled = true;
  state.privacy = { version: "1.6.0", contentHash: "policy-hash" };
  db.user.findFirst.mockResolvedValue(null);
  db.consentRecord.findFirst.mockResolvedValue(null);
  issueOtp.mockResolvedValue({ id: "otp-1", code: "123456", expiresAt: new Date(), ttlMinutes: 5, cooldownSec: 60 });
  deliverOtp.mockResolvedValue(undefined);
  tx.user.updateMany.mockResolvedValue({ count: 1 });
  tx.verificationCode.updateMany.mockResolvedValue({ count: 0 });
  tx.consentRecord.findFirst.mockResolvedValue(null);
});

describe("sendPhoneOtp - xác minh tài khoản (account)", () => {
  it("cổng mở + đúng câu đồng ý: ghi đồng ý kèm mã băm câu đã đọc, áp trần gửi mã, rồi gửi mã", async () => {
    const r = await send();
    expect(r.ok).toBe(true);
    expect(recordConsent).toHaveBeenCalledWith(
      "user-1",
      "PHONE_VERIFICATION",
      true,
      { version: "1.6.0", contentHash: HASH },
      db,
      "account",
    );
    expect(issueOtp).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user-1", channel: "ZNS", dailyBudget: 300 }),
    );
    expect(deliverOtp).toHaveBeenCalledTimes(1);
  });

  it("công tắc Admin tắt → từ chối, không ghi đồng ý, không gửi mã (không tốn phí ZNS)", async () => {
    state.phoneEnabled = false;
    const r = await send();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("chưa mở") });
    expect(recordConsent).not.toHaveBeenCalled();
    expect(issueOtp).not.toHaveBeenCalled();
    expect(deliverOtp).not.toHaveBeenCalled();
  });

  it("chạy thật (production) mà mẫu ZNS phone_otp chưa dùng được → từ chối, không ghi đồng ý, không gửi mã", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      loadTemplate.mockResolvedValue(null); // chưa có mẫu
      const r = await send();
      expect(r).toMatchObject({ ok: false, error: expect.stringContaining("chưa mở") });
      expect(loadTemplate).toHaveBeenCalledWith({ key: "phone_otp" });
      expect(recordConsent).not.toHaveBeenCalled();
      expect(issueOtp).not.toHaveBeenCalled();
      expect(deliverOtp).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("chạy thật mà tên pháp nhân chưa điền → từ chối, không ghi đồng ý (câu đồng ý không được mang chữ giữ chỗ)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    state.company = "[Tên pháp nhân]";
    try {
      const r = await send();
      expect(r).toMatchObject({ ok: false, error: expect.stringContaining("chưa mở") });
      expect(recordConsent).not.toHaveBeenCalled();
      expect(issueOtp).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("chạy thật mà mẫu ZNS đã được Zalo duyệt → gửi bình thường", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      loadTemplate.mockResolvedValue({
        enabled: true,
        channel: "ZNS",
        subject: null,
        bodyHtml: null,
        znsTemplate: { status: "ENABLE", tag: "TRANSACTION", oa: { enabled: true } },
      });
      expect((await send()).ok).toBe(true);
      expect(deliverOtp).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("Chính sách bảo mật đã công bố chưa tới bản yêu cầu → từ chối dù công tắc bật", async () => {
    state.privacy = { version: "1.3.0", contentHash: "old" };
    expect((await send()).ok).toBe(false);
    state.privacy = null;
    expect((await send()).ok).toBe(false);
    expect(recordConsent).not.toHaveBeenCalled();
    expect(issueOtp).not.toHaveBeenCalled();
  });

  it("thiếu hoặc sai mã băm câu đồng ý (form cũ / bị sửa) → từ chối, không ghi đồng ý", async () => {
    for (const consentHash of [undefined, sha("câu khác"), "0".repeat(64)]) {
      const r = await send({ consentHash });
      expect(r).toMatchObject({ ok: false });
    }
    expect(recordConsent).not.toHaveBeenCalled();
    expect(issueOtp).not.toHaveBeenCalled();
  });

  it("mã băm không đúng dạng bị từ chối ngay từ bước kiểm tra dữ liệu", async () => {
    expect((await send({ consentHash: "không phải mã băm" })).ok).toBe(false);
    expect(issueOtp).not.toHaveBeenCalled();
  });

  it("chưa tích ô đồng ý → từ chối", async () => {
    expect((await send({ consent: false })).ok).toBe(false);
    expect(recordConsent).not.toHaveBeenCalled();
  });

  it("doanh nghiệp thuần (không có vai trò ứng viên / cộng tác viên) không dùng được; quản trị viên và cộng tác viên thì được", async () => {
    state.viewer.roles = ["EMPLOYER"];
    expect(await send()).toMatchObject({ ok: false, error: expect.stringContaining("ứng viên và cộng tác viên") });
    expect(issueOtp).not.toHaveBeenCalled();

    state.viewer.roles = ["COLLABORATOR"];
    expect((await send()).ok).toBe(true);

    state.viewer.roles = [];
    state.viewer.admin = { role: "owner" };
    expect((await send()).ok).toBe(true);
  });

  it("không ghi trùng khi đồng ý gần nhất còn hiệu lực và cùng nội dung; ghi lại khi nội dung khác", async () => {
    db.consentRecord.findFirst.mockResolvedValue({ granted: true, contentHash: HASH });
    expect((await send()).ok).toBe(true);
    expect(recordConsent).not.toHaveBeenCalled();

    // đồng ý trước đó là của luồng Kết nối AI (mã băm = văn bản chính sách) → vẫn phải ghi đồng ý cho mục đích mới
    db.consentRecord.findFirst.mockResolvedValue({ granted: true, contentHash: "policy-hash" });
    expect((await send()).ok).toBe(true);
    expect(recordConsent).toHaveBeenCalledTimes(1);

    // đã rút đồng ý (gỡ số) → ghi lại
    recordConsent.mockClear();
    db.consentRecord.findFirst.mockResolvedValue({ granted: false, contentHash: HASH });
    expect((await send()).ok).toBe(true);
    expect(recordConsent).toHaveBeenCalledTimes(1);
  });

  it("hệ thống đã đủ trần gửi mã trong ngày → báo lỗi tiếng Việt, không gửi tin", async () => {
    issueOtp.mockRejectedValue(new ActionError(PHONE_VERIFY_BUDGET_MESSAGE));
    const r = await send();
    expect(r).toMatchObject({ ok: false, error: PHONE_VERIFY_BUDGET_MESSAGE });
    expect(deliverOtp).not.toHaveBeenCalled();
  });

  it("số đã xác minh cho chính tài khoản → báo lỗi, không ghi đồng ý, không gửi mã", async () => {
    db.user.findFirst.mockResolvedValue({ id: "user-1" });
    const r = await send();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("cho tài khoản của bạn") });
    expect(recordConsent).not.toHaveBeenCalled();
    expect(issueOtp).not.toHaveBeenCalled();
  });
});

describe("sendPhoneOtp - Kết nối AI (mcp) giữ nguyên luồng gốc", () => {
  const sendMcp = () => sendPhoneOtp({ phone: "0912345678", consent: true });

  it("không qua cổng của xác minh tài khoản, không áp trần gửi mã, đồng ý gắn văn bản chính sách như cũ", async () => {
    state.mcpEnabled = true;
    state.phoneEnabled = false; // cổng xác minh tài khoản đóng cũng không ảnh hưởng
    const r = await sendMcp();
    expect(r.ok).toBe(true);
    expect(recordConsent).toHaveBeenCalledWith("user-1", "PHONE_VERIFICATION", true, state.privacy, db, undefined);
    expect(issueOtp).toHaveBeenCalledWith(expect.objectContaining({ dailyBudget: undefined }));
    expect(getSetting).not.toHaveBeenCalledWith("accountVerification");
  });

  it("Kết nối AI đang tắt → từ chối trước khi ghi đồng ý hay gửi mã", async () => {
    state.mcpEnabled = false;
    const r = await sendMcp();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Kết nối AI đang tạm tắt") });
    expect(recordConsent).not.toHaveBeenCalled();
    expect(issueOtp).not.toHaveBeenCalled();
  });
});

describe("removeVerifiedPhone - gỡ số là rút đồng ý", () => {
  it("xoá số, huỷ mã đang chờ và ghi bản rút CÙNG giao dịch, nối với đúng bản đồng ý gần nhất (mã băm + refId)", async () => {
    tx.consentRecord.findFirst.mockResolvedValue({ documentVersion: "1.6.0", contentHash: HASH, refId: "account" });
    const r = await removeVerifiedPhone();
    expect(r.ok).toBe(true);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { phoneVerifiedAt: null, verifiedPhoneEnc: null, verifiedPhoneHash: null } }),
    );
    expect(tx.verificationCode.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: "user-1", channel: "ZNS", consumedAt: null }),
      }),
    );
    // bản rút ghi bằng tx (không phải db), granted=false, cùng mã băm và refId với bản đồng ý
    expect(recordConsent).toHaveBeenCalledWith(
      "user-1",
      "PHONE_VERIFICATION",
      false,
      { version: "1.6.0", contentHash: HASH },
      tx,
      "account",
    );
  });

  it("chưa từng có bản đồng ý (vd số được cấp từ trước) → dùng Chính sách hiện hành, không refId", async () => {
    await removeVerifiedPhone();
    expect(recordConsent).toHaveBeenCalledWith(
      "user-1",
      "PHONE_VERIFICATION",
      false,
      { version: "1.6.0", contentHash: "policy-hash" },
      tx,
      undefined,
    );
  });

  it("tài khoản không có số đã xác minh → báo lỗi, không ghi bản rút nào", async () => {
    tx.user.updateMany.mockResolvedValue({ count: 0 });
    const r = await removeVerifiedPhone();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("chưa có số điện thoại") });
    expect(recordConsent).not.toHaveBeenCalled();
    expect(tx.verificationCode.updateMany).not.toHaveBeenCalled();
  });

  it("gỡ số vẫn làm được khi tính năng đang đóng (quyền rút đồng ý)", async () => {
    state.phoneEnabled = false;
    expect((await removeVerifiedPhone()).ok).toBe(true);
    expect(recordConsent).toHaveBeenCalledTimes(1);
  });
});
