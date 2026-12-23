import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountRole } from "@/lib/account-role";

/* Chọn vai trò (tự đăng ký một vai trò, thêm vai trò khác phải được sharejob.vn mở), chuyển khu và chặn theo vai trò. */

const granted = { before: [] as AccountRole[], inTx: [] as AccountRole[] };
const viewer = {
  id: "u1",
  admin: null as null | { role: string },
  roles: [] as AccountRole[],
  activeRole: null as AccountRole | null,
  hasProfile: false,
};
const tx = {
  userRole: {
    createMany: vi.fn(async () => ({ count: 1 })),
    // Vai trò KHÁC vai trò đang xin, đọc lại trong giao dịch
    findMany: vi.fn(async () => [] as Array<{ role: string }>),
  },
  // Lần ghi đầu vừa khoá hàng người dùng vừa trả về các vai trò sharejob.vn đã mở thêm
  user: { update: vi.fn(async () => ({ grantedRoles: [...granted.inTx] })) },
};
const userUpdate = vi.fn(async () => ({}));
// Vai trò đã được mở thêm: đọc trước giao dịch và đọc lại trong giao dịch
const findUser = vi.fn(async () => ({ grantedRoles: [...granted.before] }));
// Vai trò hiện có của tài khoản, đọc trước giao dịch
const findRoles = vi.fn(async () => [] as Array<{ role: string }>);
const recordConsent = vi.fn(async () => {});
type Doc = { version: string; contentHash: string };
const published = {
  terms: { version: "1.5.0", contentHash: "h-terms" } as Doc | null,
  privacy: { version: "1.5.0", contentHash: "h-privacy" } as Doc | null,
};
const getPublishedDoc = vi.fn(async (type: string) => (type === "TERMS" ? published.terms : published.privacy));
const audit = vi.fn(async () => {});
const surveyReminder = vi.fn(async () => "none" as "none" | "todo");
const shouldPromptPhone = vi.fn(async (_userId: string, _role: AccountRole) => false);
let resumeCookie: string | undefined;

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: () => (resumeCookie ? { value: resumeCookie } : undefined) })),
}));
vi.mock("@/lib/db", () => ({
  db: {
    $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    user: { update: userUpdate, findUnique: findUser },
    userRole: { findMany: findRoles },
  },
}));
vi.mock("@/server/legal", () => ({ recordConsent, getPublishedDoc }));
vi.mock("@/server/audit", () => ({ audit }));
vi.mock("@/server/survey/repo", () => ({ surveyReminder }));
vi.mock("@/server/verification/account", () => ({ shouldPromptPhone }));
vi.mock("@/server/auth/session", () => ({ assertUser: vi.fn(async () => viewer) }));

const { chooseRoleAction, switchRoleAction } = await import("@/server/account/role-actions");

beforeEach(() => {
  vi.clearAllMocks();
  viewer.roles = [];
  viewer.admin = null;
  viewer.hasProfile = false;
  resumeCookie = undefined;
  granted.before = [];
  granted.inTx = [];
  findRoles.mockResolvedValue([]);
  tx.userRole.findMany.mockResolvedValue([]);
  surveyReminder.mockResolvedValue("none");
  shouldPromptPhone.mockResolvedValue(false);
  published.terms = { version: "1.5.0", contentHash: "h-terms" };
  published.privacy = { version: "1.5.0", contentHash: "h-privacy" };
});

