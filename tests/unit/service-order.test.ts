import { beforeEach, describe, expect, it, vi } from "vitest";
import { ORDER_LIMITS, orderConsentText } from "@/lib/service-order";
import { resetMemoryRateLimits } from "@/server/rate-limit";

/* Đơn đặt khu công nghiệp: cổng phiên bản, đồng ý, số người tối thiểu, liên hệ mã hoá, email không mang liên hệ. */

const sendEmail = vi.fn(async (_msg: { to: string; subject: string; text: string; html: string }) => ({}));
const createOrder = vi.fn(async (_args: { data: Record<string, unknown> }) => ({ id: "o1" }));
const createConsent = vi.fn(async (_args: { data: Record<string, unknown> }) => ({}));
const deleteMany = vi.fn(async (_args: unknown) => ({ count: 2 }));
let privacyVersion = "2.1.0";
let orderEnabled = true;
let ip = "203.0.113.7";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": ip }) }));
vi.mock("@/lib/db", () => ({
  db: {
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({ serviceOrder: { create: createOrder }, consentRecord: { create: createConsent } }),
    serviceOrder: { deleteMany: (a: unknown) => deleteMany(a) },
  },
}));
vi.mock("@/server/audit", () => ({ requestMeta: async () => ({ ip, userAgent: "test" }) }));
vi.mock("@/server/messaging/email", () => ({ sendEmail: (m: never) => sendEmail(m) }));
vi.mock("@/server/mcp/url", () => ({ appBaseUrl: async () => "https://sharejob.vn" }));
vi.mock("@/server/jobboard", () => ({
  getJobCatalog: async () => ({
    provinces: [
      { slug: "bac-ninh", name: "Bắc Ninh", isRemote: false },
      { slug: "tu-xa", name: "Làm việc từ xa", isRemote: true },
    ],
  }),
}));
vi.mock("@/server/legal", () => ({
  getPublishedDoc: async () => ({ version: privacyVersion }),
  hashContent: (s: string) => `hash:${s.length}`,
}));
vi.mock("@/server/settings", () => ({
  getSetting: async (key: string) =>
    ({
      recruiting: { orderEnabled, orderRetentionDays: 90 },
      company: { name: "Công ty Sharejob" },
      site: { name: "sharejob.vn", supportEmail: "ho-tro@sharejob.vn" },
      partner: { workerMinHeads: 20, technicianMinHeads: 50 },
    })[key],
}));

import { submitServiceOrderAction } from "@/server/orders/actions";
import { purgeOldServiceOrders } from "@/server/orders/expiry";
import { loadOrderGate } from "@/server/orders/gate";

const consentText = orderConsentText({ controller: "Công ty Sharejob", retentionDays: 90 });
const valid = {
  plan: "technician",
  companyName: "Công ty TNHH Linh Kiện",
  contactName: "Nguyễn Văn A",
  phone: "0912 345 678",
  email: "",
  headcount: "50",
  provinceSlug: "bac-ninh",
  detail: "Ca ngày",
  consent: true,
  consentText,
  website: "",
};

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test");
  vi.clearAllMocks();
  resetMemoryRateLimits();
  privacyVersion = "2.1.0";
  orderEnabled = true;
  ip = "203.0.113.7";
});

describe("loadOrderGate", () => {
  it("đóng khi tắt công tắc hoặc Chính sách bảo mật chưa đủ mới", async () => {
    expect((await loadOrderGate()).open).toBe(true);
    orderEnabled = false;
    expect((await loadOrderGate()).open).toBe(false);
    orderEnabled = true;
    privacyVersion = "2.0.0";
    expect((await loadOrderGate()).open).toBe(false);
  });
});

describe("submitServiceOrderAction", () => {
  it("lưu đơn với liên hệ mã hoá, ghi đồng ý, email báo không mang thông tin liên hệ", async () => {
    const r = await submitServiceOrderAction(valid);
    expect(r.ok).toBe(true);
    const data = createOrder.mock.calls[0]![0].data;
    expect(JSON.stringify(data)).not.toContain("0912");
    expect(JSON.stringify(data)).not.toContain("Nguyễn Văn A");
    expect(data.detailEnc).not.toBe("Ca ngày");
    const days = ((data.expiresAt as Date).getTime() - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(90);
    expect(createConsent.mock.calls[0]![0].data).toMatchObject({
      type: "SERVICE_ORDER",
      granted: true,
      refId: "o1",
      documentVersion: "2.1.0",
      contentHash: `hash:${consentText.length}`,
    });
    const mail = sendEmail.mock.calls[0]![0];
    for (const secret of ["0912", "Nguyễn Văn A", "Linh Kiện", "Ca ngày"])
      expect(`${mail.subject} ${mail.text} ${mail.html}`).not.toContain(secret);
  });

  it("từ chối khi dưới số người tối thiểu của nhóm", async () => {
    const r = await submitServiceOrderAction({ ...valid, headcount: "49" });
    expect(r.ok === false && r.fieldErrors?.headcount).toContain("50");
    expect((await submitServiceOrderAction({ ...valid, plan: "worker", headcount: "20" })).ok).toBe(true);
  });

  it("chưa đồng ý, câu đồng ý cũ, số CCCD, tỉnh lạ hay cổng đóng đều không lưu", async () => {
    for (const bad of [
      { consent: false },
      { consentText: "câu cũ" },
      { detail: "CCCD 012345678901" },
      { provinceSlug: "tu-xa" },
      { phone: "123" },
    ])
      expect((await submitServiceOrderAction({ ...valid, ...bad })).ok).toBe(false);
    orderEnabled = false;
    expect((await submitServiceOrderAction(valid)).ok).toBe(false);
    expect(createOrder).not.toHaveBeenCalled();
  });

  it("bot điền ô ẩn thì trả thành công nhưng không lưu", async () => {
    expect((await submitServiceOrderAction({ ...valid, website: "http://spam" })).ok).toBe(true);
    expect(createOrder).not.toHaveBeenCalled();
  });

  it("giới hạn số đơn theo IP trong ngày", async () => {
    for (let i = 0; i < ORDER_LIMITS.perIpPerDay; i++) expect((await submitServiceOrderAction(valid)).ok).toBe(true);
    expect((await submitServiceOrderAction(valid)).ok).toBe(false);
    ip = "203.0.113.8";
    expect((await submitServiceOrderAction(valid)).ok).toBe(true);
  });

  it("email lỗi không làm hỏng đơn đã lưu", async () => {
    sendEmail.mockRejectedValueOnce(new Error("smtp"));
    expect((await submitServiceOrderAction(valid)).ok).toBe(true);
    expect(createOrder).toHaveBeenCalledTimes(1);
  });
});

describe("purgeOldServiceOrders", () => {
  it("xoá đơn đã qua hạn ghi trên đơn", async () => {
    const now = new Date("2026-12-31T00:00:00Z");
    expect(await purgeOldServiceOrders(now)).toBe(2);
    expect(deleteMany).toHaveBeenCalledWith({ where: { expiresAt: { lt: now } } });
  });
});
