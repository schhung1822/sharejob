import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

/** A3: router ghi token của lượt trả về không phải JSON; timeout bao cả lúc đọc thân phản hồi. */

const logs: Array<Record<string, unknown>> = [];
const provider = {
  id: "p1",
  name: "Chính",
  type: "OPENAI_COMPATIBLE",
  baseUrl: "https://a.test/v1",
  apiKey: "k1",
  model: "m1",
  timeoutMs: 200,
  temperature: 0,
  maxTokens: 100,
  jsonMode: true,
  priority: 0,
  dailyBudget: 0,
  inputPricePer1M: 1_000_000,
  outputPricePer1M: 1_000_000,
  maxRetries: 1,
};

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
  loadProviderChain: vi.fn(async () => [provider]),
  loadProviderById: vi.fn(async () => provider),
}));
vi.mock("@/server/settings", () => ({
  getSetting: vi.fn(async () => ({ circuitFailures: 5, circuitWindowMin: 2, circuitCooldownMin: 5 })),
}));

const { callAi, AllProvidersFailed, resetCircuit } = await import("@/server/ai/router");
const { buildAiSafeInput } = await import("@/server/ai/safe-input");
const { fetchWithTimeout } = await import("@/server/ai/providers/types");

const schema = z.object({ ok: z.boolean() });
const input = buildAiSafeInput({ task: "jd_analysis", system: "s", user: "JD: tuyển dụng" });

function openai(content: string) {
  return new Response(
    JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }),
    { status: 200 },
  );
}

beforeEach(() => {
  logs.length = 0;
  resetCircuit("p1");
  vi.unstubAllGlobals();
});

describe("router - lượt trả về không phải JSON vẫn tính chi phí", () => {
  it("ghi AiCallLog kèm token cho cả lần trả văn bản không phải JSON, rồi thử lại", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(openai("xin lỗi, tôi không thể"))
      .mockResolvedValueOnce(openai('{"ok":true}'));
    vi.stubGlobal("fetch", f);
    const r = await callAi(input, schema);
    expect(r.data.ok).toBe(true);
    expect(f).toHaveBeenCalledTimes(2);
    expect(logs[0]).toMatchObject({ status: "failed", errorKind: "bad_output", tokensIn: 10, tokensOut: 5, cost: 15 });
    expect(logs[1]).toMatchObject({ status: "success" });
  });

  it("hết lượt thử → AllProvidersFailed, mỗi lượt đều có log", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => openai("không phải json")),
    );
    await expect(callAi(input, schema)).rejects.toBeInstanceOf(AllProvidersFailed);
    expect(logs.filter((l) => l.errorKind === "bad_output")).toHaveLength(2);
    expect(logs.every((l) => l.tokensIn === 10)).toBe(true);
  });
});

describe("fetchWithTimeout - timeout bao cả phần đọc thân", () => {
  it("thân phản hồi stream chậm bị cắt theo timeout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const body = new ReadableStream<Uint8Array>({
          start(ctrl) {
            ctrl.enqueue(new TextEncoder().encode("{"));
            init.signal?.addEventListener("abort", () =>
              ctrl.error(Object.assign(new Error("aborted"), { name: "AbortError" })),
            );
          },
        });
        return new Response(body, { status: 200 });
      }),
    );
    const started = Date.now();
    await expect(fetchWithTimeout("https://a.test", {}, 100)).rejects.toMatchObject({ kind: "timeout" });
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it("trả về status + text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("lỗi", { status: 503 })),
    );
    await expect(fetchWithTimeout("https://a.test", {}, 1000)).resolves.toEqual({
      ok: false,
      status: 503,
      text: "lỗi",
    });
  });
});
