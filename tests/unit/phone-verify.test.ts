import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { roleForPath } from "@/lib/account-role";
import {
  PHONE_OTP_TEMPLATE_KEY,
  PHONE_VERIFY_MIN_DOC_VERSION,
  PHONE_VERIFY_PATH,
  accountPhoneConsentText,
  phoneVerifyAppliesTo,
} from "@/lib/phone-verify";
import { settingSchemas } from "@/server/settings";

/* Xác minh số điện thoại cho ứng viên và cộng tác viên (đợt 4): quy tắc thuần, cài đặt, cổng mở và việc mời xác minh. */

const { cfg, company, published, dbUser, loadTemplate } = vi.hoisted(() => ({
  cfg: { phoneEnabled: false, dailyOtpBudget: 300 },
  company: { name: "Công ty A" },
  loadTemplate: vi.fn(),
  published: { privacy: { version: "1.6.0", contentHash: "h" } as { version: string; contentHash: string } | null },
  dbUser: { findUnique: vi.fn() },
}));

vi.mock("@/lib/db", () => ({ db: { user: dbUser } }));
vi.mock("@/server/legal", () => ({ getPublishedDoc: vi.fn(async () => published.privacy) }));
vi.mock("@/server/messaging/send", () => ({ loadTemplate }));
vi.mock("@/server/settings", async (orig) => ({
  ...(await orig<typeof import("@/server/settings")>()),
  getSetting: vi.fn(async (key: string) => (key === "company" ? company : cfg)),
}));

const { loadPhoneAccountGate, hasVerifiedPhone, shouldPromptPhone } = await import("@/server/verification/account");

beforeEach(() => {
  vi.clearAllMocks();
  cfg.phoneEnabled = false;
  company.name = "Công ty A";
  published.privacy = { version: "1.6.0", contentHash: "h" };
  dbUser.findUnique.mockResolvedValue({ phoneVerifiedAt: null, verifiedPhoneHash: null });
});

describe("quy tắc thuần", () => {
  it("chỉ ứng viên và cộng tác viên thuộc diện xác minh; doanh nghiệp xác minh bằng hồ sơ pháp lý", () => {
    expect(phoneVerifyAppliesTo("CANDIDATE")).toBe(true);
    expect(phoneVerifyAppliesTo("COLLABORATOR")).toBe(true);
    expect(phoneVerifyAppliesTo("EMPLOYER")).toBe(false);
  });

  it("trang xác minh là trang chung, không thuộc khu nào (không bị chặn theo vai trò)", () => {
    expect(PHONE_VERIFY_PATH).toBe("/app/xac-minh-sdt");
    expect(roleForPath(PHONE_VERIFY_PATH)).toBeNull();
    expect(roleForPath(`${PHONE_VERIFY_PATH}?vai-tro=ung-vien&lan-dau=1`)).toBeNull();
  });

  it("câu đồng ý nêu đúng tên pháp nhân và các cam kết; đổi tên thì nội dung (và mã băm) đổi", () => {
    const a = accountPhoneConsentText("Công ty A");
    expect(a).toContain("Công ty A");
    expect(a).toContain("Zalo");
    expect(a).toContain("không hiện trên CV");
    expect(a).toContain("không gửi cho AI");
    expect(a).toContain("không gửi cho nhà tuyển dụng");
    expect(a).toContain("không dùng để gửi tin quảng cáo");
    expect(a).toContain("rút đồng ý");
    expect(accountPhoneConsentText("Công ty B")).not.toBe(a);
  });
});

