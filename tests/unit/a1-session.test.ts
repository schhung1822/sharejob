import { describe, expect, it, vi } from "vitest";

/* Trạng thái phiên: JWT chỉ làm mới mỗi 60 giây, nên getAuthState phải kiểm tra lại DB. */

const session: Record<string, unknown> = {
  user: { id: "u1", email: "a@noti.vn" },
  pending: false,
  locked: false,
  authSub: "google:1",
};
const row = {
  status: "ACTIVE" as string,
  sessionVersion: 0,
  roles: [] as Array<{ role: string }>,
  grantedRoles: [] as string[],
  admin: null as null | { role: string; totpEnabled: boolean },
};

vi.mock("@/auth", () => ({ auth: vi.fn(async () => session) }));
vi.mock("@/server/legal", () => ({ needsReconsent: vi.fn(async () => []) }));
vi.mock("@/lib/crypto", () => ({ decrypt: (s: string) => s, decryptOptional: (s: string | null) => s }));
vi.mock("@/lib/db", () => ({
  db: {
    user: {
      findUnique: vi.fn(async () => ({
        id: "u1",
        status: row.status,
        sessionVersion: row.sessionVersion,
        emailEnc: "a@noti.vn",
        admin: row.admin,
        profile: null,
        roles: row.roles,
        grantedRoles: row.grantedRoles,
        activeRole: null,
      })),
    },
  },
}));

const { getAuthState, getViewer, requireRole } = await import("@/server/auth/session");

/** redirect() của Next ném lỗi có digest chứa đường dẫn đích. */
const redirectOf = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: { digest?: string }) => e.digest?.split(";")[2] ?? null,
  );

describe("getAuthState", () => {
  it("tài khoản vừa bị khoá (JWT còn cũ) → locked, không phải user", async () => {
    row.status = "LOCKED";
    expect(await getAuthState()).toMatchObject({ state: "locked" });
    expect(await getViewer()).toBeNull();
  });

  it("tài khoản đang chờ xoá → không còn là user", async () => {
    row.status = "DELETED";
    expect(await getAuthState()).toEqual({ state: "anonymous" });
  });

  it("tài khoản hoạt động → user", async () => {
    row.status = "ACTIVE";
    expect(await getAuthState()).toEqual({ state: "user", userId: "u1" });
    expect((await getViewer())?.id).toBe("u1");
  });

  it("phiên cũ bị thu hồi (sessionVersion tăng) → anonymous; phiên mới cùng phiên bản → user", async () => {
    row.status = "ACTIVE";
    row.sessionVersion = 1;
    session.sv = 0;
    expect(await getAuthState()).toEqual({ state: "anonymous" });
    session.sv = 1;
    expect(await getAuthState()).toEqual({ state: "user", userId: "u1" });
  });

  it("JWT cũ chưa có sv được coi là phiên bản 0", async () => {
    row.sessionVersion = 0;
    delete session.sv;
    expect(await getAuthState()).toEqual({ state: "user", userId: "u1" });
  });
});

describe("requireRole", () => {
  it("chưa có vai trò của khu → mời thêm ở trang chọn vai trò; có rồi hoặc là quản trị viên → vào được", async () => {
    row.status = "ACTIVE";
    row.roles = [{ role: "CANDIDATE" }];
    expect(await redirectOf(requireRole("EMPLOYER"))).toBe("/chon-vai-tro?vai-tro=doanh-nghiep");
    expect((await requireRole("CANDIDATE")).roles).toEqual(["CANDIDATE"]);
    row.admin = { role: "OWNER", totpEnabled: false };
    expect((await requireRole("COLLABORATOR")).id).toBe("u1");
    row.admin = null;
  });

  it("vai trò sharejob.vn đã mở thêm chỉ là \"chờ xác nhận\": chưa vào được khu, bỏ vai trò đã có", async () => {
    row.status = "ACTIVE";
    row.roles = [{ role: "CANDIDATE" }];
    row.grantedRoles = ["EMPLOYER", "CANDIDATE"];
    expect((await getViewer())?.pendingRoles).toEqual(["EMPLOYER"]);
    // được mở nhưng chưa xác nhận: vẫn bị đưa sang trang chọn vai trò (ở đó mới có nút thêm)
    expect(await redirectOf(requireRole("EMPLOYER"))).toBe("/chon-vai-tro?vai-tro=doanh-nghiep");
    row.grantedRoles = [];
  });
});
