import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * "Kiểm tra kết nối" trong Admin (testProvider). Trường hợp thật đã gặp: Claude Opus 5.5 luôn suy luận và phần suy luận
 * tính vào max_tokens, nên ép 100 token làm câu trả lời rỗng/cụt và Admin chỉ thấy lỗi mơ hồ.
 */

const logs: Array<Record<string, unknown>> = [];
const claude = {
  id: "c1",
  name: "Claude",
  type: "ANTHROPIC",
  baseUrl: "https://api.anthropic.com",
  apiKey: "sk-ant-test-key-123456",
  model: "claude-opus-5-5",
  timeoutMs: 1000,
  temperature: 0.2,
  maxTokens: 4000,
  jsonMode: true,
};

vi.mock("@/lib/db", () => ({
  db: { aiCallLog: { create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => logs.push(data)) } },
}));
vi.mock("@/server/ai-config/providers", () => ({
  loadProviderChain: vi.fn(async () => []),
  loadProviderById: vi.fn(async (id: string) => (id === "c1" ? claude : null)),
}));
vi.mock("@/server/settings", () => ({
  getSetting: vi.fn(async () => ({ circuitFailures: 2, circuitWindowMin: 2, circuitCooldownMin: 5 })),
}));

const { testProvider } = await import("@/server/ai/router");

const reply = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
const bodyOf = (fn: ReturnType<typeof reply>) =>
  JSON.parse(String((fn.mock.calls[0] as unknown as [string, RequestInit])[1].body)) as Record<string, unknown>;

beforeEach(() => {
  logs.length = 0;
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("testProvider", () => {
  it("Claude đời mới: không bị ép 100 token, không gửi temperature, đọc đúng khối text sau khối thinking", async () => {
    const fn = reply({
      content: [
        { type: "thinking", thinking: "" },
        { type: "text", text: '{"ok": true, "message": "xin chào"}' },
      ],
      stop_reason: "end_turn",
      usage: { input_tokens: 30, output_tokens: 180 },
    });
    vi.stubGlobal("fetch", fn);
    const r = await testProvider("c1");
    expect(r.ok).toBe(true);
    expect(r.sample).toContain("xin chào");
    expect(bodyOf(fn).max_tokens).toBe(16_000);
    expect(bodyOf(fn)).not.toHaveProperty("temperature");
    expect(logs[0]).toMatchObject({ task: "health_check", status: "success" });
  });

  it("bị cắt vì hết max_tokens: báo đúng nguyên nhân thay vì 'Phản hồi rỗng'", async () => {
    vi.stubGlobal(
      "fetch",
      reply({ content: [{ type: "thinking", thinking: "" }], stop_reason: "max_tokens", usage: {} }),
    );
    const r = await testProvider("c1");
    expect(r.ok).toBe(false);
    expect(r.error).toContain("max_tokens");
    expect(logs[0]).toMatchObject({ status: "failed", errorKind: "bad_request" });
  });

  it("400: kèm thông điệp của nhà cung cấp để biết vì sao bị từ chối, và ghi vào nhật ký", async () => {
    vi.stubGlobal(
      "fetch",
      reply(
        { type: "error", error: { type: "invalid_request_error", message: "model: claude-opus-9 not found" } },
        400,
      ),
    );
    const r = await testProvider("c1");
    expect(r.ok).toBe(false);
    expect(r.error).toContain("400 · invalid_request_error");
    expect(r.error).toContain("claude-opus-9 not found");
    expect(String(logs[0]?.errorMessage)).toContain("claude-opus-9 not found");
  });

  it("401: gợi ý kiểm tra API key và không để lộ khoá", async () => {
    vi.stubGlobal(
      "fetch",
      reply({ error: { type: "authentication_error", message: "invalid x-api-key sk-ant-test-key-123456" } }, 401),
    );
    const r = await testProvider("c1");
    expect(r.error).toContain("Kiểm tra lại API key");
    expect(r.error).not.toContain("sk-ant-test-key-123456");
  });

  it("kết nối được nhưng model trả chữ không phải JSON: ok=false kèm đoạn chữ nhận được", async () => {
    vi.stubGlobal("fetch", reply({ content: [{ type: "text", text: "Xin chào, tôi là Claude." }], usage: {} }));
    const r = await testProvider("c1");
    expect(r.ok).toBe(false);
    expect(r.error).toContain("Xin chào, tôi là Claude.");
    expect(logs[0]).toMatchObject({ status: "failed", errorKind: "bad_output" });
  });

  it("JSON hợp lệ nhưng khác câu lệnh thử vẫn tính là kết nối tốt", async () => {
    vi.stubGlobal("fetch", reply({ content: [{ type: "text", text: '```json\n{"ok": true}\n```' }], usage: {} }));
    expect((await testProvider("c1")).ok).toBe(true);
  });

  it("không tìm thấy nhà cung cấp", async () => {
    expect(await testProvider("khong-co")).toMatchObject({ ok: false, error: "Không tìm thấy nhà cung cấp" });
  });
});