describe("chooseRoleAction", () => {
  it("thêm vai trò mới, ghi khu đang dùng và nhật ký", async () => {
    const r = await chooseRoleAction({ role: "EMPLOYER" });
    expect(r).toMatchObject({ ok: true, data: { redirectTo: "/app/doanh-nghiep" } });
    expect(tx.userRole.createMany).toHaveBeenCalledWith({
      data: [{ userId: "u1", role: "EMPLOYER" }],
      skipDuplicates: true,
    });
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { activeRole: "EMPLOYER" },
      select: { grantedRoles: true },
    });
    // lần đầu chọn vai trò: không có gì để bỏ khỏi danh sách đã mở
    expect(tx.user.update).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: "user.role.add" }));
    expect(recordConsent).not.toHaveBeenCalled();
  });

  it("cộng tác viên phải xác nhận đủ 18 tuổi, có lưu bằng chứng", async () => {
    const refused = await chooseRoleAction({ role: "COLLABORATOR" });
    expect(refused.ok).toBe(false);
    expect(tx.userRole.createMany).not.toHaveBeenCalled();

    const ok = await chooseRoleAction({ role: "COLLABORATOR", confirmAdult: true });
    expect(ok.ok).toBe(true);
    // bằng chứng gắn đúng phiên bản Điều khoản đã công bố
    expect(recordConsent).toHaveBeenCalledWith("u1", "AGE_18", true, { version: "1.5.0", contentHash: "h-terms" }, tx);
  });

  it("chưa công bố Điều khoản / Chính sách bảo mật từ bản 1.5.0 thì chưa nhận đăng ký cộng tác viên", async () => {
    for (const [terms, privacy] of [
      [
        { version: "1.3.0", contentHash: "h" },
        { version: "1.5.0", contentHash: "h" },
      ],
      [
        { version: "1.5.0", contentHash: "h" },
        { version: "1.4.0", contentHash: "h" },
      ],
      [null, { version: "1.5.0", contentHash: "h" }],
      [{ version: "1.5.0", contentHash: "h" }, null],
    ] as Array<[Doc | null, Doc | null]>) {
      published.terms = terms;
      published.privacy = privacy;
      const r = await chooseRoleAction({ role: "COLLABORATOR", confirmAdult: true });
      expect(r.ok).toBe(false);
    }
    expect(tx.userRole.createMany).not.toHaveBeenCalled();
    expect(recordConsent).not.toHaveBeenCalled();
    // vai trò khác không bị chặn bởi cổng này
    published.terms = null;
    expect((await chooseRoleAction({ role: "EMPLOYER" })).ok).toBe(true);
  });

  it("đã có vai trò cộng tác viên trong DB thì không đòi xác nhận lại, không ghi thêm bằng chứng", async () => {
    findRoles.mockResolvedValueOnce([{ role: "COLLABORATOR" }]);
    tx.userRole.createMany.mockResolvedValueOnce({ count: 0 });
    const r = await chooseRoleAction({ role: "COLLABORATOR" });
    expect(r.ok).toBe(true);
    expect(recordConsent).not.toHaveBeenCalled();
  });

  it("tự đăng ký một vai trò: đã có vai trò khác thì không tự thêm được, báo liên hệ sharejob.vn", async () => {
    viewer.roles = ["CANDIDATE"];
    findRoles.mockResolvedValue([{ role: "CANDIDATE" }]);
    for (const role of ["EMPLOYER", "COLLABORATOR"] as const) {
      const r = await chooseRoleAction({ role, confirmAdult: true });
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error).toContain("ứng viên");
        expect(r.error).toContain("liên hệ sharejob.vn");
      }
    }
    expect(tx.userRole.createMany).not.toHaveBeenCalled();
    expect(recordConsent).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
    expect(userUpdate).not.toHaveBeenCalled();
  });

  it("đã có vai trò khác thì báo đúng lý do này, không đòi xác nhận 18 tuổi", async () => {
    viewer.roles = ["EMPLOYER"];
    findRoles.mockResolvedValue([{ role: "EMPLOYER" }]);
    const r = await chooseRoleAction({ role: "COLLABORATOR" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toContain("doanh nghiệp");
      expect(r.error).not.toContain("18 tuổi");
    }
  });

  it("hai yêu cầu chọn vai trò cùng lúc: kiểm tra lại trong giao dịch, chỉ một yêu cầu qua", async () => {
    // Lúc đọc trước giao dịch chưa có vai trò nào, nhưng yêu cầu kia vừa ghi xong trước khi giao dịch này đếm lại
    tx.userRole.findMany.mockResolvedValueOnce([{ role: "EMPLOYER" }]);
    const r = await chooseRoleAction({ role: "CANDIDATE" });
    expect(r.ok).toBe(false);
    // hàng người dùng được ghi trước khi đếm (giữ khoá hàng) và giao dịch dừng trước khi thêm vai trò
    expect(tx.user.update.mock.invocationCallOrder[0]).toBeLessThan(tx.userRole.findMany.mock.invocationCallOrder[0]);
    expect(tx.userRole.createMany).not.toHaveBeenCalled();
    expect(recordConsent).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });

  it("quản trị viên cũng chỉ thêm được một vai trò", async () => {
    viewer.admin = { role: "OWNER" };
    viewer.roles = ["CANDIDATE"];
    findRoles.mockResolvedValue([{ role: "CANDIDATE" }]);
    expect((await chooseRoleAction({ role: "EMPLOYER" })).ok).toBe(false);
    expect(tx.userRole.createMany).not.toHaveBeenCalled();
  });

  it("tài khoản cũ đã có nhiều vai trò giữ các vai trò đó (chuyển khu được) nhưng không thêm được nữa", async () => {
    viewer.roles = ["CANDIDATE", "EMPLOYER"];
    findRoles.mockResolvedValue([{ role: "CANDIDATE" }, { role: "EMPLOYER" }]);
    expect(await chooseRoleAction({ role: "EMPLOYER" })).toMatchObject({
      ok: true,
      data: { redirectTo: "/app/doanh-nghiep" },
    });
    expect((await chooseRoleAction({ role: "COLLABORATOR", confirmAdult: true })).ok).toBe(false);
  });

  it("vai trò được sharejob.vn mở thêm: thêm được cạnh vai trò cũ, xong thì bỏ khỏi danh sách đã mở", async () => {
    viewer.roles = ["EMPLOYER"];
    findRoles.mockResolvedValue([{ role: "EMPLOYER" }]);
    tx.userRole.findMany.mockResolvedValue([{ role: "EMPLOYER" }]);
    granted.before = ["CANDIDATE", "COLLABORATOR"];
    granted.inTx = ["CANDIDATE", "COLLABORATOR"];
    const r = await chooseRoleAction({ role: "CANDIDATE" });
    expect(r.ok).toBe(true);
    expect(tx.userRole.createMany).toHaveBeenCalledWith({
      data: [{ userId: "u1", role: "CANDIDATE" }],
      skipDuplicates: true,
    });
    // chỉ bỏ đúng vai trò vừa thêm, vai trò khác đã mở vẫn chờ xác nhận
    expect(tx.user.update).toHaveBeenLastCalledWith({ where: { id: "u1" }, data: { grantedRoles: ["COLLABORATOR"] } });
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "user.role.add", meta: { role: "CANDIDATE", extra: true } }),
    );
    // vai trò chưa được mở vẫn bị từ chối
    granted.before = ["COLLABORATOR"];
    granted.inTx = ["COLLABORATOR"];
    expect((await chooseRoleAction({ role: "CANDIDATE" })).ok).toBe(false);
  });

  it("cộng tác viên được mở thêm vẫn phải tự xác nhận đủ 18 tuổi, có lưu bằng chứng", async () => {
    viewer.roles = ["CANDIDATE"];
    findRoles.mockResolvedValue([{ role: "CANDIDATE" }]);
    tx.userRole.findMany.mockResolvedValue([{ role: "CANDIDATE" }]);
    granted.before = ["COLLABORATOR"];
    granted.inTx = ["COLLABORATOR"];
    const refused = await chooseRoleAction({ role: "COLLABORATOR" });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toContain("18 tuổi");
    expect(tx.userRole.createMany).not.toHaveBeenCalled();
    expect((await chooseRoleAction({ role: "COLLABORATOR", confirmAdult: true })).ok).toBe(true);
    expect(recordConsent).toHaveBeenCalledWith("u1", "AGE_18", true, { version: "1.5.0", contentHash: "h-terms" }, tx);
  });

  it("quản trị viên vừa thu hồi vai trò đã mở: đọc lại trong giao dịch thì không thêm được", async () => {
    viewer.roles = ["EMPLOYER"];
    findRoles.mockResolvedValue([{ role: "EMPLOYER" }]);
    tx.userRole.findMany.mockResolvedValue([{ role: "EMPLOYER" }]);
    granted.before = ["CANDIDATE"];
    granted.inTx = [];
    const r = await chooseRoleAction({ role: "CANDIDATE" });
    expect(r.ok).toBe(false);
    expect(tx.userRole.createMany).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });

  it("đã có vai trò thì chỉ chuyển khu, không thêm lại", async () => {
    viewer.roles = ["COLLABORATOR"];
    const r = await chooseRoleAction({ role: "COLLABORATOR" });
    expect(r).toMatchObject({ ok: true, data: { redirectTo: "/app/cong-tac-vien" } });
    expect(tx.userRole.createMany).not.toHaveBeenCalled();
    expect(userUpdate).toHaveBeenCalledWith({ where: { id: "u1" }, data: { activeRole: "COLLABORATOR" } });
  });

  it("quay lại việc đang dở; cookie lạ bị bỏ qua", async () => {
    resumeCookie = "/app/tin-tuyen-dung/moi";
    expect(await chooseRoleAction({ role: "EMPLOYER" })).toMatchObject({
      data: { redirectTo: "/app/tin-tuyen-dung/moi" },
    });
    resumeCookie = "https://evil.invalid/";
    expect(await chooseRoleAction({ role: "CANDIDATE" })).toMatchObject({
      data: { redirectTo: "/app/ho-so?lan-dau=1" },
    });
  });

  it("vai trò mới có khảo sát chưa trả lời thì mời trả lời trước, đúng khu của vai trò", async () => {
    surveyReminder.mockResolvedValue("todo");
    expect(await chooseRoleAction({ role: "EMPLOYER" })).toMatchObject({
      data: { redirectTo: "/app/doanh-nghiep/khao-sat?lan-dau=1" },
    });
    expect(await chooseRoleAction({ role: "CANDIDATE" })).toMatchObject({
      data: { redirectTo: "/app/khao-sat?lan-dau=1" },
    });
    expect(await chooseRoleAction({ role: "COLLABORATOR", confirmAdult: true })).toMatchObject({
      data: { redirectTo: "/app/cong-tac-vien/khao-sat?lan-dau=1" },
    });
    expect(surveyReminder).toHaveBeenCalledWith("u1", "EMPLOYER");
  });

  it("vai trò mới mà xác minh số điện thoại đang mở thì mời xác minh TRƯỚC khảo sát, đúng vai trò", async () => {
    shouldPromptPhone.mockResolvedValue(true);
    surveyReminder.mockResolvedValue("todo");
    expect(await chooseRoleAction({ role: "CANDIDATE" })).toMatchObject({
      data: { redirectTo: "/app/xac-minh-sdt?vai-tro=ung-vien&lan-dau=1" },
    });
    expect(await chooseRoleAction({ role: "COLLABORATOR", confirmAdult: true })).toMatchObject({
      data: { redirectTo: "/app/xac-minh-sdt?vai-tro=cong-tac-vien&lan-dau=1" },
    });
    expect(shouldPromptPhone).toHaveBeenCalledWith("u1", "CANDIDATE");
    expect(shouldPromptPhone).toHaveBeenCalledWith("u1", "COLLABORATOR");
    // bước xác minh chưa làm xong thì chưa tới lượt khảo sát
    expect(surveyReminder).not.toHaveBeenCalled();
  });

  it("không mời xác minh khi cổng đóng hoặc vai trò không thuộc diện xác minh: đi thẳng khảo sát / trang đầu", async () => {
    // cổng đóng (hoặc đã có số đã xác minh): shouldPromptPhone trả false
    surveyReminder.mockResolvedValue("todo");
    expect(await chooseRoleAction({ role: "CANDIDATE" })).toMatchObject({
      data: { redirectTo: "/app/khao-sat?lan-dau=1" },
    });
    // doanh nghiệp không thuộc diện xác minh số điện thoại
    expect(await chooseRoleAction({ role: "EMPLOYER" })).toMatchObject({
      data: { redirectTo: "/app/doanh-nghiep/khao-sat?lan-dau=1" },
    });
  });

  it("đã có vai trò thì không mời xác minh số điện thoại khi chuyển khu", async () => {
    shouldPromptPhone.mockResolvedValue(true);
    viewer.roles = ["CANDIDATE"];
    expect(await chooseRoleAction({ role: "CANDIDATE" })).toMatchObject({ data: { redirectTo: "/app" } });
    expect(shouldPromptPhone).not.toHaveBeenCalled();
  });

  it("đã có vai trò thì không mời khảo sát lại khi chuyển khu", async () => {
    surveyReminder.mockResolvedValue("todo");
    viewer.roles = ["EMPLOYER"];
    expect(await chooseRoleAction({ role: "EMPLOYER" })).toMatchObject({ data: { redirectTo: "/app/doanh-nghiep" } });
    expect(surveyReminder).not.toHaveBeenCalled();
  });

  it("vai trò không hợp lệ bị từ chối", async () => {
    const r = await chooseRoleAction({ role: "OWNER" as AccountRole });
    expect(r.ok).toBe(false);
  });
});

describe("switchRoleAction", () => {
  it("không chuyển sang khu chưa có vai trò; quản trị viên thì được", async () => {
    viewer.roles = ["CANDIDATE"];
    expect((await switchRoleAction("EMPLOYER")).ok).toBe(false);
    expect(userUpdate).not.toHaveBeenCalled();
    viewer.admin = { role: "owner" };
    expect((await switchRoleAction("EMPLOYER")).ok).toBe(true);
  });
});
