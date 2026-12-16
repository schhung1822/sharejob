import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getPublishedDoc: vi.fn(), getSetting: vi.fn(), skipped: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/server/legal", () => ({
  getPublishedDoc: mocks.getPublishedDoc,
  hashContent: (c: string) => `hash(${c.length})`,
}));
vi.mock("@/server/settings", () => ({ getSetting: mocks.getSetting }));
vi.mock("@/server/verification/account", () => ({ phoneDeploymentChecksSkipped: mocks.skipped }));

import { identityCompanyName, loadHouseholdFormGate, loadIdentityGate } from "@/server/identity/gate";

const docs = (privacy: string | null, terms: string | null) =>
  mocks.getPublishedDoc.mockImplementation(async (type: string) => {
    const version = type === "PRIVACY" ? privacy : terms;
    return version ? { version } : null;
  });

function settings(identity: Record<string, unknown>, company = "Công ty Thật") {
  mocks.getSetting.mockImplementation(async (key: string) =>
    key === "identity"
      ? { householdEnabled: false, householdMaxDays: 30, collaboratorEnabled: false, ...identity }
      : { name: company },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.skipped.mockReturnValue(false);
  docs("1.6.0", "1.6.0");
});

describe("loadIdentityGate - hai bước nhập số CCCD mặc định ĐÓNG", () => {
  it("công tắc tắt (mặc định): đóng, dù văn bản và tên pháp nhân đã đủ", async () => {
    settings({});
    expect(await loadIdentityGate("household")).toEqual({ open: false, reason: "disabled" });
    expect(await loadIdentityGate("collaborator")).toEqual({ open: false, reason: "disabled" });
  });

  it("mỗi công tắc chỉ mở bước của nó", async () => {
    settings({ householdEnabled: true });
    expect(await loadIdentityGate("household")).toMatchObject({ open: true, company: "Công ty Thật", maxDays: 30 });
    expect(await loadIdentityGate("collaborator")).toMatchObject({ open: false, reason: "disabled" });
    settings({ collaboratorEnabled: true });
    expect(await loadIdentityGate("collaborator")).toMatchObject({ open: true });
    expect(await loadIdentityGate("household")).toMatchObject({ open: false, reason: "disabled" });
  });

  it("bật mà Điều khoản HOẶC Chính sách bảo mật chưa công bố từ 1.6.0 (hoặc chưa có bản nào): vẫn đóng", async () => {
    settings({ householdEnabled: true });
    for (const [p, t] of [
      ["1.5.0", "1.6.0"],
      ["1.6.0", "1.5.0"],
      [null, "1.6.0"],
      ["1.6.0", null],
    ] as const) {
      docs(p, t);
      expect(await loadIdentityGate("household")).toEqual({ open: false, reason: "docs" });
    }
    docs("1.6.1", "2.0.0");
    expect(await loadIdentityGate("household")).toMatchObject({ open: true });
  });

  it("bật, văn bản đủ mới, nhưng tên pháp nhân còn chữ giữ chỗ hoặc để trống: đóng (không để chữ giữ chỗ lọt vào bằng chứng)", async () => {
    for (const name of ["", "   ", "[Tên pháp nhân]"]) {
      settings({ householdEnabled: true }, name);
      expect(await loadIdentityGate("household")).toEqual({ open: false, reason: "company" });
    }
  });

  it("môi trường dev bỏ qua điều kiện tên pháp nhân và dùng tên bản thử", async () => {
    mocks.skipped.mockReturnValue(true);
    settings({ householdEnabled: true }, "");
    expect(await loadIdentityGate("household")).toMatchObject({ open: true, company: "sharejob.vn (bản thử)" });
    expect(await identityCompanyName()).toBe("sharejob.vn (bản thử)");
  });

  it("số ngày lưu tối đa lấy từ cài đặt", async () => {
    settings({ householdEnabled: true, householdMaxDays: 7 });
    expect(await loadIdentityGate("household")).toMatchObject({ open: true, maxDays: 7 });
  });
});

describe("loadHouseholdFormGate", () => {
  it("đóng thì không đưa câu đồng ý nào cho trình duyệt", async () => {
    settings({});
    expect(await loadHouseholdFormGate()).toEqual({ open: false });
  });

  it("mở thì có câu đồng ý hiện hành (nêu tên pháp nhân và số ngày) cùng mã băm", async () => {
    settings({ householdEnabled: true, householdMaxDays: 14 });
    const g = await loadHouseholdFormGate();
    expect(g).toMatchObject({ open: true, maxDays: 14 });
    if (g.open) {
      expect(g.consentText).toContain("Công ty Thật");
      expect(g.consentText).toContain("14 ngày");
      expect(g.consentHash).toMatch(/^hash\(/);
    }
  });
});
