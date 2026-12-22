import { beforeEach, describe, expect, it, vi } from "vitest";

/** Hành động quản trị thông báo: lưu tiêu đề + nội dung, bật/tắt nhanh chỉ đổi cờ, xoá. */

const created: Array<Record<string, unknown>> = [];
const updated: Array<{ where: { id: string }; data: Record<string, unknown> }> = [];
const deleted: string[] = [];
const audits: Array<Record<string, unknown>> = [];

vi.mock("@/lib/db", () => ({
  db: {
    announcement: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        created.push(data);
        return { id: "ann_new" };
      }),
      update: vi.fn(async (arg: { where: { id: string }; data: Record<string, unknown> }) => {
        updated.push(arg);
        return { id: arg.where.id };
      }),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => void deleted.push(where.id)),
    },
  },
}));
vi.mock("@/server/auth/session", () => ({
  assertAdmin: vi.fn(async () => ({ id: "admin_1", admin: { role: "ADMIN" } })),
  assertReauth: vi.fn(),
}));
vi.mock("@/server/audit", () => ({ audit: vi.fn(async (e: Record<string, unknown>) => void audits.push(e)) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { upsertAnnouncement, setAnnouncementActive, deleteAnnouncement } = await import("@/server/admin/misc");

beforeEach(() => {
  created.length = 0;
  updated.length = 0;
  deleted.length = 0;
  audits.length = 0;
});

describe("upsertAnnouncement", () => {
  it("lưu tiêu đề và nội dung, ngày giờ nhập là giờ Việt Nam", async () => {
    const r = await upsertAnnouncement({
      title: "  Bảo trì tối nay ",
      content: "Từ **23h** đến 1h sáng.\n\n- Web\n- Ứng dụng",
      level: "warning",
      audience: "CANDIDATE",
      isActive: true,
      startsAt: "2026-12-22T20:00",
      endsAt: "2026-12-23T02:00",
    });
    expect(r.ok).toBe(true);
    expect(created).toHaveLength(1);
    const row = created[0]!;
    expect(row.title).toBe("Bảo trì tối nay");
    expect(row.content).toBe("Từ **23h** đến 1h sáng.\n\n- Web\n- Ứng dụng");
    expect(row.level).toBe("warning");
    expect(row.audience).toBe("CANDIDATE");
    expect((row.startsAt as Date).toISOString()).toBe("2026-12-22T13:00:00.000Z");
    expect((row.endsAt as Date).toISOString()).toBe("2026-12-22T19:00:00.000Z");
  });

  it("có id thì sửa chứ không tạo mới", async () => {
    const r = await upsertAnnouncement({ id: "ann_old", title: "Tiêu đề mới" });
    expect(r.ok).toBe(true);
    expect(created).toHaveLength(0);
    expect(updated[0]?.where.id).toBe("ann_old");
    expect(updated[0]?.data.title).toBe("Tiêu đề mới");
    expect(updated[0]?.data.content).toBe("");
  });

  it("thiếu tiêu đề thì báo lỗi theo từng ô và không ghi gì", async () => {
    const r = await upsertAnnouncement({ title: "  " });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors?.title).toBeTruthy();
    expect(created).toHaveLength(0);
  });

  it("nội dung quá dài bị từ chối", async () => {
    const r = await upsertAnnouncement({ title: "Tiêu đề", content: "x".repeat(2001) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors?.content).toBeTruthy();
    expect(created).toHaveLength(0);
  });

  it("kết thúc trước bắt đầu bị từ chối", async () => {
    const r = await upsertAnnouncement({
      title: "Tiêu đề",
      startsAt: "2026-12-23T08:00",
      endsAt: "2026-12-22T08:00",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors?.endsAt).toBeTruthy();
    expect(created).toHaveLength(0);
  });

  it("nhật ký kiểm toán không chứa tiêu đề hay nội dung", async () => {
    await upsertAnnouncement({ title: "Tiêu đề bí mật", content: "Nội dung bí mật" });
    expect(audits).toHaveLength(1);
    const dump = JSON.stringify(audits[0]);
    expect(dump).not.toContain("bí mật");
    expect(audits[0]?.meta).toMatchObject({ hasContent: true });
  });
});

describe("setAnnouncementActive", () => {
  it("chỉ đổi cờ hiển thị, không đụng tiêu đề hay nội dung", async () => {
    const off = await setAnnouncementActive({ id: "ann_1", isActive: false });
    expect(off.ok).toBe(true);
    expect(updated[0]).toEqual({ where: { id: "ann_1" }, data: { isActive: false } });
    const on = await setAnnouncementActive({ id: "ann_1", isActive: true });
    expect(on.ok).toBe(true);
    if (on.ok) expect(on.message).toBe("Đã bật thông báo.");
    if (off.ok) expect(off.message).toBe("Đã tắt thông báo.");
  });

  it("dữ liệu sai bị từ chối", async () => {
    const r = await setAnnouncementActive({ id: "", isActive: true });
    expect(r.ok).toBe(false);
    expect(updated).toHaveLength(0);
  });
});

describe("deleteAnnouncement", () => {
  it("xoá đúng thông báo và ghi nhật ký", async () => {
    const r = await deleteAnnouncement({ id: "ann_9" });
    expect(r.ok).toBe(true);
    expect(deleted).toEqual(["ann_9"]);
    expect(audits[0]?.action).toBe("announcement.delete");
  });
});
