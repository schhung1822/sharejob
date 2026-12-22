import type { AiProviderType } from "@prisma/client";
import { anthropicMessagesUrl, openaiChatUrl } from "@/lib/ai-endpoint";
import { anthropicAcceptsTemperature, anthropicMaxTokens } from "@/lib/ai-sampling";
import { AiError, errorFromStatus, fetchWithTimeout, type AiProviderAdapter } from "./types";

/** DeepSeek, OpenAI, 9router, OpenRouter, Groq... - API dạng /chat/completions */
const openaiCompatible: AiProviderAdapter = {
  async complete(input, cfg) {
    const url = openaiChatUrl(cfg.baseUrl);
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
    const raw = res.text;
    if (!res.ok) throw errorFromStatus(res.status, raw, { detail: cfg.diagnostic, secret: cfg.apiKey });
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
    const url = anthropicMessagesUrl(cfg.baseUrl);
    // Claude đời mới luôn suy luận và phần suy luận tính vào max_tokens: đặt thấp thì hết hạn mức trước khi có chữ trả lời
    const maxTokens = anthropicMaxTokens(cfg.model, cfg.maxTokens);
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
          max_tokens: maxTokens,
          // Claude đời mới (Opus 4.7 trở lên, Sonnet 5, Fable...) trả 400 nếu có `temperature`, kể cả giá trị mặc định
          ...(anthropicAcceptsTemperature(cfg.model) ? { temperature: cfg.temperature } : {}),
          system: `${input.system}\n\nChỉ trả về một đối tượng JSON hợp lệ, không kèm giải thích.`,
          messages: [{ role: "user", content: input.user }],
        }),
      },
      cfg.timeoutMs,
    );
    const raw = res.text;
    if (!res.ok) throw errorFromStatus(res.status, raw, { detail: cfg.diagnostic, secret: cfg.apiKey });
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
    // Hết hạn mức: văn bản (nếu có) cụt giữa chừng. Thử lại cùng giới hạn chỉ tốn thêm tiền nên không dùng "bad_output"
    // (router thử lại cùng nhà cung cấp), mà báo lỗi cấu hình để chuyển backup.
    const tokensIn = json.usage?.input_tokens ?? 0;
    const tokensOut = json.usage?.output_tokens ?? 0;
    // Lượt bị bỏ vẫn bị tính tiền (có thể tới cả max_tokens): gắn token vào lỗi để router ghi chi phí
    if (json.stop_reason === "max_tokens")
      throw new AiError(
        "bad_request",
        `Phản hồi bị cắt vì hết max_tokens (${maxTokens}). Claude đời mới tính cả phần suy luận vào max_tokens - hãy tăng Max tokens.`,
      ).withUsage(tokensIn, tokensOut);
    const text = (json.content ?? [])
      .filter((c) => c.type === "text")
      .map((c) => c.text ?? "")
      .join("");
    if (!text) throw new AiError("bad_output", "Phản hồi rỗng").withUsage(tokensIn, tokensOut);
    return { text, tokensIn, tokensOut };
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

export type ProviderPreset = {
  label: string;
  type: AiProviderType;
  baseUrl: string;
  model: string;
  /** Gợi ý riêng cho nhà cung cấp (bỏ trống thì giữ giá trị đang có trong form). */
  timeoutMs?: number;
  maxTokens?: number;
};

/** Claude đời mới suy luận trước khi trả lời: cần thời gian chờ dài và Max tokens rộng (xem anthropicMaxTokens). */
const CLAUDE_PRESET = {
  type: "ANTHROPIC" as const,
  baseUrl: "https://api.anthropic.com",
  timeoutMs: 120_000,
  maxTokens: 16_000,
};

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    label: "DeepSeek",
    type: "OPENAI_COMPATIBLE",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
  },
  { label: "OpenAI", type: "OPENAI_COMPATIBLE", baseUrl: "https://api.openai.com/v1", model: "" },
  { label: "Claude Opus 5.5", ...CLAUDE_PRESET, model: "claude-opus-5-5" },
  { label: "Claude Sonnet 5.5", ...CLAUDE_PRESET, model: "claude-sonnet-5-5" },
  { label: "Claude Haiku 5.5", ...CLAUDE_PRESET, model: "claude-haiku-5-5" },
  { label: "OpenRouter", type: "OPENAI_COMPATIBLE", baseUrl: "https://openrouter.ai/api/v1", model: "" },
  { label: "9router", type: "OPENAI_COMPATIBLE", baseUrl: "", model: "" },
];
