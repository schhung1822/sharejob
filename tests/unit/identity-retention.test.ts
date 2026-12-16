import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  updateMany: vi.fn(),
  findMany: vi.fn(),
  deleteMany: vi.fn(),
  createMany: vi.fn(),
}));

vi.mock("@/lib/db", () => {
  const collaboratorIdentity = { findMany: mocks.findMany, deleteMany: mocks.deleteMany };
  const consentRecord = { createMany: mocks.createMany };
  return {
    db: {
      employer: { updateMany: mocks.updateMany },
      collaboratorIdentity,
      consentRecord,
      $transaction: async (ops: Array<Promise<unknown>>) => Promise.all(ops),
    },
  };
});
vi.mock("@/server/tracking/retention", () => ({ purgeOldAnalytics: vi.fn() }));
vi.mock("@/server/messaging/transactional", () => ({ sendTransactional: vi.fn() }));
vi.mock("@/server/audit", () => ({ audit: vi.fn() }));
vi.mock("@/server/settings", () => ({ getSetting: vi.fn() }));
vi.mock("@/server/privacy/erase", () => ({ scheduleErase: vi.fn() }));
vi.mock("@/server/privacy/dsr", () => ({ OPEN_DSR: [] }));
vi.mock("@/server/mcp/url", () => ({ appBaseUrl: () => "https://sharejob.example" }));

import { purgeExpiredCollaboratorIdentities, purgeExpiredIdNumbers } from "@/server/maintenance";
import { subjectRef } from "@/lib/crypto";

const root = process.cwd();
const migrationSql = readFileSync(
  join(root, "prisma/migrations/20261216023736_identity_documents/migration.sql"),
  "utf8",
).replace(/\r\n/g, "\n");
const NOW = new Date("2026-12-16T02:15:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.updateMany.mockResolvedValue({ count: 2 });
  mocks.findMany.mockResolvedValue([]);
  mocks.deleteMany.mockResolvedValue({ count: 0 });
  mocks.createMany.mockResolvedValue({ count: 0 });
});

describe("số CCCD của chủ hộ kinh doanh chờ xử lý quá hạn", () => {
  type Where = { idNumberEnc: unknown; OR: Array<Record<string, unknown>> };

  it("xoá số mã hoá quá hạn kèm mã băm và mốc thời gian (số đã hết hạn thì không còn gì để đối chiếu)", async () => {
    await expect(purgeExpiredIdNumbers(NOW, 30)).resolves.toBe(2);
    const arg = mocks.updateMany.mock.calls[0]![0] as { where: Where; data: Record<string, unknown> };
    expect(arg.data).toEqual({ idNumberEnc: null, idHash: null, idSubmittedAt: null, idExpiresAt: null });
    expect(arg.where.idNumberEnc).toEqual({ not: null });
  });

  it("hạn xoá lấy từ idExpiresAt ghi lúc gửi (câu đồng ý đã đọc), không phải từ cài đặt hiện tại", async () => {
    await purgeExpiredIdNumbers(NOW, 30);
    const { where } = mocks.updateMany.mock.calls[0]![0] as { where: Where };
    expect(where.OR).toContainEqual({ idExpiresAt: { lt: NOW } });
  });

  it("hồ sơ cũ chưa có idExpiresAt: lùi về idSubmittedAt cộng số ngày hiện tại; số không có mốc nào cũng bị xoá", async () => {
    await purgeExpiredIdNumbers(NOW, 7);
    const { where } = mocks.updateMany.mock.calls[0]![0] as { where: Where };
    const cut = new Date(NOW.getTime() - 7 * 86_400_000);
    expect(where.OR).toContainEqual({
      idExpiresAt: null,
      OR: [{ idSubmittedAt: { lt: cut } }, { idSubmittedAt: null }],
    });
  });
});

describe("danh tính cộng tác viên quá hạn lưu", () => {
  it("không có ai quá hạn: không xoá, không ghi bản rút đồng ý", async () => {
    await expect(purgeExpiredCollaboratorIdentities(NOW, 12)).resolves.toBe(0);
    expect(mocks.deleteMany).not.toHaveBeenCalled();
    expect(mocks.createMany).not.toHaveBeenCalled();
  });

  it("xoá hàng quá hạn theo số tháng trong câu đồng ý và ghi bản rút đồng ý kênh system cho từng người", async () => {
    mocks.findMany.mockResolvedValue([{ userId: "u1" }, { userId: "u2" }]);
    await expect(purgeExpiredCollaboratorIdentities(NOW, 12)).resolves.toBe(2);
    const where = (mocks.findMany.mock.calls[0]![0] as { where: { submittedAt: { lt: Date } } }).where;
    expect(where.submittedAt.lt.toISOString()).toBe("2025-12-16T02:15:00.000Z");
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { userId: { in: ["u1", "u2"] } } });
    expect(mocks.createMany.mock.calls[0]![0].data).toEqual([
      {
        userId: "u1",
        subjectRef: subjectRef("u1"),
        type: "COLLABORATOR_ID",
        granted: false,
        refId: "collaborator",
        channel: "system",
      },
      {
        userId: "u2",
        subjectRef: subjectRef("u2"),
        type: "COLLABORATOR_ID",
        granted: false,
        refId: "collaborator",
        channel: "system",
      },
    ]);
  });

  it("số tháng lấy từ tham số (cài đặt), không viết cứng", async () => {
    mocks.findMany.mockResolvedValue([]);
    await purgeExpiredCollaboratorIdentities(NOW, 6);
    const where = (mocks.findMany.mock.calls[0]![0] as { where: { submittedAt: { lt: Date } } }).where;
    expect(where.submittedAt.lt.toISOString()).toBe("2026-06-16T02:15:00.000Z");
  });
});

describe("xoá tài khoản kéo theo dữ liệu CCCD", () => {
  it("danh tính cộng tác viên xoá cùng tài khoản: ON DELETE CASCADE", () => {
    expect(migrationSql).toContain(
      'ADD CONSTRAINT "CollaboratorIdentity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE',
    );
  });

  it("hồ sơ doanh nghiệp (kèm số CCCD của chủ hộ) xoá cùng tài khoản: ON DELETE CASCADE từ migration gốc", () => {
    const sql = readFileSync(join(root, "prisma/migrations/20261211090000_job_postings/migration.sql"), "utf8");
    expect(sql).toContain(
      'ADD CONSTRAINT "Employer_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE',
    );
  });

  it("migration không đặt giá trị mặc định cho cột số CCCD", () => {
    expect(migrationSql).not.toMatch(/"idNumberEnc"[^,\n]*DEFAULT/);
    expect(migrationSql).not.toMatch(/"fullNameEnc"[^,\n]*DEFAULT/);
  });
});
