import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Chọn mẫu từ thư viện mẫu CV (/app/mau-cv): createCvAction nhận ?mau=, chỉ ghi mẫu đang bật vào CV mới;
 * mẫu lạ, đã tắt hoặc mã sai hình thức thì bỏ qua (hệ thống gợi ý mẫu như thường) và không làm hỏng việc tạo CV.
 */

const created: Array<Record<string, unknown>> = [];
const enqueued: Array<{ name: string; data: unknown }> = [];
const templates = new Map<string, Record<string, unknown>>();

const tplRow = (id: string, isActive: boolean) => ({
  id,
  slug: `slug-${id}`,
  name: `Mẫu ${id}`,
  description: null,
  html: "<p></p>",
  css: "",
  manifest: {},
  designTokens: {},
  previewAccent: "#1e3a8a",
  isActive,
  updatedAt: new Date(0),
});

vi.mock("@/lib/db", () => {
  const tx = {
    jobDescription: { create: vi.fn(async () => ({ id: "jd_aaaaaaaaaa1" })) },
    cvDocument: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        created.push(data);
        return { id: "cv_aaaaaaaaaa1" };
      }),
    },
  };
  return {
    db: {
      $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
      cvDocument: { count: vi.fn(async () => 0) },
      cvTemplate: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => templates.get(where.id) ?? null),
      },
    },
  };
});
vi.mock("@/server/auth/session", () => ({ assertUser: vi.fn(async () => ({ id: "user_aaaaaaaa1" })) }));
vi.mock("@/server/queue", () => ({
  enqueue: vi.fn(async (name: string, data: unknown) => void enqueued.push({ name, data })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/tracking/server-events", () => ({ trackServerEvent: vi.fn(async () => "evt") }));
vi.mock("@/server/profile/repo", () => ({ getProfile: vi.fn(async () => ({ isComplete: true })) }));
vi.mock("@/server/jobboard", () => ({ getJobBySlug: vi.fn(async () => null) }));
vi.mock("@/server/settings", () => ({ getSetting: vi.fn(async () => ({ maxCvPerDay: 5, maxJdChars: 15000 })) }));
vi.mock("@/server/rate-limit", () => ({
  hitRateLimit: vi.fn(async () => ({ ok: true, count: 0, limit: 0, retryAfterSec: 0 })),
}));
vi.mock("@/server/messaging/transactional", () => ({ sendTransactional: vi.fn(async () => {}) }));
vi.mock("@/server/cv/own-data-guard", () => ({ assertNotOwnProfile: vi.fn(async () => {}) }));

const actions = await import("@/server/cv/actions");

const JD = "Chúng tôi tuyển Chuyên viên Marketing. Yêu cầu: 2 năm kinh nghiệm, thành thạo Facebook Ads và GA4. ".repeat(
  2,
);
const form = (extra: Record<string, string> = {}) => {
  const fd = new FormData();
  fd.set("jd", JD);
  for (const [k, v] of Object.entries(extra)) fd.set(k, v);
  return fd;
};

beforeEach(() => {
  created.length = 0;
  enqueued.length = 0;
  templates.clear();
  templates.set("tpl_aaaaaaaa01", tplRow("tpl_aaaaaaaa01", true));
  templates.set("tpl_aaaaaaaa02", tplRow("tpl_aaaaaaaa02", false));
});

describe("createCvAction - mẫu chọn từ thư viện", () => {
  it("không chọn mẫu thì CV chưa có mẫu (phân tích JD sẽ gợi ý)", async () => {
    const r = await actions.createCvAction(form());
    expect(r.ok).toBe(true);
    expect(created).toHaveLength(1);
    expect(created[0].templateId).toBeNull();
  });

  it("mẫu đang bật được ghi vào CV mới và việc phân tích vẫn được đưa vào hàng đợi", async () => {
    const r = await actions.createCvAction(form({ mau: "tpl_aaaaaaaa01" }));
    expect(r.ok).toBe(true);
    expect(created[0].templateId).toBe("tpl_aaaaaaaa01");
    expect(created[0].status).toBe("ANALYZING");
    expect(enqueued).toEqual([{ name: "cv.analyze", data: { cvId: "cv_aaaaaaaaaa1" } }]);
  });

  it("mẫu đã tắt bị bỏ qua, CV vẫn được tạo", async () => {
    const r = await actions.createCvAction(form({ mau: "tpl_aaaaaaaa02" }));
    expect(r.ok).toBe(true);
    expect(created[0].templateId).toBeNull();
  });

  it("mẫu không tồn tại hoặc mã sai hình thức bị bỏ qua", async () => {
    for (const mau of ["tpl_khongcoai99", "ngan", "a/../../etc/passwd", "x".repeat(200)]) {
      created.length = 0;
      const r = await actions.createCvAction(form({ mau }));
      expect(r.ok).toBe(true);
      expect(created[0].templateId).toBeNull();
    }
  });

  it("mẫu chọn kèm tin tuyển dụng không làm mất liên kết tin", async () => {
    const r = await actions.createCvAction(form({ mau: "tpl_aaaaaaaa01", viec: "khong-co-tin-nay" }));
    expect(r.ok).toBe(true);
    expect(created[0].templateId).toBe("tpl_aaaaaaaa01");
    expect(created[0].jobSlug).toBeNull();
  });
});
