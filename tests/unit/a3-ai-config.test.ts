import { beforeEach, describe, expect, it, vi } from "vitest";

/** A3: đổi baseUrl/type của nhà cung cấp AI phải nhập 2FA - nếu không, API key cũ bị gửi tới máy chủ lạ. */

const existing = { id: "prov_aaaaaaaa1", baseUrl: "https://api.deepseek.com/v1", type: "OPENAI_COMPATIBLE" };
const reauth = vi.fn(async (_userId: string, code: string | null | undefined) => {
  if (code !== "123456")
    throw new (await import("@/lib/action")).ActionError("Mã xác thực không đúng hoặc đã hết hạn.");
});
const updates: Array<Record<string, unknown>> = [];
const promptWrites: Array<Record<string, unknown>> = [];

vi.mock("@/lib/db", () => ({
  db: {
    aiProvider: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => (where.id === existing.id ? existing : null)),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => void updates.push(data)),
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 1),
      create: vi.fn(async () => ({ id: "new" })),
    },
    prompt: {
      findFirst: vi.fn(async () => ({ version: 3 })),
      findUnique: vi.fn(async () => ({ id: "prompt_aaaa1", key: "jd_analysis", version: 3 })),
      updateMany: vi.fn(async () => ({ count: 1 })),
      update: vi.fn(async () => ({})),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        promptWrites.push(data);
        return { id: "prompt_new", ...data };
      }),
    },
    $transaction: vi.fn(async (arg: unknown) => {
      if (typeof arg === "function") {
        const { db } = await import("@/lib/db");
        return (arg as (tx: unknown) => Promise<unknown>)(db);
      }
      promptWrites.push({ activated: true });
      return [];
    }),
  },
}));
vi.mock("@/server/auth/session", () => ({
  assertAdmin: vi.fn(async () => ({ id: "admin_1", admin: { role: "ADMIN" } })),
  assertReauth: reauth,
}));
vi.mock("@/server/audit", () => ({ audit: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/settings", () => ({ getSetting: vi.fn(async () => ({ maxJdChars: 15000 })) }));
vi.mock("@/server/cv/analysis", () => ({ buildJdAnalysisInput: vi.fn() }));
vi.mock("@/server/ai/router", () => ({
  AllProvidersFailed: class extends Error {},
  callAi: vi.fn(),
  resetCircuit: vi.fn(),
  testProvider: vi.fn(),
}));

const { saveAiProvider, moveAiProvider, createPromptVersion, activatePrompt, toggleAiProvider } =
  await import("@/server/ai-config/actions");

const base = {
  id: existing.id,
  name: "DeepSeek",
  type: "OPENAI_COMPATIBLE" as const,
  baseUrl: existing.baseUrl,
  model: "deepseek-chat",
  timeoutMs: 30000,
  maxRetries: 1,
  temperature: 0.2,
  maxTokens: 4000,
  jsonMode: true,
  inputPricePer1M: 0,
  outputPricePer1M: 0,
  dailyBudget: 0,
  enabled: true,
};

beforeEach(() => {
  updates.length = 0;
  promptWrites.length = 0;
  reauth.mockClear();
});

describe("saveAiProvider - xác thực lại", () => {
  it("sửa thông số thường (giữ baseUrl, không đổi key) không cần 2FA", async () => {
    const r = await saveAiProvider({ ...base, timeoutMs: 60000 });
    expect(r.ok).toBe(true);
    expect(reauth).not.toHaveBeenCalled();
  });
  it("đổi baseUrl mà không có mã 2FA → từ chối, không lưu", async () => {
    const r = await saveAiProvider({ ...base, baseUrl: "https://attacker.test/v1" });
    expect(r.ok).toBe(false);
    expect(updates).toHaveLength(0);
  });
  it("đổi type mà không có mã 2FA → từ chối", async () => {
    const r = await saveAiProvider({ ...base, type: "ANTHROPIC" });
    expect(r.ok).toBe(false);
  });
  it("đổi baseUrl kèm mã 2FA đúng → lưu", async () => {
    const r = await saveAiProvider({ ...base, baseUrl: "https://api.openai.com/v1/", code: "123456" });
    expect(r.ok).toBe(true);
    expect(updates[0]).toMatchObject({ baseUrl: "https://api.openai.com/v1" });
  });
  it("id không tồn tại → báo lỗi", async () => {
    expect((await saveAiProvider({ ...base, id: "khong_ton_tai" })).ok).toBe(false);
  });
  it("moveAiProvider validate hướng", async () => {
    const r = await moveAiProvider({ id: existing.id, direction: "sideways" as "up" });
    expect(r.ok).toBe(false);
  });
});

describe("prompt / bật nhà cung cấp - thay đổi hành vi AI đang chạy cần 2FA", () => {
  const prompt = {
    key: "jd_analysis" as const,
    system: "Bạn là chuyên gia tuyển dụng, chỉ trả JSON.",
    content: "Phân tích JD sau: {{jd}} và trả JSON theo schema.",
  };
  it("lưu bản nháp (không kích hoạt) không cần 2FA", async () => {
    expect((await createPromptVersion({ ...prompt, activate: false })).ok).toBe(true);
    expect(reauth).not.toHaveBeenCalled();
  });
  it("tạo + kích hoạt ngay mà thiếu mã → từ chối, không ghi", async () => {
    expect((await createPromptVersion({ ...prompt, activate: true })).ok).toBe(false);
    expect(promptWrites).toHaveLength(0);
  });
  it("tạo + kích hoạt ngay với mã đúng → lưu", async () => {
    expect((await createPromptVersion({ ...prompt, activate: true, code: "123456" })).ok).toBe(true);
    expect(promptWrites[0]).toMatchObject({ isActive: true, version: 4 });
  });
  it("activatePrompt cần mã", async () => {
    expect((await activatePrompt({ id: "prompt_aaaa1" })).ok).toBe(false);
    expect(promptWrites).toHaveLength(0);
    expect((await activatePrompt({ id: "prompt_aaaa1", code: "123456" })).ok).toBe(true);
  });
  it("bật nhà cung cấp cần mã, tắt thì không", async () => {
    expect((await toggleAiProvider({ id: existing.id, enabled: true })).ok).toBe(false);
    expect(updates).toHaveLength(0);
    expect((await toggleAiProvider({ id: existing.id, enabled: true, code: "123456" })).ok).toBe(true);
    reauth.mockClear();
    expect((await toggleAiProvider({ id: existing.id, enabled: false })).ok).toBe(true);
    expect(reauth).not.toHaveBeenCalled();
  });
});
