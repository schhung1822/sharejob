import { beforeEach, describe, expect, it, vi } from "vitest";
import { generate, generateSecret } from "otplib";

/* ---------------- DB giả trong bộ nhớ (chỉ các truy vấn mà luồng xác thực dùng) ---------------- */

type Member = {
  id: string;
  userId: string;
  role: "OWNER" | "ADMIN" | "SUPPORT" | "VIEWER";
  passwordHash: string | null;
  totpEnabled: boolean;
  totpSecretEnc: string | null;
  failedLogins: number;
  lockedUntil: Date | null;
  invitedBy?: string | null;
};
type Invite = { id: string; email: string; role: Member["role"]; invitedBy: string | null; createdAt: Date };

const store = {
  users: new Map<string, { id: string; status: string; emailHash: string }>(),
  members: new Map<string, Member>(),
  invites: new Map<string, Invite>(),
  audits: [] as Array<{ action: string; targetType?: string; targetId?: string }>,
};

function applyData(m: Member, data: Record<string, unknown>) {
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === "object" && !(v instanceof Date)) {
      const op = v as { increment?: number; decrement?: number };
      const cur = (m as unknown as Record<string, number>)[k] ?? 0;
      (m as unknown as Record<string, number>)[k] = cur + (op.increment ?? 0) - (op.decrement ?? 0);
    } else (m as unknown as Record<string, unknown>)[k] = v;
  }
}
const memberBy = (where: { id?: string; userId?: string }) =>
  [...store.members.values()].find((m) => (where.id ? m.id === where.id : m.userId === where.userId)) ?? null;

const db = {
  user: {
    findUnique: vi.fn(async ({ where }: { where: { emailHash?: string; id?: string } }) => {
      const u = [...store.users.values()].find((x) => x.emailHash === where.emailHash || x.id === where.id);
      if (!u) return null;
      return { ...u, admin: memberBy({ userId: u.id }) };
    }),
    update: vi.fn(async () => ({})),
  },
  adminMember: {
    findUnique: vi.fn(async ({ where }: { where: { id?: string; userId?: string } }) => {
      const m = memberBy(where);
      return m ? { ...m } : null;
    }),
    updateMany: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
      const m = memberBy({ id: where.id });
      if (!m || (m.lockedUntil && m.lockedUntil > new Date())) return { count: 0 };
      applyData(m, data);
      return { count: 1 };
    }),
    update: vi.fn(
      async ({ where, data }: { where: { id?: string; userId?: string }; data: Record<string, unknown> }) => {
        const m = memberBy(where);
        if (!m) throw new Error("not found");
        applyData(m, data);
        return { ...m };
      },
    ),
    create: vi.fn(
      async ({
        data,
      }: {
        data: Omit<Member, "id" | "passwordHash" | "totpEnabled" | "totpSecretEnc" | "failedLogins" | "lockedUntil">;
      }) => {
        const m: Member = {
          id: `m${store.members.size + 1}`,
          passwordHash: null,
          totpEnabled: false,
          totpSecretEnc: null,
          failedLogins: 0,
          lockedUntil: null,
          ...data,
        };
        store.members.set(m.id, m);
        return m;
      },
    ),
    count: vi.fn(
      async ({ where }: { where: { role: string } }) =>
        [...store.members.values()].filter((m) => m.role === where.role).length,
    ),
  },
  adminInvite: {
    findUnique: vi.fn(
      async ({ where }: { where: { email: string } }) =>
        [...store.invites.values()].find((i) => i.email === where.email) ?? null,
    ),
    deleteMany: vi.fn(async ({ where }: { where: { id: string } }) => ({
      count: store.invites.delete(where.id) ? 1 : 0,
    })),
  },
  auditLog: {
    findFirst: vi.fn(
      async ({ where }: { where: { action: string; targetId: string } }) =>
        store.audits.find((a) => a.action === where.action && a.targetId === where.targetId) ?? null,
    ),
  },
};

vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/server/queue", () => ({ redisConnection: () => null }));
vi.mock("@/lib/crypto", () => ({ emailHash: (e: string) => `h:${e}`, decrypt: (s: string) => s }));
vi.mock("@/server/audit", () => ({
  audit: vi.fn(async (a: { action: string; targetType?: string; targetId?: string }) => {
    store.audits.push(a);
  }),
}));

const { checkTotp, MAX_TOTP_FAILURES } = await import("@/server/auth/totp");
const { checkAdminPasswordLogin, hashPassword, needsRehash, MAX_FAILED } = await import("@/server/auth/password");
const { ensureAdminBootstrap, inviteExpired, ADMIN_INVITE_TTL_MS } = await import("@/server/auth/login");

let seq = 0;
const uid = () => `u-${++seq}-${Math.random().toString(36).slice(2)}`;

beforeEach(() => {
  store.users.clear();
  store.members.clear();
  store.invites.clear();
  store.audits.length = 0;
  vi.unstubAllEnvs();
});

describe("TOTP: chống dò mã và dùng lại mã", () => {
  it("mã đúng dùng được một lần; dùng lại cùng mã bị từ chối", async () => {
    const secret = generateSecret();
    const user = uid();
    const code = await generate({ secret });
    expect(await checkTotp(user, secret, code)).toBe("ok");
    expect(await checkTotp(user, secret, code)).toBe("replay");
  });

  it("sai quá số lần cho phép → tạm chặn, kể cả khi sau đó nhập đúng", async () => {
    const secret = generateSecret();
    const user = uid();
    expect(await checkTotp(user, secret, "12a456")).toBe("format");
    for (let i = 0; i < MAX_TOTP_FAILURES; i++) {
      const wrong = String((Number(await generate({ secret })) + 500_000) % 1_000_000).padStart(6, "0");
      expect(await checkTotp(user, secret, wrong)).toBe("invalid");
    }
    expect(await checkTotp(user, secret, await generate({ secret }))).toBe("throttled");
  });
});

