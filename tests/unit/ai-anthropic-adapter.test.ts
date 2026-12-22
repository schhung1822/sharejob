import { afterEach, describe, expect, it, vi } from "vitest";
import { ADAPTERS, PROVIDER_PRESETS } from "@/server/ai/providers";
import { AiError, type ProviderConfig } from "@/server/ai/providers/types";

/*
 * Adapter Anthropic:
 * - không gửi `temperature` cho model đã gỡ tham số này (nguyên nhân lỗi 400 invalid_request_error);
 * - model luôn suy luận: phần suy luận tính vào max_tokens nên nâng sàn, và báo rõ khi bị cắt;
 * - chịu được Base URL dán thừa/thiếu /v1.
 */

const cfg = (model: string): ProviderConfig => ({
  id: "p1",
  name: "Claude",
  type: "ANTHROPIC",
  baseUrl: "https://api.anthropic.com",
  apiKey: "sk-test",
  model,
  timeoutMs: 5000,
  temperature: 0.2,
  maxTokens: 4000,
  jsonMode: true,
});

function mockFetch(
  reply: unknown = { content: [{ type: "text", text: "{}" }], usage: { input_tokens: 3, output_tokens: 1 } },
  status = 200,
) {
  const fn = vi.fn(async (_url: string, init?: RequestInit) => {
    void init;
    return new Response(JSON.stringify(reply), { status, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}
const sentBody = (fn: ReturnType<typeof mockFetch>) =>
  JSON.parse(String(fn.mock.calls[0]![1]!.body)) as Record<string, unknown>;
const input = { system: "s", user: "u" } as never;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("adapter Anthropic", () => {
  it("claude-opus-5-5 không gửi temperature (gửi là bị 400)", async () => {
    const fetchFn = mockFetch();
    const r = await ADAPTERS.ANTHROPIC.complete(input, cfg("claude-opus-5-5"));
    expect(r.text).toBe("{}");
    const body = sentBody(fetchFn);
    expect(body).not.toHaveProperty("temperature");
    expect(body).toMatchObject({ model: "claude-opus-5-5" });
    expect(String(fetchFn.mock.calls[0]![0])).toBe("https://api.anthropic.com/v1/messages");
  });

  it("model đời cũ vẫn nhận temperature theo cấu hình Admin", async () => {
    const fetchFn = mockFetch();
    await ADAPTERS.ANTHROPIC.complete(input, cfg("claude-sonnet-4-6"));
    expect(sentBody(fetchFn)).toMatchObject({ temperature: 0.2 });
  });

  it("tên model lạ thì không gửi temperature", async () => {
    const fetchFn = mockFetch();
    await ADAPTERS.ANTHROPIC.complete(input, cfg("ten-rieng-qua-cong"));
    expect(sentBody(fetchFn)).not.toHaveProperty("temperature");
  });

  it("adapter tương thích OpenAI không bị ảnh hưởng", async () => {
    const fetchFn = vi.fn(
      async () => new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchFn);
    await ADAPTERS.OPENAI_COMPATIBLE.complete(input, {
      ...cfg("deepseek-chat"),
      type: "OPENAI_COMPATIBLE",
      baseUrl: "https://api.deepseek.com/v1",
    });
    const body = JSON.parse(String((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body)) as Record<
      string,
      unknown
    >;
    expect(body).toMatchObject({ temperature: 0.2 });
  });

  it("model luôn suy luận: nâng sàn max_tokens (kể cả mức 100 của Kiểm tra kết nối), không hạ mức cao hơn", async () => {
    let fetchFn = mockFetch();
    await ADAPTERS.ANTHROPIC.complete(input, { ...cfg("claude-opus-5-5"), maxTokens: 100 });
    expect(sentBody(fetchFn).max_tokens).toBe(16_000);
    fetchFn = mockFetch();
    await ADAPTERS.ANTHROPIC.complete(input, { ...cfg("claude-opus-5-5"), maxTokens: 40_000 });
    expect(sentBody(fetchFn).max_tokens).toBe(40_000);
  });

  it("model không suy luận mặc định giữ nguyên max_tokens của Admin", async () => {
    for (const model of ["claude-sonnet-4-6", "claude-opus-4-8", "ten-rieng-qua-cong"]) {
      const fetchFn = mockFetch();
      await ADAPTERS.ANTHROPIC.complete(input, cfg(model));
      expect(sentBody(fetchFn).max_tokens).toBe(4000);
    }
  });

  it("bỏ khối thinking, chỉ lấy khối text", async () => {
    mockFetch({
      content: [
        { type: "thinking", thinking: "" },
        { type: "text", text: '{"ok":' },
        { type: "text", text: "true}" },
      ],
      usage: { input_tokens: 5, output_tokens: 40 },
      stop_reason: "end_turn",
    });
    const r = await ADAPTERS.ANTHROPIC.complete(input, cfg("claude-opus-5-5"));
    expect(r).toEqual({ text: '{"ok":true}', tokensIn: 5, tokensOut: 40 });
  });

  it("hết max_tokens: báo lỗi cấu hình rõ ràng (không phải 'Phản hồi rỗng', không để router thử lại cùng giới hạn)", async () => {
    mockFetch({
      content: [{ type: "thinking", thinking: "" }],
      stop_reason: "max_tokens",
      usage: { output_tokens: 16000 },
    });
    const err = await ADAPTERS.ANTHROPIC.complete(input, cfg("claude-opus-5-5")).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AiError);
    expect((err as AiError).kind).toBe("bad_request");
    expect((err as AiError).message).toContain("max_tokens");
    expect((err as AiError).message).toContain("16000");
  });

  it("refusal vẫn là content_filter, chỉ khối thinking mà không hết hạn mức vẫn là phản hồi rỗng", async () => {
    mockFetch({ content: [], stop_reason: "refusal" });
    const refused = await ADAPTERS.ANTHROPIC.complete(input, cfg("claude-opus-5-5")).catch((e: unknown) => e);
    expect((refused as AiError).kind).toBe("content_filter");
    mockFetch({ content: [{ type: "thinking", thinking: "" }], stop_reason: "end_turn" });
    const empty = await ADAPTERS.ANTHROPIC.complete(input, cfg("claude-opus-5-5")).catch((e: unknown) => e);
    expect((empty as AiError).kind).toBe("bad_output");
  });

  it.each(["https://api.anthropic.com", "https://api.anthropic.com/v1", "https://api.anthropic.com/v1/messages"])(
    "Base URL %s gọi đúng /v1/messages",
    async (baseUrl) => {
      const fetchFn = mockFetch();
      await ADAPTERS.ANTHROPIC.complete(input, { ...cfg("claude-opus-5-5"), baseUrl });
      expect(String(fetchFn.mock.calls[0]![0])).toBe("https://api.anthropic.com/v1/messages");
    },
  );

  it("lỗi 400: luồng thật không giữ thông điệp, Kiểm tra kết nối (diagnostic) thì có", async () => {
    const reply = {
      type: "error",
      error: { type: "invalid_request_error", message: "model: claude-opus-9 not found" },
    };
    mockFetch(reply, 400);
    const prod = await ADAPTERS.ANTHROPIC.complete(input, cfg("claude-opus-5-5")).catch((e: unknown) => e);
    expect((prod as AiError).message).toBe("Yêu cầu không hợp lệ (400 · invalid_request_error)");
    mockFetch(reply, 400);
    const diag = await ADAPTERS.ANTHROPIC.complete(input, { ...cfg("claude-opus-5-5"), diagnostic: true }).catch(
      (e: unknown) => e,
    );
    expect((diag as AiError).message).toContain("claude-opus-9 not found");
  });

  it("mẫu có sẵn của Claude dùng model hợp lệ, thời gian chờ dài và Max tokens rộng", () => {
    const claude = PROVIDER_PRESETS.filter((p) => p.type === "ANTHROPIC");
    expect(claude.map((p) => p.model)).toEqual(["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]);
    for (const p of claude) {
      expect(p.baseUrl).toBe("https://api.anthropic.com");
      expect(p.timeoutMs).toBeGreaterThanOrEqual(90_000);
      expect(p.maxTokens).toBeGreaterThanOrEqual(16_000);
    }
  });

  it("adapter OpenAI-compatible: thông điệp nhà cung cấp chỉ xuất hiện ở chế độ diagnostic", async () => {
    const reply = { error: { code: "invalid_api_key", message: "Incorrect API key provided" } };
    const run = async (diagnostic?: boolean) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(JSON.stringify(reply), { status: 401 })),
      );
      return (await ADAPTERS.OPENAI_COMPATIBLE.complete(input, {
        ...cfg("gpt-x"),
        type: "OPENAI_COMPATIBLE",
        baseUrl: "https://api.openai.com/v1/chat/completions",
        diagnostic,
      }).catch((e: unknown) => e)) as AiError;
    };
    expect((await run()).message).toBe("Lỗi xác thực (401 · invalid_api_key)");
    expect((await run(true)).message).toContain("Incorrect API key provided");
  });

  it("lượt bị cắt mang theo số token đã tiêu", async () => {
    mockFetch({ content: [], stop_reason: "max_tokens", usage: { input_tokens: 120, output_tokens: 16000 } });
    const err = (await ADAPTERS.ANTHROPIC.complete(input, cfg("claude-opus-5-5")).catch((e: unknown) => e)) as AiError;
    expect([err.tokensIn, err.tokensOut]).toEqual([120, 16000]);
  });
});