describe("câu đồng ý - bằng chứng pháp lý", () => {
  it("ghim mã băm của câu đồng ý: sửa chữ là phải sửa test này, tức là có chủ ý và để lại dấu vết trong lịch sử mã", () => {
    // Bản ghi đồng ý chỉ lưu mã băm; chữ gốc truy lại từ lịch sử mã theo mã băm này. Đổi chữ thì người dùng phải đồng ý lại
    // và Chính sách bảo mật phải khớp.
    expect(createHash("sha256").update(accountPhoneConsentText("Công ty A")).digest("hex")).toBe(
      "f253755a0fc6a1c42271fd85b370385c5f2983607e35c5fc6dabbc4bf72ac81c",
    );
  });

  it("nêu đủ: bên xử lý, số của chính mình, bên nhận mã, các việc không làm, thời hạn lưu và cách rút", () => {
    const t = accountPhoneConsentText("Công ty A");
    for (const part of [
      "Công ty A",
      "Đây là số điện thoại của chính tôi",
      "Zalo (Công ty Cổ phần VNG)",
      "không hiện trên CV",
      "không gửi cho AI",
      "không gửi cho nhà tuyển dụng",
      "không dùng để gửi tin quảng cáo",
      "Số được lưu đến khi tôi gỡ số hoặc xoá tài khoản",
      "Kết nối AI",
      "Tôi có thể gỡ số bất cứ lúc nào để rút đồng ý",
    ])
      expect(t).toContain(part);
  });
});

describe("cài đặt accountVerification", () => {
  it("mặc định TẮT; trần gửi mã mặc định 300, từ 10 đến 100.000", () => {
    const s = settingSchemas.accountVerification;
    expect(s.parse({}).phoneEnabled).toBe(false);
    expect(s.parse({}).dailyOtpBudget).toBe(300);
    const parse = (v: unknown) => s.safeParse({ dailyOtpBudget: v });
    expect(parse(10).success).toBe(true);
    expect(parse(100_000).success).toBe(true);
    expect(parse(9).success).toBe(false);
    expect(parse(100_001).success).toBe(false);
    expect(parse(1.5).success).toBe(false);
  });
});

describe("loadPhoneAccountGate", () => {
  it("công tắc tắt → đóng (reason disabled), dù chính sách đã đủ mới", async () => {
    expect(await loadPhoneAccountGate()).toEqual({ open: false, reason: "disabled", privacyVersion: "1.6.0" });
  });

  it("công tắc bật nhưng chưa công bố Chính sách bảo mật từ bản yêu cầu → vẫn đóng (reason docs)", async () => {
    cfg.phoneEnabled = true;
    // 1.5.0 là bản chưa có phần xác minh số điện thoại tài khoản: đã công bố cũng chưa đủ
    for (const privacy of [null, { version: "1.3.0", contentHash: "h" }, { version: "1.5.0", contentHash: "h" }]) {
      published.privacy = privacy;
      const gate = await loadPhoneAccountGate();
      expect(gate).toMatchObject({ open: false, reason: "docs" });
    }
    expect(PHONE_VERIFY_MIN_DOC_VERSION).toBe("1.6.0");
  });

  it("công tắc bật và chính sách đủ mới (kể cả bản cao hơn) → mở, kèm phiên bản để ghi vào bản ghi đồng ý", async () => {
    cfg.phoneEnabled = true;
    expect(await loadPhoneAccountGate()).toEqual({ open: true, privacyVersion: "1.6.0" });
    published.privacy = { version: "1.10.2", contentHash: "h" };
    expect(await loadPhoneAccountGate()).toEqual({ open: true, privacyVersion: "1.10.2" });
  });
});