describe("đăng nhập mật khẩu quản trị", () => {
  async function seedAdmin(opts: { totp?: string } = {}) {
    const userId = uid();
    const email = `${userId}@noti.vn`;
    store.users.set(userId, { id: userId, status: "ACTIVE", emailHash: `h:${email}` });
    const m: Member = {
      id: `m-${userId}`,
      userId,
      role: "ADMIN",
      passwordHash: await hashPassword("Dung-Mat-Khau-2026"),
      totpEnabled: Boolean(opts.totp),
      totpSecretEnc: opts.totp ?? null,
      failedLogins: 0,
      lockedUntil: null,
    };
    store.members.set(m.id, m);
    return { email, member: m };
  }

  it(`sai ${MAX_FAILED} lần → khoá, mật khẩu đúng cũng bị từ chối`, async () => {
    const { email, member } = await seedAdmin();
    for (let i = 0; i < MAX_FAILED; i++)
      expect((await checkAdminPasswordLogin({ email, password: "Sai-Mat-Khau-1" })).ok).toBe(false);
    expect(member.lockedUntil?.getTime()).toBeGreaterThan(Date.now());
    expect(await checkAdminPasswordLogin({ email, password: "Dung-Mat-Khau-2026" })).toEqual({
      ok: false,
      reason: "locked",
    });
  });

  it("gửi song song nhiều yêu cầu cũng không vượt số lần thử", async () => {
    const { email } = await seedAdmin();
    const verify = vi.spyOn(db.adminMember, "updateMany");
    const results = await Promise.all(
      Array.from({ length: 12 }, () => checkAdminPasswordLogin({ email, password: "Sai-Mat-Khau-1" })),
    );
    expect(verify).toHaveBeenCalled();
    const invalid = results.filter((r) => !r.ok && r.reason === "invalid").length;
    expect(invalid).toBeLessThanOrEqual(MAX_FAILED);
    expect(results.some((r) => !r.ok && r.reason === "locked")).toBe(true);
  });

  it("sai mã 2FA tính vào số lần sai; thiếu mã thì không tính", async () => {
    const secret = generateSecret();
    const { email, member } = await seedAdmin({ totp: secret });
    expect(await checkAdminPasswordLogin({ email, password: "Dung-Mat-Khau-2026" })).toEqual({
      ok: false,
      reason: "totp_required",
    });
    expect(member.failedLogins).toBe(0);
    const wrong = String((Number(await generate({ secret })) + 500_000) % 1_000_000).padStart(6, "0");
    expect(await checkAdminPasswordLogin({ email, password: "Dung-Mat-Khau-2026", code: wrong })).toEqual({
      ok: false,
      reason: "totp_invalid",
    });
    expect(member.failedLogins).toBe(1);
    const ok = await checkAdminPasswordLogin({
      email,
      password: "Dung-Mat-Khau-2026",
      code: await generate({ secret }),
    });
    expect(ok.ok).toBe(true);
    expect(member.failedLogins).toBe(0);
  });

  it("email không phải quản trị viên: cùng thông báo 'invalid'", async () => {
    expect(await checkAdminPasswordLogin({ email: "khong-co@noti.vn", password: "Bat-Ky-2026!" })).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("hash tham số cũ được đánh dấu cần băm lại", async () => {
    expect(needsRehash(await hashPassword("Mat-Khau-Moi-2026"))).toBe(false);
    expect(needsRehash("scrypt$16384$8$1$AAAA$BBBB")).toBe(true);
    expect(needsRehash(null)).toBe(true);
  });
});

describe("cấp quyền chủ sở hữu khởi tạo và lời mời", () => {
  it("email bootstrap được cấp Chủ sở hữu lần đầu, bị gỡ thì không tự cấp lại", async () => {
    vi.stubEnv("ADMIN_BOOTSTRAP_EMAILS", "owner@noti.vn");
    store.members.set("m-other", {
      id: "m-other",
      userId: "other",
      role: "OWNER",
      passwordHash: null,
      totpEnabled: false,
      totpSecretEnc: null,
      failedLogins: 0,
      lockedUntil: null,
    });
    await ensureAdminBootstrap("owner", "Owner@noti.vn");
    expect(memberBy({ userId: "owner" })?.role).toBe("OWNER");
    // Chủ sở hữu khác gỡ quyền
    store.members.delete(memberBy({ userId: "owner" })!.id);
    await ensureAdminBootstrap("owner", "owner@noti.vn");
    expect(memberBy({ userId: "owner" })).toBeNull();
  });

  it("không còn chủ sở hữu nào → email bootstrap được cấp lại (khôi phục)", async () => {
    vi.stubEnv("ADMIN_BOOTSTRAP_EMAILS", "owner@noti.vn");
    store.audits.push({ action: "admin.bootstrap", targetType: "user", targetId: "owner" });
    await ensureAdminBootstrap("owner", "owner@noti.vn");
    expect(memberBy({ userId: "owner" })?.role).toBe("OWNER");
  });

  it("lời mời quá 7 ngày không còn hiệu lực (và bị huỷ)", async () => {
    vi.stubEnv("ADMIN_BOOTSTRAP_EMAILS", "");
    const old = new Date(Date.now() - ADMIN_INVITE_TTL_MS - 60_000);
    expect(inviteExpired(old)).toBe(true);
    store.invites.set("i1", { id: "i1", email: "moi@noti.vn", role: "ADMIN", invitedBy: "x", createdAt: old });
    await ensureAdminBootstrap("u-moi", "moi@noti.vn");
    expect(memberBy({ userId: "u-moi" })).toBeNull();
    expect(store.invites.size).toBe(0);
  });

  it("lời mời còn hạn được nhận đúng một lần", async () => {
    vi.stubEnv("ADMIN_BOOTSTRAP_EMAILS", "");
    store.invites.set("i2", {
      id: "i2",
      email: "moi2@noti.vn",
      role: "SUPPORT",
      invitedBy: "x",
      createdAt: new Date(),
    });
    await Promise.all([ensureAdminBootstrap("u-a", "moi2@noti.vn"), ensureAdminBootstrap("u-b", "moi2@noti.vn")]);
    const granted = ["u-a", "u-b"].filter((u) => memberBy({ userId: u }));
    expect(granted).toHaveLength(1);
    expect(memberBy({ userId: granted[0] })?.role).toBe("SUPPORT");
  });
});
