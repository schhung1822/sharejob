import "server-only";
import type { z } from "zod";
import { db } from "@/lib/db";
import { redactText } from "@/lib/redact";
import { getSetting } from "@/server/settings";
import { loadProviderById, loadProviderChain } from "@/server/ai-config/providers";
import { ADAPTERS } from "./providers";
import { AiError, extractJson, type ProviderConfig } from "./providers/types";
import { buildAiSafeInput, type AiSafeInput } from "./safe-input";
import type { AiTask } from "./schemas";

/**
 * Chạy tác vụ AI theo chuỗi: chính → backup (theo priority).
 * Chuyển backup khi: timeout, 5xx, 429, lỗi xác thực (tắt provider), JSON/schema sai 2 lần.
 * Ngắt tạm (circuit breaker) provider lỗi liên tiếp. Mọi lần gọi ghi AiCallLog (không PII).
 */

export class AllProvidersFailed extends Error {
  attempts: Array<{ provider: string; kind: string; message: string }>;
  constructor(attempts: Array<{ provider: string; kind: string; message: string }>) {
    super(attempts.length ? "Tất cả nhà cung cấp AI đều lỗi" : "Chưa cấu hình nhà cung cấp AI nào");
    this.attempts = attempts;
  }
}

type Circuit = { failures: number[]; openUntil: number };
const g = globalThis as unknown as { __aiCircuits?: Map<string, Circuit> };
const circuits = (g.__aiCircuits ??= new Map<string, Circuit>());

export function circuitState(providerId: string): { open: boolean; until: number | null; recentFailures: number } {
  const c = circuits.get(providerId);
  const now = Date.now();
  return {
    open: Boolean(c && c.openUntil > now),
    until: c && c.openUntil > now ? c.openUntil : null,
    recentFailures: c?.failures.length ?? 0,
  };
}

export function resetCircuit(providerId: string) {
  circuits.delete(providerId);
}

async function recordFailure(providerId: string) {
  const cfg = await getSetting("ai");
  const now = Date.now();
  const c = circuits.get(providerId) ?? { failures: [], openUntil: 0 };
  c.failures = c.failures.filter((t) => now - t < cfg.circuitWindowMin * 60_000);
  c.failures.push(now);
  if (c.failures.length >= cfg.circuitFailures) {
    c.openUntil = now + cfg.circuitCooldownMin * 60_000;
    c.failures = [];
  }
  circuits.set(providerId, c);
}

function recordSuccess(providerId: string) {
  circuits.delete(providerId);
}

function costOf(p: { inputPricePer1M: number; outputPricePer1M: number }, tokensIn: number, tokensOut: number) {
  return Math.round((tokensIn * p.inputPricePer1M + tokensOut * p.outputPricePer1M) / 1_000_000);
}

async function spentToday(providerId: string): Promise<number> {
  const start = new Date();
  start.setUTCHours(start.getUTCHours() + 7);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCHours(start.getUTCHours() - 7);
  const agg = await db.aiCallLog.aggregate({
    where: { providerId, createdAt: { gte: start } },
    _sum: { cost: true },
  });
  return agg._sum.cost ?? 0;
}

async function logCall(data: {
  provider: ProviderConfig;
  task: AiTask;
  latencyMs: number;
  tokensIn?: number;
  tokensOut?: number;
  cost?: number;
  status: "success" | "failed";
  errorKind?: string;
  errorMessage?: string;
  failoverFrom?: string | null;
  cvDocumentId?: string;
}) {
  await db.aiCallLog.create({
    data: {
      providerId: data.provider.id,
      providerName: data.provider.name,
      model: data.provider.model,
      task: data.task,
      latencyMs: data.latencyMs,
      tokensIn: data.tokensIn ?? 0,
      tokensOut: data.tokensOut ?? 0,
      cost: data.cost ?? 0,
      status: data.status,
      errorKind: data.errorKind,
      errorMessage: data.errorMessage ? redactText(data.errorMessage).slice(0, 500) : null,
      failoverFrom: data.failoverFrom ?? null,
      cvDocumentId: data.cvDocumentId,
    },
  });
}

