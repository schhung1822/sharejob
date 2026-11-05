import type { AiProviderType } from "@prisma/client";
import { AiError, errorFromStatus, fetchWithTimeout, type AiProviderAdapter } from "./types";

/** DeepSeek, OpenAI, 9router, OpenRouter, Groq... - API dạng /chat/completions */
const openaiCompatible: AiProviderAdapter = {
  async complete(input, cfg) {
    const url = `${cfg.baseUrl.replace(/\/+$/, "")}/chat/completions`;
    const body: Record<string, unknown> = {
      model: cfg.model,
      messages: [
        { role: "system", content: input.system },
        { role: "user", content: input.user },
      ],
      temperature: cfg.temperature,
      max_tokens: cfg.maxTokens,
    };
    if (cfg.jsonMode) body.response_format = { type: "json_object" };
    const res = await fetchWithTimeout(
      url,
      {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify(body),
      },
      cfg.timeoutMs,
    );
    const raw = await res.text();
    if (!res.ok) throw errorFromStatus(res.status, raw);
    let json: {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    try {
      json = JSON.parse(raw);
    } catch {
      throw new AiError("bad_output", "Phản hồi không phải JSON");
    }
    const choice = json.choices?.[0];
    if (choice?.finish_reason === "content_filter") throw new AiError("content_filter", "Bị bộ lọc nội dung chặn");
    const text = choice?.message?.content ?? "";
    if (!text) throw new AiError("bad_output", "Phản hồi rỗng");
    return { text, tokensIn: json.usage?.prompt_tokens ?? 0, tokensOut: json.usage?.completion_tokens ?? 0 };
  },
};

/** Anthropic Messages API (Claude). */
const anthropic: AiProviderAdapter = {
  async complete(input, cfg) {
    const base = cfg.baseUrl.replace(/\/+$/, "");
    const url = base.endsWith("/v1") ? `${base}/messages` : `${base}/v1/messages`;
    const res = await fetchWithTimeout(
      url,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": cfg.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: cfg.model,
          max_tokens: cfg.maxTokens,
          temperature: cfg.temperature,
          system: `${input.system}\n\nChỉ trả về một đối tượng JSON hợp lệ, không kèm giải thích.`,
          messages: [{ role: "user", content: input.user }],
        }),
      },
      cfg.timeoutMs,
    );
    const raw = await res.text();
    if (!res.ok) throw errorFromStatus(res.status, raw);
    let json: {
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
      stop_reason?: string;
    };
    try {
      json = JSON.parse(raw);
    } catch {
      throw new AiError("bad_output", "Phản hồi không phải JSON");
    }
    if (json.stop_reason === "refusal") throw new AiError("content_filter", "Mô hình từ chối yêu cầu");
    const text = (json.content ?? [])
      .filter((c) => c.type === "text")
      .map((c) => c.text ?? "")
      .join("");
    if (!text) throw new AiError("bad_output", "Phản hồi rỗng");
    return { text, tokensIn: json.usage?.input_tokens ?? 0, tokensOut: json.usage?.output_tokens ?? 0 };
  },
};

export const ADAPTERS: Record<AiProviderType, AiProviderAdapter> = {
  OPENAI_COMPATIBLE: openaiCompatible,
  ANTHROPIC: anthropic,
};

export const PROVIDER_TYPE_LABELS: Record<AiProviderType, string> = {
  OPENAI_COMPATIBLE: "Tương thích OpenAI (DeepSeek, OpenAI, 9router, OpenRouter...)",
  ANTHROPIC: "Anthropic (Claude)",
};

export const PROVIDER_PRESETS = [
  {
    label: "DeepSeek",
    type: "OPENAI_COMPATIBLE" as const,
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
  },
  { label: "OpenAI", type: "OPENAI_COMPATIBLE" as const, baseUrl: "https://api.openai.com/v1", model: "" },
  { label: "Claude (Anthropic)", type: "ANTHROPIC" as const, baseUrl: "https://api.anthropic.com", model: "" },
  { label: "OpenRouter", type: "OPENAI_COMPATIBLE" as const, baseUrl: "https://openrouter.ai/api/v1", model: "" },
  { label: "9router", type: "OPENAI_COMPATIBLE" as const, baseUrl: "", model: "" },
];
