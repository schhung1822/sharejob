import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetMemoryRateLimits } from "@/server/rate-limit";

/* Action viết nháp: chỉ doanh nghiệp, có hạn mức, không gửi gì ngoài thông tin công việc tới AI. */

const callAi = vi.fn(async (_input: unknown, _schema: unknown) => ({
  data: { intro: "", duties: ["Làm sổ sách"], requirements: ["Cẩn thận"], benefits: [] },
}));
let roles = ["EMPLOYER"];
let enabled = true;
let privacyVersion = "2.1.0";

vi.mock("@/server/auth/session", () => ({
  assertUser: async () => ({ id: "u1", email: "nguoi-dang@congty.vn", admin: null, roles }),
}));
vi.mock("@/server/settings", () => ({
  getSetting: async () => ({ aiDraftEnabled: enabled, postingEnabled: true, aiDraftMaxPerDay: 2 }),
}));
vi.mock("@/lib/db", () => ({ db: { aiProvider: { count: async () => 1 } } }));
vi.mock("@/server/legal", () => ({ getPublishedDoc: async () => ({ version: privacyVersion }) }));
vi.mock("@/server/jobboard", () => ({
  getJobCatalog: async () => ({
    fields: [{ slug: "ke-toan", name: "Kế toán" }],
    provinces: [{ slug: "ha-noi", name: "Hà Nội", isRemote: false }],
  }),
}));
vi.mock("@/server/ai/prompts", () => ({
  getActivePrompt: async () => ({ system: "s", content: "{{job}}" }),
  fillPrompt: (c: string, v: Record<string, string>) => c.replace("{{job}}", v.job!),
}));
vi.mock("@/server/ai/safe-input", () => ({ buildAiSafeInput: (x: unknown) => x }));
vi.mock("@/server/ai/router", () => ({
  AllProvidersFailed: class extends Error {},
  callAi: (i: unknown, s: unknown) => callAi(i, s),
}));

import { draftJobContentAction } from "@/server/jobposting/draft";

const input = {
  title: "Kế toán tổng hợp",
  fieldSlug: "ke-toan",
  level: "junior",
  type: "full-time",
  provinceSlugs: ["ha-noi"],
  notes: "Làm sổ sách",
  companyName: "Công ty Bí Mật",
  taxCode: "0101234567",
};

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test");
  callAi.mockClear();
  resetMemoryRateLimits();
  roles = ["EMPLOYER"];
  enabled = true;
  privacyVersion = "2.1.0";
});

describe("draftJobContentAction", () => {
  it("chỉ gửi thông tin về công việc", async () => {
    const r = await draftJobContentAction(input);
    expect(r.ok && r.data.description).toBe("- Làm sổ sách");
    const sent = JSON.stringify(callAi.mock.calls[0]![0]);
    expect(sent).toContain("Kế toán tổng hợp");
    for (const secret of ["Bí Mật", "0101234567", "nguoi-dang@congty.vn"]) expect(sent).not.toContain(secret);
  });

  it("vai trò khác, công tắc tắt hay hết lượt thì không gọi AI", async () => {
    roles = ["CANDIDATE"];
    expect((await draftJobContentAction(input)).ok).toBe(false);
    roles = ["EMPLOYER"];
    enabled = false;
    expect((await draftJobContentAction(input)).ok).toBe(false);
    expect(callAi).not.toHaveBeenCalled();
    enabled = true;
    await draftJobContentAction(input);
    await draftJobContentAction(input);
    expect((await draftJobContentAction(input)).ok).toBe(false);
    expect(callAi).toHaveBeenCalledTimes(2);
  });

  it("Chính sách bảo mật chưa đủ mới thì chưa mở; đường dẫn gõ vào không tới AI", async () => {
    privacyVersion = "2.0.0";
    expect((await draftJobContentAction(input)).ok).toBe(false);
    expect(callAi).not.toHaveBeenCalled();
    privacyVersion = "2.1.0";
    await draftJobContentAction({ ...input, notes: "Xem https://congty.vn/tuyen-dung và www.abc.vn" });
    const sent = JSON.stringify(callAi.mock.calls[0]![0]);
    expect(sent).not.toContain("congty.vn");
    expect(sent).not.toContain("abc.vn");
  });

  it("AI lỗi thì không mất lượt", async () => {
    callAi.mockRejectedValueOnce(new Error("timeout"));
    expect((await draftJobContentAction(input)).ok).toBe(false);
    expect((await draftJobContentAction(input)).ok).toBe(true);
    expect((await draftJobContentAction(input)).ok).toBe(true);
  });
});