/** JSON + Zod; lỗi → mô tả ngắn (đường dẫn + thông điệp Zod, không chứa nội dung output). */
function parseOutput<T>(
  text: string,
  schema: z.ZodType<T>,
): { success: true; data: T } | { success: false; issue: string } {
  let json: unknown;
  try {
    json = extractJson(text);
  } catch {
    return { success: false, issue: "Kết quả không phải JSON hợp lệ" };
  }
  const parsed = schema.safeParse(json);
  if (parsed.success) return { success: true, data: parsed.data };
  return {
    success: false,
    issue: parsed.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; "),
  };
}

export async function callAi<T>(
  input: AiSafeInput,
  schema: z.ZodType<T>,
  opts: { cvDocumentId?: string } = {},
): Promise<{ data: T; provider: string }> {
  const chain = await loadProviderChain();
  const attempts: Array<{ provider: string; kind: string; message: string }> = [];
  let previous: string | null = null;

  for (const provider of chain) {
    if (circuitState(provider.id).open) {
      attempts.push({ provider: provider.name, kind: "circuit_open", message: "Đang tạm ngắt" });
      continue;
    }
    if (provider.dailyBudget > 0 && (await spentToday(provider.id)) >= provider.dailyBudget) {
      attempts.push({ provider: provider.name, kind: "budget", message: "Đã hết ngân sách ngày" });
      continue;
    }
    const adapter = ADAPTERS[provider.type];
    let current: AiSafeInput = input;
    const maxSchemaTries = Math.max(1, provider.maxRetries + 1);
    for (let attempt = 0; attempt < maxSchemaTries; attempt++) {
      const started = Date.now();
      try {
        const raw = await adapter.complete(current, provider);
        const latencyMs = Date.now() - started;
        const cost = costOf(provider, raw.tokensIn, raw.tokensOut);
        const parsed = parseOutput(raw.text, schema);
        if (!parsed.success) {
          // Ghi cả lượt trả về không phải JSON: đã tốn token, phải tính vào chi phí/ngân sách ngày
          await logCall({
            provider,
            task: input.task,
            latencyMs,
            tokensIn: raw.tokensIn,
            tokensOut: raw.tokensOut,
            cost,
            status: "failed",
            errorKind: "bad_output",
            errorMessage: parsed.issue,
            failoverFrom: previous,
            cvDocumentId: opts.cvDocumentId,
          });
          // thử lại cùng provider với thông điệp sửa lỗi
          current = buildAiSafeInput({
            task: input.task,
            system: input.system,
            user: `${input.user}\n\nLẦN TRƯỚC KẾT QUẢ SAI ĐỊNH DẠNG (${parsed.issue}). Hãy trả lại JSON đúng schema.`,
          });
          if (attempt === maxSchemaTries - 1) throw new AiError("bad_output", "Sai schema sau khi thử lại");
          continue;
        }
        await logCall({
          provider,
          task: input.task,
          latencyMs,
          tokensIn: raw.tokensIn,
          tokensOut: raw.tokensOut,
          cost,
          status: "success",
          failoverFrom: previous,
          cvDocumentId: opts.cvDocumentId,
        });
        recordSuccess(provider.id);
        return { data: parsed.data, provider: provider.name };
      } catch (e) {
        const err = e instanceof AiError ? e : new AiError("server", e instanceof Error ? e.message : String(e));
        // Lượt lỗi nhưng nhà cung cấp đã tính tiền (bị cắt vì max_tokens, chỉ có khối suy luận...): vẫn vào chi phí
        const spent =
          err.tokensIn || err.tokensOut
            ? {
                tokensIn: err.tokensIn ?? 0,
                tokensOut: err.tokensOut ?? 0,
                cost: costOf(provider, err.tokensIn ?? 0, err.tokensOut ?? 0),
              }
            : {};
        if (err.kind === "bad_output" && attempt < maxSchemaTries - 1 && "cost" in spent) {
          // Sẽ thử lại cùng nhà cung cấp: lượt này không đi qua nhánh ghi nhật ký bên dưới
          await logCall({
            provider,
            task: input.task,
            latencyMs: Date.now() - started,
            ...spent,
            status: "failed",
            errorKind: err.kind,
            errorMessage: err.message,
            failoverFrom: previous,
            cvDocumentId: opts.cvDocumentId,
          });
        }
        if (err.kind !== "bad_output" || attempt === maxSchemaTries - 1) {
          if (!(err.kind === "bad_output" && err.message.startsWith("Sai schema"))) {
            await logCall({
              provider,
              task: input.task,
              latencyMs: Date.now() - started,
              ...spent,
              status: "failed",
              errorKind: err.kind,
              errorMessage: err.message,
              failoverFrom: previous,
              cvDocumentId: opts.cvDocumentId,
            });
          }
          attempts.push({ provider: provider.name, kind: err.kind, message: err.message });
          if (err.kind === "auth") {
            await db.aiProvider.update({
              where: { id: provider.id },
              data: { enabled: false, disabledReason: `Tự tắt do lỗi xác thực lúc ${new Date().toISOString()}` },
            });
          } else {
            await recordFailure(provider.id);
          }
          break;
        }
      }
    }
    previous = provider.name;
  }
  throw new AllProvidersFailed(attempts);
}

