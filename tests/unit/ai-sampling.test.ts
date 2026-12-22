import { describe, expect, it } from "vitest";
import {
  ANTHROPIC_THINKING_MIN_TOKENS,
  anthropicAcceptsTemperature,
  anthropicMaxTokens,
  anthropicThinksByDefault,
  looksLikeClaudeModelId,
} from "@/lib/ai-sampling";

/* Claude đời mới trả 400 khi nhận `temperature`; tên lạ thì không gửi (an toàn hơn là gửi thừa). */

describe("anthropicAcceptsTemperature", () => {
  it.each([
    "claude-opus-5-5",
    "claude-opus-5",
    "claude-opus-4-8",
    "claude-opus-4-7",
    "claude-sonnet-5-5",
    "claude-sonnet-5",
    "claude-haiku-5-5",
    "claude-fable-5-2",
    "claude-fable-5",
    "claude-mythos-5-2",
    "  CLAUDE-OPUS-5-5  ",
  ])("không gửi: %s", (model) => {
    expect(anthropicAcceptsTemperature(model)).toBe(false);
  });

  it.each([
    "claude-opus-4-6",
    "claude-sonnet-4-6",
    "claude-haiku-4-5",
    "claude-haiku-4-5-20251001",
    "claude-sonnet-4-5-20250929",
    "claude-opus-4-5",
    "claude-opus-4-1-20250805",
    "claude-opus-4-20250514",
    "claude-sonnet-4-20250514",
    "claude-3-opus-20240229",
    "claude-3-5-sonnet-latest",
    "claude-3-7-sonnet-20250219",
    "claude-3-haiku-20240307",
  ])("còn nhận: %s", (model) => {
    expect(anthropicAcceptsTemperature(model)).toBe(true);
  });

  it.each([
    "",
    "gpt-4o",
    "deepseek-chat",
    "claude",
    "claude-opus",
    "anthropic.claude-opus-5-5",
    "my-claude-gateway",
    "claude-opus-4-9",
    "claude-opus-6",
  ])("tên lạ hoặc chưa rõ thì không gửi: %j", (model) => {
    expect(anthropicAcceptsTemperature(model)).toBe(false);
  });

  it("ngày phát hành 8 chữ số không bị đọc nhầm thành số phiên bản nhỏ", () => {
    // claude-opus-4-20250514 là Opus 4 (còn nhận), không phải Opus 4.20250514
    expect(anthropicAcceptsTemperature("claude-opus-4-20250514")).toBe(true);
  });
});

describe("anthropicThinksByDefault / anthropicMaxTokens", () => {
  it.each([
    "claude-opus-5-5",
    "claude-opus-5",
    "claude-sonnet-5-5",
    "claude-sonnet-5",
    "claude-haiku-5-5",
    "claude-fable-5-2",
    "claude-mythos-5-2",
  ])("suy luận mặc định: %s", (model) => {
    expect(anthropicThinksByDefault(model)).toBe(true);
  });

  it.each([
    "claude-opus-4-8",
    "claude-opus-4-7",
    "claude-opus-4-6",
    "claude-sonnet-4-6",
    "claude-haiku-4-5-20251001",
    "claude-3-5-sonnet-latest",
    "ten-rieng-qua-cong",
    "",
  ])("không suy luận mặc định (hoặc tên lạ): %s", (model) => {
    expect(anthropicThinksByDefault(model)).toBe(false);
  });

  it("nâng sàn max_tokens cho model luôn suy luận, giữ nguyên giá trị lớn hơn và model khác", () => {
    expect(anthropicMaxTokens("claude-opus-5-5", 100)).toBe(ANTHROPIC_THINKING_MIN_TOKENS);
    expect(anthropicMaxTokens("claude-opus-5-5", 4000)).toBe(ANTHROPIC_THINKING_MIN_TOKENS);
    expect(anthropicMaxTokens("claude-opus-5-5", 64_000)).toBe(64_000);
    expect(anthropicMaxTokens("claude-sonnet-4-6", 4000)).toBe(4000);
    expect(anthropicMaxTokens("claude-3-haiku-20240307", 4000)).toBe(4000);
    expect(anthropicMaxTokens("ten-rieng-qua-cong", 4000)).toBe(4000);
  });
});

describe("looksLikeClaudeModelId", () => {
  it.each([
    "claude-opus-5-5",
    "claude-sonnet-4-6",
    "claude-haiku-4-5-20251001",
    "claude-3-5-sonnet-latest",
    " Claude-Opus-5-5 ",
  ])("đúng dạng: %s", (model) => {
    expect(looksLikeClaudeModelId(model)).toBe(true);
  });
  it.each(["Claude Opus 5.5", "opus-5-5", "claude-opus-5-5-20260401x", "gpt-5", "claude", ""])(
    "sai dạng: %s",
    (model) => {
      expect(looksLikeClaudeModelId(model)).toBe(false);
    },
  );
});
