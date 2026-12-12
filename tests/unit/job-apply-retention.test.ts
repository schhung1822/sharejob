import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  postingFindMany: vi.fn(),
  postingDeleteMany: vi.fn(),
  employerDeleteMany: vi.fn(),
}));

// db giả KHÔNG có bảng jobApplication / jobApplicationFile: chạm vào là lỗi, tức là việc dọn tin phải xoá hồ sơ qua khoá ngoại
vi.mock("@/lib/db", () => ({
  db: {
    jobPosting: { findMany: mocks.postingFindMany, deleteMany: mocks.postingDeleteMany },
    employer: { deleteMany: mocks.employerDeleteMany },
  },
}));
vi.mock("@/server/tracking/retention", () => ({ purgeOldAnalytics: vi.fn() }));
vi.mock("@/server/messaging/transactional", () => ({ sendTransactional: vi.fn() }));
vi.mock("@/server/audit", () => ({ audit: vi.fn() }));
vi.mock("@/server/settings", () => ({ getSetting: vi.fn() }));
vi.mock("@/server/privacy/erase", () => ({ scheduleErase: vi.fn() }));
vi.mock("@/server/privacy/dsr", () => ({ OPEN_DSR: [] }));
vi.mock("@/server/mcp/url", () => ({ appBaseUrl: () => "https://sharejob.example" }));

import { purgeOldJobPostings } from "@/server/maintenance";

const root = process.cwd();
const schema = readFileSync(join(root, "prisma/schema.prisma"), "utf8").replace(/\r\n/g, "\n");
const migrationSql = readFileSync(
  join(root, "prisma/migrations/20261212064027_job_applications/migration.sql"),
  "utf8",
).replace(/\r\n/g, "\n");

const NOW = new Date("2026-12-12T02:15:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.postingDeleteMany.mockResolvedValue({ count: 1 });
  mocks.employerDeleteMany.mockResolvedValue({ count: 0 });
});

describe("hồ sơ ứng tuyển được giữ bằng đúng thời gian của tin", () => {
  it("dọn tin quá hạn lưu chỉ xoá tin - hồ sơ và bản PDF đi theo qua khoá ngoại, không có bước xoá riêng", async () => {
    mocks.postingFindMany.mockResolvedValue([{ id: "post1" }]);
    await expect(purgeOldJobPostings(NOW, 180)).resolves.toEqual({ postings: 1, employers: 0 });
    expect(mocks.postingDeleteMany).toHaveBeenCalledWith({ where: { id: { in: ["post1"] } } });
  });

  it("tin chờ duyệt bị bỏ quên quá hạn lưu cũng bị xoá (kèm hồ sơ của nó); tin chờ duyệt mới thì không", async () => {
    mocks.postingFindMany.mockResolvedValue([]);
    await purgeOldJobPostings(NOW, 180);
    const call = mocks.postingFindMany.mock.calls[0]![0] as { where: { OR: Array<Record<string, unknown>> } };
    const cutoff = new Date(NOW.getTime() - 180 * 86_400_000);
    // Chỉ chọn tin chờ duyệt có lần gửi / sửa cuối trước mốc cắt - không bao giờ chọn mọi tin chờ duyệt
    expect(call.where.OR).toContainEqual({
      status: { in: ["CLOSED", "REJECTED", "PENDING"] },
      updatedAt: { lt: cutoff },
    });
    expect(JSON.stringify(call.where)).not.toContain('"status":"PENDING"');
  });

  it("xoá tin (quá hạn lưu, người đăng xoá tin, hoặc xoá tài khoản người đăng) kéo theo hồ sơ rồi bản PDF: ON DELETE CASCADE", () => {
    for (const fk of [
      'ADD CONSTRAINT "JobApplication_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "JobPosting"("id") ON DELETE CASCADE',
      'ADD CONSTRAINT "JobApplicationFile_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "JobApplication"("id") ON DELETE CASCADE',
    ])
      expect(migrationSql).toContain(fk);
    expect(schema).toMatch(
      /posting\s+JobPosting\s+@relation\(fields: \[postingId\], references: \[id\], onDelete: Cascade\)/,
    );
    expect(schema).toMatch(
      /application\s+JobApplication\s+@relation\(fields: \[applicationId\], references: \[id\], onDelete: Cascade\)/,
    );
  });

  it("xoá tài khoản ứng viên kéo theo hồ sơ đã nộp rồi bản PDF: ON DELETE CASCADE", () => {
    expect(migrationSql).toContain(
      'ADD CONSTRAINT "JobApplication_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "User"("id") ON DELETE CASCADE',
    );
    expect(schema).toMatch(
      /applicant\s+User\s+@relation\(fields: \[applicantId\], references: \[id\], onDelete: Cascade\)/,
    );
  });

  it("bản PDF nằm ở bảng riêng (JobApplicationFile) để truy vấn danh sách không kéo dữ liệu nặng", () => {
    expect(schema).toMatch(/model JobApplicationFile \{[^}]*applicationId\s+String\s+@id[^}]*dataEnc\s+String/);
    expect(schema).not.toMatch(/model JobApplication \{[^}]*dataEnc/);
  });
});
