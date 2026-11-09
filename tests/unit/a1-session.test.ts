import { describe, expect, it, vi } from "vitest";

/* Trạng thái phiên: JWT chỉ làm mới mỗi 60 giây, nên getAuthState phải kiểm tra lại DB. */

const session: Record<string, unknown> = {
  user: { id: "u1", email: "a@noti.vn" },
  pending: false,
  locked: false,
  authSub: "google:1",
};
const row = { status: "ACTIVE" as string, sessionVersion: 0 };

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
        admin: null,
        profile: null,
      })),
    },
  },
}));

const { getAuthState, getViewer } = await import("@/server/auth/session");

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
