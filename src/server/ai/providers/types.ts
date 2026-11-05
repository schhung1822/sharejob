import type { AiProviderType } from "@prisma/client";
import type { AiSafeInput } from "../safe-input";

export type ProviderConfig = {
  id: string;
  name: string;
  type: AiProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  temperature: number;
  maxTokens: number;
  jsonMode: boolean;
};

export type AiRawResult = { text: string; tokensIn: number; tokensOut: number };

export type AiErrorKind =
  "timeout" | "rate_limit" | "server" | "auth" | "bad_request" | "bad_output" | "content_filter";

export class AiError extends Error {
  kind: AiErrorKind;
  status?: number;
  constructor(kind: AiErrorKind, message: string, status?: number) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

export interface AiProviderAdapter {
  complete(input: AiSafeInput, cfg: ProviderConfig): Promise<AiRawResult>;
}

export function errorFromStatus(status: number, body: string): AiError {
  const msg = body.slice(0, 300);
  if (status === 401 || status === 403) return new AiError("auth", `Lỗi xác thực (${status}): ${msg}`, status);
  if (status === 429) return new AiError("rate_limit", `Bị giới hạn (${status})`, status);
  if (status >= 500) return new AiError("server", `Lỗi máy chủ (${status})`, status);
  return new AiError("bad_request", `Yêu cầu không hợp lệ (${status}): ${msg}`, status);
}

export async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") throw new AiError("timeout", `Quá ${timeoutMs} ms`);
    throw new AiError("server", `Không kết nối được: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    clearTimeout(t);
  }
}

/** Lấy khối JSON đầu tiên trong văn bản (bỏ ```json ... ```). */
export function extractJson(text: string): unknown {
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        /* fallthrough */
      }
    }
    throw new AiError("bad_output", "Kết quả không phải JSON hợp lệ");
  }
}
