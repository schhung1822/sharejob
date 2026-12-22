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
  /**
   * Chỉ `testProvider` đặt (đầu vào cố định, không có dữ liệu người dùng): cho phép lời báo lỗi kèm thông điệp của
   * nhà cung cấp để Admin biết vì sao bị từ chối. Luồng thật không đặt, nên lỗi và nhật ký vẫn không giữ thân phản hồi.
   */
  diagnostic?: boolean;
};

export type AiRawResult = { text: string; tokensIn: number; tokensOut: number };

export type AiErrorKind =
  "timeout" | "rate_limit" | "server" | "auth" | "bad_request" | "bad_output" | "content_filter";

export class AiError extends Error {
  kind: AiErrorKind;
  status?: number;
  /** Token đã tiêu cho lượt lỗi (nhà cung cấp có tính tiền dù ta bỏ kết quả): để router ghi chi phí và ngân sách ngày. */
  tokensIn?: number;
  tokensOut?: number;
  constructor(kind: AiErrorKind, message: string, status?: number) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
  withUsage(tokensIn: number, tokensOut: number): this {
    this.tokensIn = tokensIn;
    this.tokensOut = tokensOut;
    return this;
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

/**
 * Thông điệp lỗi của nhà cung cấp, rút gọn và che khoá. CHỈ dùng cho "Kiểm tra kết nối" (`diagnostic`): ở luồng thật
 * thông điệp này có thể trích lại một đoạn input nên không giữ (xem `providerErrorCode`).
 */
export function providerErrorMessage(body: string, secret?: string): string | null {
  try {
    const j = JSON.parse(body) as { error?: { message?: unknown } | string; message?: unknown };
    const raw =
      typeof j.error === "object" && j.error ? j.error.message : typeof j.error === "string" ? j.error : j.message;
    if (typeof raw !== "string") return null;
    // Chắc nhất là thay đúng khoá đang cấu hình (kể cả dạng nhà cung cấp lạ); các mẫu dưới đây là lớp dự phòng
    const key = secret?.trim();
    const own = key && key.length >= 6 ? raw.split(key).join("[khoá]") : raw;
    const clean = own
      .replace(/[\u0000-\u001f\u007f]+/g, " ")
      .replace(/\bBearer\s+\S+/gi, "Bearer [khoá]")
      .replace(/\b(?:sk|pk|rk|key|gsk|xai|pplx|fw|hf|ghp)[-_][A-Za-z0-9_-]{6,}/gi, "[khoá]")
      // Token dài lẫn chữ và số (gsk_..., xai-..., AIza..., pplx-..., JWT, khoá hex): hiếm khi là chữ thường trong lời báo lỗi
      .replace(/\b(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{28,}\b/g, "[khoá]")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 300);
    return clean || null;
  } catch {
    return null;
  }
}

/** Gợi ý tiếng Việt cho lỗi hay gặp khi mới nối nhà cung cấp (chỉ hiện ở "Kiểm tra kết nối"). */
function connectionHint(status: number): string | null {
  if (status === 401 || status === 403)
    return "Kiểm tra lại API key (đúng nhà cung cấp, còn hiệu lực, có quyền dùng model).";
  if (status === 404) return "Không tìm thấy model hoặc đường dẫn: kiểm tra tên model và Base URL.";
  if (status === 413) return "Yêu cầu quá lớn.";
  if (status === 429) return "Bị giới hạn tốc độ hoặc hết hạn mức của tài khoản.";
  if (status === 529) return "Nhà cung cấp đang quá tải, thử lại sau.";
  return null;
}

export function errorFromStatus(
  status: number,
  body: string,
  opts: { detail?: boolean; secret?: string } = {},
): AiError {
  const code = providerErrorCode(body);
  const suffix = code ? ` · ${code}` : "";
  const extra = opts.detail
    ? [providerErrorMessage(body, opts.secret), connectionHint(status)].filter(Boolean).join(" - ")
    : "";
  const tail = extra ? `: ${extra}` : "";
  if (status === 401 || status === 403) return new AiError("auth", `Lỗi xác thực (${status}${suffix})${tail}`, status);
  if (status === 429) return new AiError("rate_limit", `Bị giới hạn (${status}${suffix})${tail}`, status);
  if (status >= 500) return new AiError("server", `Lỗi máy chủ (${status}${suffix})${tail}`, status);
  return new AiError("bad_request", `Yêu cầu không hợp lệ (${status}${suffix})${tail}`, status);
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
