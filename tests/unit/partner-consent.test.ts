import { beforeEach, describe, expect, it, vi } from "vitest";

const viewer = { id: "u1" };
const tx = {
  acquisition: { findUnique: vi.fn(), update: vi.fn() },
  consentRecord: { create: vi.fn() },
};
const count = vi.fn();
const record = vi.fn();
const current = vi.fn();

vi.mock("@/server/auth/session", () => ({ assertUser: vi.fn(async () => viewer) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    user: { count },
    analyticsEvent: { count: vi.fn(async () => 7) },
  },
}));
vi.mock("@/server/legal", () => ({ recordConsent: record, getPublishedDoc: vi.fn() }));
vi.mock("@/server/partners/consent", () => ({ loadUserPartnerConsent: current }));

const { setPartnerConsentAction } = await import("@/server/partners/consent-actions");
const { partnerStats } = await import("@/server/partners/report");

const offer = { slug: "soict", name: "SoICT", text: "câu đồng ý", hash: "abc", privacyVersion: "2.10.0" };

beforeEach(() => {
  vi.clearAllMocks();
  count.mockResolvedValue(0);
  tx.acquisition.findUnique.mockResolvedValue({ partnerConsentSlug: "soict" });
});

describe("đồng ý và rút đồng ý", () => {
  it("chỉ ghi khi đúng câu người dùng đã đọc, gắn đúng đối tác do máy chủ suy ra", async () => {
    current.mockResolvedValue({ name: "SoICT", agreed: false, offer });
    expect((await setPartnerConsentAction({ agree: true, hash: "sai" })).ok).toBe(false);
    expect(tx.acquisition.update).not.toHaveBeenCalled();

    expect((await setPartnerConsentAction({ agree: true, hash: "abc" })).ok).toBe(true);
    expect(tx.acquisition.update).toHaveBeenCalledWith({
      where: { userId: "u1" },
      data: { partnerConsentSlug: "soict" },
    });
    expect(record).toHaveBeenCalledWith(
      "u1",
      "PARTNER_STATS",
      true,
      { version: "2.10.0", contentHash: "abc" },
      tx,
      "soict",
    );
  });

  it("người không đến từ đối tác thì không đồng ý được", async () => {
    current.mockResolvedValue(null);
    expect((await setPartnerConsentAction({ agree: true, hash: "abc" })).ok).toBe(false);
    expect(record).not.toHaveBeenCalled();
  });

  it("rút được kể cả khi không còn mở (đối tác ẩn, chính sách đổi)", async () => {
    current.mockResolvedValue({ name: "SoICT", agreed: true, offer: null });
    expect((await setPartnerConsentAction({ agree: false })).ok).toBe(true);
    expect(tx.acquisition.update).toHaveBeenCalledWith({ where: { userId: "u1" }, data: { partnerConsentSlug: null } });
    expect(record).toHaveBeenCalledWith("u1", "PARTNER_STATS", false, null, tx, "soict");
  });
});

describe("số đưa ra ngoài chỉ gồm người đã đồng ý", () => {
  it("consentedOnly lọc theo sự đồng ý, không theo nguồn đăng ký", async () => {
    const before = new Date("2026-11-30T17:00:00Z");
    await partnerStats("soict", { before, consentedOnly: true });
    expect(count).toHaveBeenCalled();
    for (const [args] of count.mock.calls) {
      const cohort = args.where.AND ? args.where.AND[0] : args.where;
      expect(cohort.acquisition).toEqual({ is: { partnerConsentSlug: "soict" } });
      expect(cohort.createdAt).toEqual({ lt: before });
    }
  });
});
