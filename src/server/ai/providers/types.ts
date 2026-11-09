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

/**
 * Mã lỗi ngắn của nhà cung cấp (VD "invalid_request_error", "context_length_exceeded") lấy từ thân phản hồi JSON.
 * KHÔNG giữ thông điệp lỗi: nhà cung cấp có thể trích lại một đoạn input trong đó.
 */
export function providerErrorCode(body: string): string | null {
  try {
    const j = JSON.parse(body) as {
      error?: { code?: unknown; type?: unknown } | string;
      type?: unknown;
      code?: unknown;
    };
    const e = typeof j.error === "object" && j.error ? j.error : {};
    const candidates = [e.code, e.type, j.code, typeof j.error === "string" ? j.error : undefined];
    const code = candidates.find((c): c is string => typeof c === "string" && /^[A-Za-z0-9_.-]{1,60}$/.test(c));
    return code ?? null;
  } catch {
    return null;
  }
}

export function errorFromStatus(status: number, body: string): AiError {
  const code = providerErrorCode(body);
  const suffix = code ? ` · ${code}` : "";
  if (status === 401 || status === 403) return new AiError("auth", `Lỗi xác thực (${status}${suffix})`, status);
  if (status === 429) return new AiError("rate_limit", `Bị giới hạn (${status}${suffix})`, status);
  if (status >= 500) return new AiError("server", `Lỗi máy chủ (${status}${suffix})`, status);
  return new AiError("bad_request", `Yêu cầu không hợp lệ (${status}${suffix})`, status);
}

/**
 * fetch + đọc toàn bộ thân phản hồi trong CÙNG một hạn thời gian: nhà cung cấp trả header nhanh rồi
 * stream thân rất chậm cũng bị cắt đúng timeoutMs (trước đây chỉ phần chờ header có hạn).
 */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<{ ok: boolean; status: number; text: string }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch (e) {
    if (ctrl.signal.aborted || (e instanceof Error && e.name === "AbortError"))
      throw new AiError("timeout", `Quá ${timeoutMs} ms`);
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
