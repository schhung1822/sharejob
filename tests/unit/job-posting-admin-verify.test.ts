import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  assertAdmin: vi.fn(),
  getSetting: vi.fn(),
  setSetting: vi.fn(),
  audit: vi.fn(),
  notifyPoster: vi.fn(),
  revalidatePath: vi.fn(),
  postingFindUnique: vi.fn(),
  postingUpdateMany: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/db", () => ({
  db: {
    jobPosting: { findUnique: mocks.postingFindUnique, updateMany: mocks.postingUpdateMany },
  },
}));
vi.mock("@/server/auth/session", () => ({ assertAdmin: mocks.assertAdmin }));
vi.mock("@/server/audit", () => ({ audit: mocks.audit }));
vi.mock("@/server/settings", () => ({ getSetting: mocks.getSetting, setSetting: mocks.setSetting }));
vi.mock("@/server/jobposting/notify", () => ({ notifyPoster: mocks.notifyPoster }));

import { approveJobPostingAction } from "@/server/jobposting/admin";

const VERSION = "2026-12-12T03:00:00.000Z";

function settings(requireVerifiedEmployer: boolean) {
  mocks.getSetting.mockResolvedValue({ postingDays: 30, sampleWhenEmpty: false, requireVerifiedEmployer });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertAdmin.mockResolvedValue({ id: "admin1" });
  settings(false);
  mocks.postingUpdateMany.mockResolvedValue({ count: 1 });
});

describe("approveJobPostingAction - duyệt tin nhận hồ sơ qua sharejob.vn", () => {
  const approve = () => approveJobPostingAction({ id: "post1", version: VERSION });
  const before = (patch: Record<string, unknown> = {}, verifiedAt: Date | null = null) => ({
    acceptApplications: true,
    employer: { verifiedAt },
    ...patch,
  });

  it("doanh nghiệp chưa xác minh: không duyệt (không ai nộp được hồ sơ), kể cả khi công tắc xác minh đang tắt", async () => {
    mocks.postingFindUnique.mockResolvedValue(before());
    const r = await approve();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("xác minh doanh nghiệp") });
    expect(mocks.postingUpdateMany).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("doanh nghiệp đã xác minh: duyệt bình thường", async () => {
    mocks.postingFindUnique.mockResolvedValue(before({}, new Date()));
    expect(await approve()).toMatchObject({ ok: true });
    expect(mocks.postingUpdateMany).toHaveBeenCalledTimes(1);
  });

  it("tin gửi trước 16/12/2026 (chưa nhận hồ sơ qua sharejob.vn): không duyệt dù đã xác minh, báo cần từ chối để doanh nghiệp cập nhật", async () => {
    mocks.postingFindUnique.mockResolvedValue(before({ acceptApplications: false }, new Date()));
    const r = await approve();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("chưa nhận hồ sơ qua sharejob.vn") });
    expect(mocks.postingUpdateMany).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.notifyPoster).not.toHaveBeenCalled();
  });
});

describe("approveJobPostingAction - công tắc jobs.requireVerifiedEmployer", () => {
  const approve = () => approveJobPostingAction({ id: "post1", version: VERSION });
  const posting = (verifiedAt: Date | null, patch: Record<string, unknown> = {}) => ({
    acceptApplications: true,
    employer: { verifiedAt },
    ...patch,
  });

  it("bật: doanh nghiệp chưa xác minh thì không duyệt", async () => {
    settings(true);
    mocks.postingFindUnique.mockResolvedValue(posting(null));
    const r = await approve();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Xác minh doanh nghiệp") });
    expect(mocks.postingUpdateMany).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.notifyPoster).not.toHaveBeenCalled();
  });

  it("bật: doanh nghiệp đã xác minh thì duyệt bình thường", async () => {
    settings(true);
    mocks.postingFindUnique.mockResolvedValue(posting(new Date()));
    expect(await approve()).toMatchObject({ ok: true });
    expect(mocks.postingUpdateMany).toHaveBeenCalledTimes(1);
  });

  it("tắt công tắc cũng không mở được tin của doanh nghiệp chưa xác minh (mọi tin đều nhận hồ sơ qua sharejob.vn)", async () => {
    settings(false);
    mocks.postingFindUnique.mockResolvedValue(posting(null));
    expect(await approve()).toMatchObject({ ok: false });
    expect(mocks.postingUpdateMany).not.toHaveBeenCalled();
  });

  it("không đủ quyền: không đọc tin, không ghi gì", async () => {
    mocks.assertAdmin.mockRejectedValue(new Error("forbidden"));
    const r = await approve();
    expect(r.ok).toBe(false);
    expect(mocks.postingFindUnique).not.toHaveBeenCalled();
    expect(mocks.postingUpdateMany).not.toHaveBeenCalled();
  });
});
