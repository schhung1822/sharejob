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
    applyEmailEnc: null,
    applyUrl: null,
    employer: { verifiedAt },
    ...patch,
  });

  it("tin chỉ nhận hồ sơ qua sharejob.vn mà doanh nghiệp chưa xác minh: không duyệt (không ai nộp được hồ sơ)", async () => {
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

  it("tin còn cách nhận hồ sơ khác (email hoặc đường dẫn): duyệt được dù chưa xác minh khi công tắc tắt", async () => {
    mocks.postingFindUnique.mockResolvedValue(before({ applyEmailEnc: "enc" }));
    expect(await approve()).toMatchObject({ ok: true });
    mocks.postingFindUnique.mockResolvedValue(before({ applyUrl: "https://vidu.vn/tuyen-dung" }));
    expect(await approve()).toMatchObject({ ok: true });
  });

  it("tin không nhận hồ sơ qua sharejob.vn: không bị ràng buộc xác minh khi công tắc tắt", async () => {
    mocks.postingFindUnique.mockResolvedValue(before({ acceptApplications: false, applyEmailEnc: "enc" }));
    expect(await approve()).toMatchObject({ ok: true });
  });
});

describe("approveJobPostingAction - công tắc jobs.requireVerifiedEmployer", () => {
  const approve = () => approveJobPostingAction({ id: "post1", version: VERSION });
  const posting = (verifiedAt: Date | null, patch: Record<string, unknown> = {}) => ({
    acceptApplications: false,
    applyEmailEnc: "enc",
    applyUrl: null,
    employer: { verifiedAt },
    ...patch,
  });

  it("bật: doanh nghiệp chưa xác minh thì không duyệt, kể cả tin có email nhận hồ sơ riêng", async () => {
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

  it("tắt: duyệt được tin của doanh nghiệp chưa xác minh (cách nhận hồ sơ khác vẫn còn)", async () => {
    settings(false);
    mocks.postingFindUnique.mockResolvedValue(posting(null));
    expect(await approve()).toMatchObject({ ok: true });
  });

  it("tắt công tắc không mở được tin chỉ nhận hồ sơ qua sharejob.vn khi chưa xác minh", async () => {
    settings(false);
    mocks.postingFindUnique.mockResolvedValue(posting(null, { acceptApplications: true, applyEmailEnc: null }));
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