/** "Kiểm tra kết nối" trong Admin. */
export async function testProvider(
  providerId: string,
): Promise<{ ok: boolean; latencyMs: number; error?: string; sample?: string }> {
  const cfg = await loadProviderById(providerId);
  if (!cfg) return { ok: false, latencyMs: 0, error: "Không tìm thấy nhà cung cấp" };
  const input = buildAiSafeInput({
    task: "health_check",
    system: "Bạn là dịch vụ kiểm tra kết nối. Chỉ trả về JSON.",
    user: 'Trả về đúng JSON: {"ok": true, "message": "xin chào"}',
  });
  const started = Date.now();
  try {
    // diagnostic: đầu vào cố định, không có dữ liệu người dùng nên được kèm thông điệp lỗi của nhà cung cấp.
    // maxTokens 100 đủ cho model thường; adapter Claude đời mới tự nâng sàn vì phần suy luận tính vào max_tokens.
    const raw = await ADAPTERS[cfg.type].complete(input, {
      ...cfg,
      maxTokens: Math.min(cfg.maxTokens, 100),
      diagnostic: true,
    });
    const latencyMs = Date.now() - started;
    const sample = raw.text.slice(0, 200);
    // Kết nối, xác thực và đọc được JSON là đủ: không đòi model chép đúng từng chữ của câu lệnh thử
    let json: unknown = null;
    try {
      json = extractJson(raw.text);
    } catch {
      /* xử lý bên dưới */
    }
    const ok = typeof json === "object" && json !== null && !Array.isArray(json);
    if (!ok) {
      const error = `Kết nối được nhưng phản hồi không phải JSON hợp lệ: ${sample || "(rỗng)"}`;
      await logCall({
        provider: cfg,
        task: "health_check",
        latencyMs,
        tokensIn: raw.tokensIn,
        tokensOut: raw.tokensOut,
        status: "failed",
        errorKind: "bad_output",
        errorMessage: error,
      });
      return { ok: false, latencyMs, error, sample };
    }
    await logCall({
      provider: cfg,
      task: "health_check",
      latencyMs,
      tokensIn: raw.tokensIn,
      tokensOut: raw.tokensOut,
      status: "success",
    });
    return { ok: true, latencyMs, sample };
  } catch (e) {
    const latencyMs = Date.now() - started;
    const err = e instanceof AiError ? e : new AiError("server", String(e));
    await logCall({
      provider: cfg,
      task: "health_check",
      latencyMs,
      status: "failed",
      errorKind: err.kind,
      errorMessage: err.message,
    });
    return { ok: false, latencyMs, error: err.message };
  }
}
