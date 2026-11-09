import { beforeEach, describe, expect, it, vi } from "vitest";

/** A3: admin xoá CV (candidates.delete ∈ SENSITIVE_ACTIONS) cần mã 2FA; JD không còn CV nào dùng thì xoá theo. */

const deleted: string[] = [];
let otherCvsOnJd = 0;

vi.mock("@/lib/db", () => {
  const db = {
    cvDocument: {
      findUnique: vi.fn(async () => ({ userId: "user_1", jdId: "jd_1" })),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => void deleted.push(`cv:${where.id}`)),
      count: vi.fn(async () => otherCvsOnJd),
    },
    jobDescription: {
      delete: vi.fn(async ({ where }: { where: { id: string } }) => void deleted.push(`jd:${where.id}`)),
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(db)),
  };
  return { db };
});
vi.mock("@/server/auth/session", () => ({
  assertAdmin: vi.fn(async () => ({ id: "admin_1", admin: { role: "ADMIN" } })),
  assertReauth: vi.fn(async (_u: string, code: string | null | undefined) => {
    if (code !== "123456")
      throw new (await import("@/lib/action")).ActionError("Mã xác thực không đúng hoặc đã hết hạn.");
  }),
}));
vi.mock("@/server/audit", () => ({ audit: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { adminDeleteCv } = await import("@/server/admin/misc");

beforeEach(() => {
  deleted.length = 0;
  otherCvsOnJd = 0;
});

describe("adminDeleteCv", () => {
  it("thiếu / sai mã 2FA → không xoá", async () => {
    expect((await adminDeleteCv({ id: "cv_aaaaaaaa1" })).ok).toBe(false);
    expect((await adminDeleteCv({ id: "cv_aaaaaaaa1", code: "000000" })).ok).toBe(false);
    expect(deleted).toHaveLength(0);
  });
  it("mã đúng → xoá CV và JD mồ côi", async () => {
    expect((await adminDeleteCv({ id: "cv_aaaaaaaa1", code: "123456" })).ok).toBe(true);
    expect(deleted).toEqual(["cv:cv_aaaaaaaa1", "jd:jd_1"]);
  });
  it("JD còn CV khác dùng → giữ JD", async () => {
    otherCvsOnJd = 1;
    await adminDeleteCv({ id: "cv_aaaaaaaa1", code: "123456" });
    expect(deleted).toEqual(["cv:cv_aaaaaaaa1"]);
  });
});