describe("loadPhoneAccountGate - mẫu ZNS", () => {
  const readyTemplate = {
    enabled: true,
    channel: "ZNS" as const,
    subject: null,
    bodyHtml: null,
    znsTemplate: { status: "ENABLE", tag: "TRANSACTION", oa: { enabled: true } },
  };

  it("khoá mẫu dùng ở cổng trùng khoá mà deliverOtp gửi thật", async () => {
    const { OTP_TEMPLATE_KEYS } = await import("@/server/verification/deliver");
    expect(OTP_TEMPLATE_KEYS.ZNS).toBe(PHONE_OTP_TEMPLATE_KEY);
  });

  it("chạy thật: mẫu thiếu / chưa chọn template Zalo / chưa duyệt → đóng (reason template)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      cfg.phoneEnabled = true;
      const broken = [
        null,
        { ...readyTemplate, znsTemplate: null },
        { ...readyTemplate, znsTemplate: { ...readyTemplate.znsTemplate, status: "PENDING_REVIEW" } },
        { ...readyTemplate, znsTemplate: { ...readyTemplate.znsTemplate, oa: { enabled: false } } },
        { ...readyTemplate, enabled: false },
      ];
      for (const t of broken) {
        loadTemplate.mockResolvedValue(t);
        expect(await loadPhoneAccountGate()).toMatchObject({ open: false, reason: "template" });
      }
      expect(loadTemplate).toHaveBeenCalledWith({ key: PHONE_OTP_TEMPLATE_KEY });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("chạy thật: tên pháp nhân còn là chữ giữ chỗ hoặc để trống → đóng (reason company), không đọc mẫu", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      cfg.phoneEnabled = true;
      loadTemplate.mockResolvedValue(readyTemplate);
      for (const name of ["[Tên pháp nhân]", "", "   "]) {
        company.name = name;
        expect(await loadPhoneAccountGate()).toMatchObject({ open: false, reason: "company" });
      }
      expect(loadTemplate).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("chạy thật: mẫu đã được Zalo duyệt → mở", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      cfg.phoneEnabled = true;
      loadTemplate.mockResolvedValue(readyTemplate);
      expect(await loadPhoneAccountGate()).toEqual({ open: true, privacyVersion: "1.6.0" });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("công tắc tắt hoặc chính sách chưa đủ thì không đọc mẫu (đỡ một truy vấn)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      await loadPhoneAccountGate(); // công tắc tắt
      cfg.phoneEnabled = true;
      published.privacy = { version: "1.3.0", contentHash: "h" };
      await loadPhoneAccountGate(); // chính sách cũ
      expect(loadTemplate).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("dev: mẫu chưa dùng được và tên pháp nhân chưa điền vẫn mở, vì deliverOtp in mã ra console", async () => {
    cfg.phoneEnabled = true;
    company.name = "[Tên pháp nhân]";
    loadTemplate.mockResolvedValue(null);
    expect(await loadPhoneAccountGate()).toEqual({ open: true, privacyVersion: "1.6.0" });
    expect(loadTemplate).not.toHaveBeenCalled();
  });
});

describe("shouldPromptPhone", () => {
  it("cổng mở + ứng viên / cộng tác viên chưa có số đã xác minh → mời", async () => {
    cfg.phoneEnabled = true;
    expect(await shouldPromptPhone("u1", "CANDIDATE")).toBe(true);
    expect(await shouldPromptPhone("u1", "COLLABORATOR")).toBe(true);
  });

  it("không mời khi cổng đóng, khi là doanh nghiệp, hoặc khi đã có số đã xác minh", async () => {
    expect(await shouldPromptPhone("u1", "CANDIDATE")).toBe(false); // cổng đóng
    cfg.phoneEnabled = true;
    expect(await shouldPromptPhone("u1", "EMPLOYER")).toBe(false);
    dbUser.findUnique.mockResolvedValue({ phoneVerifiedAt: new Date(), verifiedPhoneHash: "hash" });
    expect(await shouldPromptPhone("u1", "CANDIDATE")).toBe(false);
  });

  it("chỉ coi là đã xác minh khi có cả thời điểm lẫn mã băm số", async () => {
    dbUser.findUnique.mockResolvedValue({ phoneVerifiedAt: new Date(), verifiedPhoneHash: null });
    expect(await hasVerifiedPhone("u1")).toBe(false);
    dbUser.findUnique.mockResolvedValue({ phoneVerifiedAt: null, verifiedPhoneHash: "hash" });
    expect(await hasVerifiedPhone("u1")).toBe(false);
    dbUser.findUnique.mockResolvedValue(null);
    expect(await hasVerifiedPhone("u1")).toBe(false);
    dbUser.findUnique.mockResolvedValue({ phoneVerifiedAt: new Date(), verifiedPhoneHash: "hash" });
    expect(await hasVerifiedPhone("u1")).toBe(true);
  });
});
