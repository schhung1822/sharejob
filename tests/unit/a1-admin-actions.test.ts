import { beforeEach, describe, expect, it, vi } from "vitest";

/* Server action quản trị: kiểm tra quyền/nhóm cài đặt và giữ ít nhất 1 chủ sở hữu. */

const viewer = { id: "admin-1", email: "a@noti.vn", admin: { role: "ADMIN" as string, totpEnabled: true } };
const setSetting = vi.fn(async () => ({}));
const getSetting = vi.fn(async (): Promise<Record<string, unknown>> => ({ url: "https://x" }));
const owners = { count: 1 };

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/audit", () => ({ audit: vi.fn() }));
vi.mock("@/server/settings", () => ({ setSetting, getSetting }));
vi.mock("@/server/messaging/transactional", () => ({ sendTransactional: vi.fn() }));
vi.mock("@/server/auth/session", () => ({
  assertAdmin: vi.fn(async () => viewer),
  assertReauth: vi.fn(async () => undefined),
}));
vi.mock("@/lib/crypto", () => ({ emailHash: (e: string) => e, encrypt: (s: string) => s, decrypt: (s: string) => s }));
const tx = {
  adminMember: {
    update: vi.fn(async () => ({})),
    delete: vi.fn(async () => {
      owners.count = 0;
      return {};
    }),
    count: vi.fn(async () => owners.count),
  },
};
vi.mock("@/lib/db", () => ({
  db: {
    adminMember: { findUnique: vi.fn(async () => ({ userId: "owner-1", role: "OWNER" })) },
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  },
}));

const { saveSettings } = await import("@/server/admin/settings");
const { changeAdminRole, removeAdmin } = await import("@/server/admin/admins");

beforeEach(() => {
  setSetting.mockClear();
  viewer.admin.role = "ADMIN";
  owners.count = 1;
});

describe("Admin › Cài đặt", () => {
  it("không cho sửa nhóm MCP/xác minh/tri thức qua form cài đặt chung", async () => {
    for (const group of ["mcp", "verification", "knowledge"]) {
      const r = await saveSettings({ group, values: { enabled: true } });
      expect(r.ok).toBe(false);
    }
    expect(setSetting).not.toHaveBeenCalled();
  });

  it("lưu được nhóm Cộng tác viên (từng bị thiếu trong danh sách nên không bật được chương trình)", async () => {
    const r = await saveSettings({ group: "collaborator", values: { enabled: true } });
    expect(r.ok).toBe(true);
    expect(setSetting).toHaveBeenCalled();
  });

  it("không lưu cấu hình khiến không ai rút được tiền (đòi xác minh danh tính mà bước đó đang tắt)", async () => {
    getSetting.mockResolvedValueOnce({ collaboratorEnabled: false });
    const r = await saveSettings({ group: "payout", values: { enabled: true, requireIdentity: true } });
    expect(r).toMatchObject({ ok: false, fieldErrors: { requireIdentity: expect.any(String) } });
    expect(setSetting).not.toHaveBeenCalled();

    getSetting.mockResolvedValueOnce({ collaboratorEnabled: true });
    expect((await saveSettings({ group: "payout", values: { enabled: true, requireIdentity: true } })).ok).toBe(true);
    // Tắt rút tiền hoặc không đòi danh tính thì không cần bước đó
    expect((await saveSettings({ group: "payout", values: { enabled: false, requireIdentity: true } })).ok).toBe(true);
    expect((await saveSettings({ group: "payout", values: { enabled: true, requireIdentity: false } })).ok).toBe(true);
  });

  it("site.url phải là http(s)", async () => {
    const r = await saveSettings({ group: "site", values: { name: "AI-CV", url: "javascript:alert(1)" } });
    expect(r.ok).toBe(false);
    expect(setSetting).not.toHaveBeenCalled();
    const ok = await saveSettings({ group: "site", values: { name: "AI-CV", url: "https://cv.noti.vn" } });
    expect(ok.ok).toBe(true);
  });

  it("nhóm Gửi tin cần thêm quyền messaging.config", async () => {
    viewer.admin.role = "SUPPORT";
    const r = await saveSettings({ group: "messaging", values: {} });
    expect(r).toMatchObject({ ok: false, error: "Bạn không có quyền thực hiện thao tác này." });
  });
});

describe("Quản trị viên: luôn còn ít nhất 1 chủ sở hữu", () => {
  it("hạ vai trò chủ sở hữu cuối cùng bị từ chối (kiểm tra trong giao dịch)", async () => {
    tx.adminMember.update.mockImplementationOnce(async () => {
      owners.count = 0;
      return {};
    });
    const r = await changeAdminRole({ userId: "owner-1", role: "ADMIN", code: "123456" });
    expect(r).toMatchObject({ ok: false, error: "Hệ thống cần ít nhất một chủ sở hữu." });
  });

  it("gỡ chủ sở hữu cuối cùng bị từ chối", async () => {
    const r = await removeAdmin({ userId: "owner-1", code: "123456" });
    expect(r).toMatchObject({ ok: false, error: "Không thể gỡ chủ sở hữu cuối cùng." });
  });
});
