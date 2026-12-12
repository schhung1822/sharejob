import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  findPosting: vi.fn(),
  findLogo: vi.fn(),
  getViewer: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    jobPosting: { findUnique: mocks.findPosting },
    jobPostingLogo: { findUnique: mocks.findLogo },
  },
}));
vi.mock("@/server/auth/session", () => ({ getViewer: mocks.getViewer }));

import { GET } from "@/app/api/viec-lam/logo/[slug]/route";

const FUTURE = new Date(Date.now() + 10 * 86_400_000);
const PAST = new Date(Date.now() - 86_400_000);
const LOGO_AT = new Date("2026-12-05T03:04:05Z");
const BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]);

const posting = (patch: Record<string, unknown> = {}) => ({
  id: "p1",
  status: "PUBLISHED",
  deadline: FUTURE,
  logoAt: LOGO_AT,
  employer: { ownerId: "owner", owner: { status: "ACTIVE" } },
  ...patch,
});

const call = (slug = "ke-toan-abc", v: string | null = String(LOGO_AT.getTime())) =>
  GET(
    {
      nextUrl: new URL(`http://localhost/api/viec-lam/logo/${slug}${v === null ? "" : `?v=${v}`}`),
    } as unknown as NextRequest,
    { params: Promise.resolve({ slug }) },
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findPosting.mockResolvedValue(posting());
  mocks.findLogo.mockResolvedValue({ data: BYTES });
  mocks.getViewer.mockResolvedValue(null);
});

describe("route logo tin tuyển dụng", () => {
  it("tin đang hiển thị: ai cũng xem được, ảnh WebP, không thể bị trình duyệt đoán thành loại khác", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-disposition")).toBe("inline");
    expect(res.headers.get("content-security-policy")).toContain("sandbox");
    expect(res.headers.get("cache-control")).toMatch(/^public, max-age=\d+, immutable$/);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(BYTES);
    // Tin công khai không cần phiên đăng nhập
    expect(mocks.getViewer).not.toHaveBeenCalled();
  });

  it("địa chỉ phiên bản cũ chỉ được cache ngắn", async () => {
    const res = await call("ke-toan-abc", "123");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=60");
  });

  it.each([
    ["chờ duyệt", { status: "PENDING" }],
    ["bị từ chối", { status: "REJECTED" }],
    ["đã đóng", { status: "CLOSED" }],
    ["hết hạn", { deadline: PAST }],
    ["chưa có hạn", { deadline: null }],
    ["tài khoản đăng tin bị khoá", { employer: { ownerId: "owner", owner: { status: "LOCKED" } } }],
  ])("tin %s: khách xem logo bị 404 và không đọc dữ liệu ảnh", async (_name, patch) => {
    mocks.findPosting.mockResolvedValue(posting(patch));
    const res = await call();
    expect(res.status).toBe(404);
    expect(mocks.findLogo).not.toHaveBeenCalled();
  });

  it("tin không có logo hoặc không có tin → 404", async () => {
    mocks.findPosting.mockResolvedValue(posting({ logoAt: null }));
    expect((await call()).status).toBe(404);
    mocks.findPosting.mockResolvedValue(null);
    expect((await call()).status).toBe(404);
    mocks.findPosting.mockResolvedValue(posting());
    mocks.findLogo.mockResolvedValue(null);
    expect((await call()).status).toBe(404);
  });

  it("chủ tin xem được logo của tin chưa hiển thị (xem trước trong form), không cache chung", async () => {
    mocks.findPosting.mockResolvedValue(posting({ status: "PENDING" }));
    mocks.getViewer.mockResolvedValue({ id: "owner", admin: null });
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });

  it("người khác đã đăng nhập không xem được logo của tin chưa hiển thị", async () => {
    mocks.findPosting.mockResolvedValue(posting({ status: "PENDING" }));
    mocks.getViewer.mockResolvedValue({ id: "other", admin: null });
    expect((await call()).status).toBe(404);
  });

  it.each(["VIEWER", "SUPPORT", "ADMIN", "OWNER"])("quản trị viên vai trò %s xem được logo để duyệt", async (role) => {
    mocks.findPosting.mockResolvedValue(posting({ status: "PENDING" }));
    mocks.getViewer.mockResolvedValue({ id: "admin", admin: { role, totpEnabled: false } });
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });

  it("chế độ xem giao diện (chưa có cơ sở dữ liệu): 404, không chạm cơ sở dữ liệu", async () => {
    const saved = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      expect((await call()).status).toBe(404);
      expect(mocks.findPosting).not.toHaveBeenCalled();
    } finally {
      process.env.DATABASE_URL = saved;
    }
  });

  it("slug có ký tự lạ → 404, không chạm cơ sở dữ liệu", async () => {
    for (const slug of ["A_B", "../etc/passwd", "x".repeat(101), "a b"]) {
      expect((await call(slug)).status).toBe(404);
    }
    expect(mocks.findPosting).not.toHaveBeenCalled();
  });
});
