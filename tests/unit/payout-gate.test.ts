import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getPublishedDoc: vi.fn(), getSetting: vi.fn(), company: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/server/legal", () => ({ getPublishedDoc: mocks.getPublishedDoc }));
vi.mock("@/server/settings", () => ({ getSetting: mocks.getSetting }));
vi.mock("@/server/identity/gate", () => ({ identityCompanyName: mocks.company }));

import { PAYOUT_MIN_PRIVACY_VERSION, PAYOUT_MIN_TERMS_VERSION } from "@/lib/payout";
import { loadPayoutGate } from "@/server/collaborator/payout-gate";

const docs = (terms: string | null, privacy: string | null) =>
  mocks.getPublishedDoc.mockImplementation(async (type: string) => {
    const version = type === "TERMS" ? terms : privacy;
    return version ? { version } : null;
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSetting.mockResolvedValue({ enabled: true });
  mocks.company.mockResolvedValue("Công ty A");
  docs(PAYOUT_MIN_TERMS_VERSION, PAYOUT_MIN_PRIVACY_VERSION);
});

describe("loadPayoutGate - rút tiền mặc định ĐÓNG", () => {
  it("công tắc tắt: đóng dù văn bản và tên pháp nhân đã đủ", async () => {
    mocks.getSetting.mockResolvedValue({ enabled: false });
    expect(await loadPayoutGate()).toMatchObject({ open: false, reason: "disabled" });
    // Không cần đọc văn bản khi công tắc tắt
    expect(mocks.getPublishedDoc).not.toHaveBeenCalled();
  });

  it("đủ ba điều kiện thì mở và trả phiên bản văn bản để ghi cùng bản đồng ý", async () => {
    expect(await loadPayoutGate()).toMatchObject({
      open: true,
      company: "Công ty A",
      termsVersion: "2.3.0",
      privacyVersion: "2.4.0",
    });
  });

  it("thiếu MỘT trong hai văn bản (hoặc bản thấp hơn) thì đóng", async () => {
    docs("2.2.0", "2.4.0");
    expect(await loadPayoutGate()).toMatchObject({ open: false, reason: "docs" });
    docs("2.3.0", "2.3.0");
    expect(await loadPayoutGate()).toMatchObject({ open: false, reason: "docs" });
    docs(null, "2.4.0");
    expect(await loadPayoutGate()).toMatchObject({ open: false, reason: "docs" });
    docs("3.0.0", "2.10.0");
    expect(await loadPayoutGate()).toMatchObject({ open: true });
  });

  it("không đọc được văn bản thì đóng, không mở bừa", async () => {
    mocks.getPublishedDoc.mockRejectedValue(new Error("db down"));
    expect(await loadPayoutGate()).toMatchObject({ open: false, reason: "docs" });
  });

  it("chưa điền tên pháp nhân thì đóng (câu đồng ý phải nêu tên bên xử lý)", async () => {
    mocks.company.mockResolvedValue(null);
    expect(await loadPayoutGate()).toMatchObject({ open: false, reason: "company" });
  });
});
