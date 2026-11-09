import { beforeEach, describe, expect, it, vi } from "vitest";

const settings = vi.hoisted(() => ({ mcp: { trackJobInterest: true, jobSeekingDays: 60 } }));
const db = vi.hoisted(() => ({
  user: { updateMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  jobInterest: { upsert: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn() },
  legalDocument: { findFirst: vi.fn() },
  $transaction: vi.fn(),
}));
const catalogLabels = vi.hoisted(() => vi.fn());

vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/server/settings", () => ({ getSetting: vi.fn(async (k: "mcp") => settings[k]) }));
vi.mock("@/server/knowledge/query", () => ({ catalogLabels }));

import {
  MAX_INTEREST_ENTITIES,
  dedupeInterest,
  hasInterest,
  isJobSeeking,
  policyAllowsInterest,
  purgeStaleJobInterest,
  recordJobInterest,
  resetInterestPolicyCache,
  type InterestEntity,
} from "./interest";

const NOW = new Date("2026-11-10T03:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  settings.mcp = { trackJobInterest: true, jobSeekingDays: 60 };
  db.user.updateMany.mockResolvedValue({ count: 1 });
  db.jobInterest.upsert.mockImplementation((args: unknown) => args);
  db.$transaction.mockResolvedValue([]);
  db.legalDocument.findFirst.mockResolvedValue({ version: "1.2.0", effectiveAt: new Date("2026-11-01T00:00:00Z") });
  resetInterestPolicyCache();
  // Danh mục giả: chỉ id bắt đầu bằng "ok-" là thực thể có thật
  catalogLabels.mockImplementation(async (input: Record<string, Array<string | null | undefined>>) => {
    const kinds: Record<string, InterestEntity["kind"]> = {
      roleIds: "ROLE",
      companyIds: "COMPANY",
      fieldIds: "FIELD",
      provinceIds: "PROVINCE",
      seniorities: "SENIORITY",
    };
    return Object.entries(input).flatMap(([k, ids]) =>
      (ids ?? [])
        .filter((id): id is string => Boolean(id && (id.startsWith("ok-") || k === "seniorities")))
        .map((id) => ({ kind: kinds[k], refId: id, label: `Nhãn ${id}` })),
    );
  });
});

describe("dedupeInterest / hasInterest", () => {
  it("bỏ trùng theo kind+refId, bỏ rỗng, giới hạn số lượng", () => {
    const e = (kind: InterestEntity["kind"], refId: string): InterestEntity => ({ kind, refId, label: refId });
    const out = dedupeInterest([e("ROLE", "a"), e("ROLE", "a"), e("FIELD", "a"), e("ROLE", ""), e("PROVINCE", "p")]);
    expect(out.map((x) => `${x.kind}:${x.refId}`)).toEqual(["ROLE:a", "FIELD:a", "PROVINCE:p"]);
    const many = Array.from({ length: 30 }, (_, i) => e("COMPANY", `c${i}`));
    expect(dedupeInterest(many)).toHaveLength(MAX_INTEREST_ENTITIES);
  });

  it("hasInterest chỉ true khi có id/cấp bậc thật", () => {
    expect(hasInterest({ roleIds: [undefined], provinceIds: [null] })).toBe(false);
    expect(hasInterest({ seniorities: ["senior"] })).toBe(true);
  });
});

