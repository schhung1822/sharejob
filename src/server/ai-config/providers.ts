import "server-only";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import type { ProviderConfig } from "@/server/ai/providers/types";

/**
 * Nạp cấu hình nhà cung cấp AI kèm API key đã giải mã.
 * Đặt ngoài src/server/ai để thư mục AI không bao giờ import module giải mã (xem guard hook).
 * API key là bí mật hệ thống, không phải dữ liệu ứng viên.
 */
export type ChainProvider = ProviderConfig & {
  priority: number;
  dailyBudget: number;
  inputPricePer1M: number;
  outputPricePer1M: number;
  maxRetries: number;
};

export async function loadProviderChain(): Promise<ChainProvider[]> {
  const rows = await db.aiProvider.findMany({
    where: { enabled: true },
    orderBy: [{ role: "asc" }, { priority: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    type: r.type,
    baseUrl: r.baseUrl,
    apiKey: decrypt(r.apiKeyEnc),
    model: r.model,
    timeoutMs: r.timeoutMs,
    temperature: r.temperature,
    maxTokens: r.maxTokens,
    jsonMode: r.jsonMode,
    priority: r.priority,
    dailyBudget: r.dailyBudget,
    inputPricePer1M: r.inputPricePer1M,
    outputPricePer1M: r.outputPricePer1M,
    maxRetries: r.maxRetries,
  }));
}

export async function loadProviderById(id: string): Promise<ProviderConfig | null> {
  const r = await db.aiProvider.findUnique({ where: { id } });
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    type: r.type,
    baseUrl: r.baseUrl,
    apiKey: decrypt(r.apiKeyEnc),
    model: r.model,
    timeoutMs: r.timeoutMs,
    temperature: r.temperature,
    maxTokens: r.maxTokens,
    jsonMode: r.jsonMode,
  };
}
