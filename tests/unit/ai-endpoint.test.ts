import { describe, expect, it } from "vitest";
import { anthropicMessagesUrl, openaiChatUrl } from "@/lib/ai-endpoint";

/* Người dùng hay dán nguyên đường dẫn đầy đủ hoặc thừa/thiếu /v1: không được nối thành …/v1/messages/v1/messages. */

describe("anthropicMessagesUrl", () => {
  it.each([
    "https://api.anthropic.com",
    "https://api.anthropic.com/",
    "https://api.anthropic.com/v1",
    "https://api.anthropic.com/v1/",
    "https://api.anthropic.com/v1/messages",
    "  https://api.anthropic.com/v1/messages/  ",
  ])("%s", (base) => {
    expect(anthropicMessagesUrl(base)).toBe("https://api.anthropic.com/v1/messages");
  });
  it("giữ tiền tố của cổng trung gian", () => {
    expect(anthropicMessagesUrl("https://gateway.example.com/anthropic")).toBe(
      "https://gateway.example.com/anthropic/v1/messages",
    );
    expect(anthropicMessagesUrl("https://gateway.example.com/anthropic/v1")).toBe(
      "https://gateway.example.com/anthropic/v1/messages",
    );
  });
});

describe("openaiChatUrl", () => {
  it.each([
    "https://api.deepseek.com/v1",
    "https://api.deepseek.com/v1/",
    "https://api.deepseek.com/v1/chat/completions",
  ])("%s", (base) => {
    expect(openaiChatUrl(base)).toBe("https://api.deepseek.com/v1/chat/completions");
  });
});
