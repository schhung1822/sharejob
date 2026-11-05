import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const logs: Array<Record<string, unknown>> = [];
const providers = [
  {
    id: "p1",
    name: "Chính",
    type: "OPENAI_COMPATIBLE",
    baseUrl: "https://a.test/v1",
    apiKey: "k1",
    model: "m1",
    timeoutMs: 1000,
    temperature: 0,
    maxTokens: 100,
    jsonMode: true,
    priority: 0,
    dailyBudget: 0,
    inputPricePer1M: 0,
    outputPricePer1M: 0,
    maxRetries: 1,
  },
  {
    id: "p2",
    name: "Backup",
    type: "ANTHROPIC",
    baseUrl: "https://b.test",
    apiKey: "k2",
    model: "m2",
    timeoutMs: 1000,
    temperature: 0,
    maxTokens: 100,
    jsonMode: true,
    priority: 1,
    dailyBudget: 0,
    inputPricePer1M: 0,
    outputPricePer1M: 0,
    maxRetries: 1,
  },
];

vi.mock("@/lib/db", () => ({
  db: {
    aiCallLog: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => logs.push(data)),
      aggregate: vi.fn(async () => ({ _sum: { cost: 0 } })),
    },
    aiProvider: { update: vi.fn(async () => ({})) },
  },
}));
vi.mock("@/server/ai-config/providers", () => ({
  loadProviderChain: vi.fn(async () => providers),
  loadProviderById: vi.fn(async (id: string) => providers.find((p) => p.id === id) ?? null),
}));
vi.mock("@/server/settings", () => ({
  getSetting: vi.fn(async () => ({ circuitFailures: 2, circuitWindowMin: 2, circuitCooldownMin: 5 })),
}));

const { callAi, AllProvidersFailed, resetCircuit } = await import("@/server/ai/router");
const { buildAiSafeInput } = await import("@/server/ai/safe-input");

const schema = z.object({ ok: z.boolean() });
const input = buildAiSafeInput({ task: "jd_analysis", system: "s", user: "JD: tuyển dụng" });

function openaiOk(content: string) {
  return new Response(
    JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }),
    { status: 200 },
  );
}
function anthropicOk(text: string) {
  return new Response(
    JSON.stringify({ content: [{ type: "text", text }], usage: { input_tokens: 10, output_tokens: 5 } }),
    { status: 200 },
  );
}

beforeEach(() => {
  logs.length = 0;
  resetCircuit("p1");
  resetCircuit("p2");
  vi.unstubAllGlobals();
});

describe("router failover", () => {
  it("dùng nhà cung cấp chính khi thành công", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => openaiOk('{"ok":true}')),
    );
    const r = await callAi(input, schema);
    expect(r.provider).toBe("Chính");
    expect(logs).toHaveLength(1);
  });

  it("chuyển sang backup khi chính lỗi 500", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.startsWith("https://a.test") ? new Response("err", { status: 500 }) : anthropicOk('{"ok":true}'),
      ),
    );
    const r = await callAi(input, schema);
    expect(r.provider).toBe("Backup");
    expect(logs.at(-1)).toMatchObject({ status: "success", failoverFrom: "Chính" });
  });

  it("thử lại khi sai schema rồi chuyển backup", async () => {
    const f = vi.fn(async (url: string) =>
      url.startsWith("https://a.test") ? openaiOk('{"wrong":1}') : anthropicOk('```json\n{"ok":true}\n```'),
    );
    vi.stubGlobal("fetch", f);
    const r = await callAi(input, schema);
    expect(r.provider).toBe("Backup");
    expect(f.mock.calls.filter(([u]) => String(u).startsWith("https://a.test"))).toHaveLength(2);
  });

  it("ném AllProvidersFailed khi tất cả lỗi, và ngắt tạm provider lỗi liên tiếp", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("x", { status: 429 })),
    );
    await expect(callAi(input, schema)).rejects.toBeInstanceOf(AllProvidersFailed);
    await expect(callAi(input, schema)).rejects.toBeInstanceOf(AllProvidersFailed);
    const f = vi.fn(async () => openaiOk('{"ok":true}'));
    vi.stubGlobal("fetch", f);
    await expect(callAi(input, schema)).rejects.toBeInstanceOf(AllProvidersFailed);
    expect(f).not.toHaveBeenCalled();
  });

  it("đầu vào AI không thể chứa email/SĐT", () => {
    const s = buildAiSafeInput({ task: "jd_analysis", system: "x", user: "Gửi CV tới a@b.vn hoặc 0912345678" });
    expect(s.user).not.toContain("a@b.vn");
    expect(s.user).not.toContain("0912345678");
  });
});
