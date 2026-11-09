import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/server/settings", () => ({ getSetting: vi.fn(async () => ({ jobSeekingDays: 30 })) }));

import {
  buildCandidateWhere,
  candidateFilterSchema,
  hasInterestFilter,
  INTEREST_TRANSACTIONAL_ERROR,
  interestPurposeError,
  interestWhere,
} from "./filter";

const CUTOFF = new Date("2026-09-11T00:00:00Z");

describe("bộ lọc nhu cầu tìm việc", () => {
  it("schema nhận các điều kiện mới, bỏ cấp bậc không hợp lệ bằng lỗi", () => {
    expect(
      candidateFilterSchema.parse({
        jobSeeking: true,
        interestFieldIds: ["f1"],
        interestRoleIds: ["r1"],
        interestProvinceIds: ["p-hn"],
        interestSeniorities: ["senior"],
      }),
    ).toMatchObject({ jobSeeking: true, interestSeniorities: ["senior"] });
    expect(candidateFilterSchema.safeParse({ interestSeniorities: ["sieu-cap"] }).success).toBe(false);
  });

  it("mỗi loại là 1 điều kiện some(kind, refId in ...) - không N+1", () => {
    const where = interestWhere(
      {
        jobSeeking: true,
        interestFieldIds: ["f1", "f2"],
        interestRoleIds: ["r1"],
        interestCompanyIds: ["c1"],
        interestProvinceIds: ["p-hn"],
        interestSeniorities: ["junior", "senior"],
      },
      CUTOFF,
    );
    expect(where).toEqual([
      { jobSeekingAt: { gte: CUTOFF } },
      { jobInterests: { some: { kind: "FIELD", refId: { in: ["f1", "f2"] } } } },
      { jobInterests: { some: { kind: "ROLE", refId: { in: ["r1"] } } } },
      { jobInterests: { some: { kind: "COMPANY", refId: { in: ["c1"] } } } },
      { jobInterests: { some: { kind: "PROVINCE", refId: { in: ["p-hn"] } } } },
      { jobInterests: { some: { kind: "SENIORITY", refId: { in: ["junior", "senior"] } } } },
    ]);
    expect(interestWhere({ jobSeeking: false }, CUTOFF)).toEqual([
      { OR: [{ jobSeekingAt: null }, { jobSeekingAt: { lt: CUTOFF } }] },
    ]);
    expect(interestWhere({ interestRoleIds: [] }, CUTOFF)).toEqual([]);
    expect(hasInterestFilter({})).toBe(false);
    expect(hasInterestFilter({ jobSeeking: false })).toBe(true);
  });

  it("buildCandidateWhere dùng mcp.jobSeekingDays cho mốc đang tìm việc", async () => {
    const before = Date.now();
    const where = await buildCandidateWhere({ jobSeeking: true, interestProvinceIds: ["p-hcm"] });
    const and = where.AND as Array<Record<string, unknown>>;
    const seeking = and.find((c) => "jobSeekingAt" in c) as { jobSeekingAt: { gte: Date } };
    const days = (before - seeking.jobSeekingAt.gte.getTime()) / 86_400_000;
    expect(Math.round(days)).toBe(30);
    expect(and).toContainEqual({ jobInterests: { some: { kind: "PROVINCE", refId: { in: ["p-hcm"] } } } });
  });

  it("tin giao dịch không được lọc theo nhu cầu tìm việc", () => {
    expect(interestPurposeError("TRANSACTIONAL", { interestRoleIds: ["r1"] })).toBe(INTEREST_TRANSACTIONAL_ERROR);
    expect(interestPurposeError("TRANSACTIONAL", { jobSeeking: true })).toBe(INTEREST_TRANSACTIONAL_ERROR);
    expect(interestPurposeError("TRANSACTIONAL", { fieldIds: ["f1"] })).toBeNull();
    expect(interestPurposeError("MARKETING", { interestRoleIds: ["r1"] })).toBeNull();
  });
});
