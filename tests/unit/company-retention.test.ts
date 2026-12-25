import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ find: vi.fn(), del: vi.fn(), consent: vi.fn() }));
vi.mock("@/lib/db", () => {
  const db = {
    companyProfile: { findMany: m.find, deleteMany: m.del },
    consentRecord: { create: m.consent },
    $transaction: (fn: (tx: unknown) => unknown) => fn(db),
  };
  return { db };
});

import { hiddenPageWhere, purgeHiddenCompanyPages } from "@/server/company/cleanup";

const NOW = new Date("2026-12-25T00:00:00Z");
const row = (employerId: string, submittedAt: Date | null) => ({
  employerId,
  submittedAt,
  employer: { ownerId: "u1" },
});

beforeEach(() => {
  vi.clearAllMocks();
  m.del.mockResolvedValue({ count: 1 });
});

describe("tự xoá trang công ty không hiển thị", () => {
  it("tính cả trang đã duyệt mà doanh nghiệp mất xác minh, chỉ khi không còn tin và quá hạn", () => {
    expect(hiddenPageWhere(NOW)).toEqual({
      savedAt: { lt: NOW },
      employer: { postings: { none: {} } },
      OR: [{ liveAt: null }, { employer: { verifiedAt: null } }],
    });
  });

  it("trang từng gửi duyệt thì ghi bản rút đồng ý, trang nháp thì không", async () => {
    m.find.mockResolvedValue([row("e1", NOW), row("e2", null)]);
    expect(await purgeHiddenCompanyPages(NOW, 180)).toBe(2);
    expect(m.consent).toHaveBeenCalledTimes(1);
    expect(m.consent.mock.calls[0]![0].data).toMatchObject({
      type: "COMPANY_PAGE_PUBLIC",
      granted: false,
      channel: "system",
      refId: "e1",
    });
  });

  it("người đăng vừa lưu lại trong lúc dọn thì không xoá, không ghi gì", async () => {
    m.find.mockResolvedValue([row("e1", NOW)]);
    m.del.mockResolvedValue({ count: 0 });
    expect(await purgeHiddenCompanyPages(NOW, 180)).toBe(0);
    expect(m.consent).not.toHaveBeenCalled();
  });
});