describe("recordJobInterest", () => {
  it("chỉ ghi thực thể có trong danh mục, upsert tăng count + đặt jobSeekingAt", async () => {
    const n = await recordJobInterest(
      "u1",
      {
        roleIds: ["ok-r1", "câu chữ tự do người dùng gõ"],
        fieldIds: ["ok-f1", "ok-f1"],
        provinceIds: [null],
        seniorities: ["senior"],
      },
      NOW,
    );
    expect(n).toBe(3);
    expect(db.user.updateMany).toHaveBeenCalledWith({
      where: { id: "u1", status: "ACTIVE", jobInterestOptOutAt: null },
      data: { jobSeekingAt: NOW },
    });
    const upserts = db.jobInterest.upsert.mock.calls.map((c) => c[0]);
    expect(upserts.map((u) => u.where.userId_kind_refId)).toEqual([
      { userId: "u1", kind: "ROLE", refId: "ok-r1" },
      { userId: "u1", kind: "FIELD", refId: "ok-f1" },
      { userId: "u1", kind: "SENIORITY", refId: "senior" },
    ]);
    expect(upserts[0].update).toEqual({ count: { increment: 1 }, lastSeenAt: NOW, label: "Nhãn ok-r1" });
    expect(upserts[0].create).toMatchObject({ userId: "u1", kind: "ROLE", refId: "ok-r1", label: "Nhãn ok-r1" });
    expect(JSON.stringify(upserts)).not.toContain("câu chữ");
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it("giới hạn số thực thể mỗi lần gọi", async () => {
    const ids = Array.from({ length: 25 }, (_, i) => `ok-c${i}`);
    const n = await recordJobInterest("u1", { companyIds: ids, fieldIds: ids.map((x) => `${x}f`) });
    expect(n).toBe(MAX_INTEREST_ENTITIES);
    expect(db.jobInterest.upsert).toHaveBeenCalledTimes(MAX_INTEREST_ENTITIES);
  });

  it("tắt mcp.trackJobInterest / không có thực thể / tài khoản không hoạt động → không ghi", async () => {
    settings.mcp.trackJobInterest = false;
    expect(await recordJobInterest("u1", { roleIds: ["ok-r1"] })).toBe(0);
    expect(db.user.updateMany).not.toHaveBeenCalled();

    settings.mcp.trackJobInterest = true;
    expect(await recordJobInterest("u1", { roleIds: ["lạ"] })).toBe(0);
    expect(await recordJobInterest("u1", {})).toBe(0);
    expect(db.user.updateMany).not.toHaveBeenCalled();

    db.user.updateMany.mockResolvedValue({ count: 0 });
    expect(await recordJobInterest("u1", { roleIds: ["ok-r1"] })).toBe(0);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("không bao giờ ném lỗi; log chỉ có mã lỗi", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    db.$transaction.mockRejectedValue(new Error("Unique constraint failed\nuserId=u1 refId=ok-r1"));
    await expect(recordJobInterest("u1", { roleIds: ["ok-r1"] })).resolves.toBe(0);
    expect(spy.mock.calls.map((c) => c.join(" ")).join(" ")).not.toContain("u1");
    spy.mockRestore();
  });
});

describe("chính sách có hiệu lực", () => {
  it("policyAllowsInterest: cần bản ≥ 1.2.0 đã tới ngày hiệu lực", () => {
    const past = new Date("2026-11-01T00:00:00Z");
    expect(policyAllowsInterest({ version: "1.2.0", effectiveAt: past }, NOW)).toBe(true);
    expect(policyAllowsInterest({ version: "1.10.0", effectiveAt: past }, NOW)).toBe(true);
    expect(policyAllowsInterest({ version: "2.0", effectiveAt: past }, NOW)).toBe(false);
    expect(policyAllowsInterest({ version: "1.1.9", effectiveAt: past }, NOW)).toBe(false);
    expect(policyAllowsInterest({ version: "1.2.0", effectiveAt: new Date("2026-11-17T00:00:00Z") }, NOW)).toBe(false);
    expect(policyAllowsInterest({ version: "1.2.0", effectiveAt: null }, NOW)).toBe(false);
    expect(policyAllowsInterest(null, NOW)).toBe(false);
  });

  it("chính sách chưa hiệu lực → không ghi (kể cả khi bật cài đặt)", async () => {
    db.legalDocument.findFirst.mockResolvedValue({ version: "1.2.0", effectiveAt: new Date("2026-11-17T00:00:00Z") });
    expect(await recordJobInterest("u1", { roleIds: ["ok-r1"] }, NOW)).toBe(0);
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });

  it("purgeStaleJobInterest xoá mục quá hạn + bỏ jobSeekingAt cũ", async () => {
    db.$transaction.mockImplementation(async (ops: unknown[]) => ops.map(() => ({ count: 2 })));
    db.jobInterest.deleteMany.mockImplementation((a: unknown) => a);
    db.user.updateMany.mockImplementation((a: unknown) => a);
    expect(await purgeStaleJobInterest(365, NOW)).toEqual({ interests: 2, users: 2 });
    const cutoff = new Date(NOW.getTime() - 365 * 86_400_000);
    expect(db.jobInterest.deleteMany).toHaveBeenCalledWith({ where: { lastSeenAt: { lt: cutoff } } });
    expect(db.user.updateMany).toHaveBeenCalledWith({
      where: { jobSeekingAt: { lt: cutoff } },
      data: { jobSeekingAt: null },
    });
  });
});

describe("isJobSeeking", () => {
  it("trong N ngày gần nhất", () => {
    expect(isJobSeeking({ jobSeekingAt: null }, 60, NOW)).toBe(false);
    expect(isJobSeeking({ jobSeekingAt: new Date("2026-10-01T00:00:00Z") }, 60, NOW)).toBe(true);
    expect(isJobSeeking({ jobSeekingAt: "2026-08-01T00:00:00Z" }, 60, NOW)).toBe(false);
    expect(isJobSeeking({ jobSeekingAt: "2026-08-01T00:00:00Z" }, 120, NOW)).toBe(true);
  });
});
