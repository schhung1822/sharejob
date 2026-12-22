import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

/*
 * - Lượt Claude bị cắt vì hết max_tokens vẫn bị tính tiền: phải vào nhật ký/ngân sách ngày.
 * - Đường gọi thật (callAi) không bao giờ ở chế độ diagnostic: lỗi không kèm thông điệp của nhà cung cấp.
 */

const logs: Array<Record<string, unknown>> = [];
const claude = {
  id: "c1",
  name: "Claude",
  type: "ANTHROPIC",
  baseUrl: "https://api.anthropic.com",
  apiKey: "sk-ant-test",
  model: "claude-opus-5-5",
  timeoutMs: 1000,
  temperature: 0.2,
  maxTokens: 4000,
  jsonMode: true,
  priority: 0,
  dailyBudget: 0,
  inputPricePer1M: 1000,
  outputPricePer1M: 5000,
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
  loadProviderChain: vi.fn(async () => [claude]),
  loadProviderById: vi.fn(async () => claude),
}));
vi.mock("@/server/settings", () => ({
  getSetting: vi.fn(async () => ({ circuitFailures: 99, circuitWindowMin: 2, circuitCooldownMin: 5 })),
}));

const { callAi, AllProvidersFailed, resetCircuit } = await import("@/server/ai/router");
const { buildAiSafeInput } = await import("@/server/ai/safe-input");

const schema = z.object({ ok: z.boolean() });
const input = buildAiSafeInput({ task: "jd_analysis", system: "s", user: "JD: tuyển dụng" });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  logs.length = 0;
  resetCircuit("c1");
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("callAi - chi phí của lượt lỗi", () => {
  it("bị cắt vì max_tokens: ghi token và chi phí, chuyển nhà cung cấp tiếp theo (không thử lại cùng giới hạn)", async () => {
    const fetchFn = vi.fn(async () =>
      json({
        content: [{ type: "thinking", thinking: "" }],
        stop_reason: "max_tokens",
        usage: { input_tokens: 2000, output_tokens: 16000 },
      }),
    );
    vi.stubGlobal("fetch", fetchFn);
    const err = await callAi(input, schema).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AllProvidersFailed);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      status: "failed",
      errorKind: "bad_request",
      tokensIn: 2000,
      tokensOut: 16000,
      // (2000 × 1000 + 16000 × 5000) / 1.000.000
      cost: 82,
    });
  });

  it("chỉ có khối suy luận (không hết hạn mức): lượt thử lại đầu tiên vẫn được ghi chi phí", async () => {
    const fetchFn = vi.fn(async () =>
      json({
        content: [{ type: "thinking", thinking: "" }],
        stop_reason: "end_turn",
        usage: { input_tokens: 100, output_tokens: 3000 },
      }),
    );
    vi.stubGlobal("fetch", fetchFn);
    await callAi(input, schema).catch(() => undefined);
    // maxRetries 1 → 2 lượt, mỗi lượt đều có dòng nhật ký kèm chi phí
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(logs).toHaveLength(2);
    for (const l of logs)
      expect(l).toMatchObject({ status: "failed", errorKind: "bad_output", tokensOut: 3000, cost: 15 });
  });

  it("lỗi 400 ở đường gọi thật không kèm thông điệp của nhà cung cấp (không diagnostic)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({ error: { type: "invalid_request_error", message: "Nội dung JD: Nguyễn Văn A 0912345678" } }, 400),
      ),
    );
    const err = (await callAi(input, schema).catch((e: unknown) => e)) as InstanceType<typeof AllProvidersFailed>;
    expect(err.attempts[0]?.message).toBe("Yêu cầu không hợp lệ (400 · invalid_request_error)");
    expect(String(logs[0]?.errorMessage)).not.toContain("Nguyễn");
  });
});
