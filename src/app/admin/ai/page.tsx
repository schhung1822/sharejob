import { requireAdmin } from "@/server/auth/session";
import { db } from "@/lib/db";
import { circuitState } from "@/server/ai/router";
import { PROVIDER_PRESETS } from "@/server/ai/providers";
import { startOfVnDay } from "@/server/messaging/window";
import { KpiCard, KpiGrid } from "@/components/page";
import { formatCurrency, formatDuration, formatNumber, formatPercent } from "@/lib/format";
import { ProvidersClient, type ProviderRow } from "./providers-client";

export const metadata = { title: "Nhà cung cấp AI" };
export const dynamic = "force-dynamic";

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

export default async function AiProvidersPage() {
  await requireAdmin("ai.config");
  const since = new Date(Date.now() - 86_400_000);
  const real = { task: { not: "health_check" } };
  const [providers, logs24, costToday, failovers, prompts] = await Promise.all([
    db.aiProvider.findMany({ orderBy: [{ role: "asc" }, { priority: "asc" }, { createdAt: "asc" }] }),
    db.aiCallLog.findMany({
      where: { createdAt: { gte: since }, ...real },
      select: { providerId: true, status: true, latencyMs: true },
      take: 20_000,
    }),
    db.aiCallLog.aggregate({ where: { createdAt: { gte: startOfVnDay(new Date()) } }, _sum: { cost: true } }),
    db.aiCallLog.count({ where: { createdAt: { gte: since }, failoverFrom: { not: null }, status: "success" } }),
    db.prompt.findMany({ where: { isActive: true }, select: { key: true, version: true } }),
  ]);
  const ok = logs24.filter((l) => l.status === "success");
  const rows: ProviderRow[] = providers.map((p, i) => {
    const mine = logs24.filter((l) => l.providerId === p.id);
    const mineOk = mine.filter((l) => l.status === "success");
    const c = circuitState(p.id);
    return {
      id: p.id,
      name: p.name,
      type: p.type,
      baseUrl: p.baseUrl,
      model: p.model,
      apiKeyHint: p.apiKeyHint,
      position: i,
      enabled: p.enabled,
      disabledReason: p.disabledReason,
      timeoutMs: p.timeoutMs,
      maxRetries: p.maxRetries,
      temperature: p.temperature,
      maxTokens: p.maxTokens,
      jsonMode: p.jsonMode,
      inputPricePer1M: p.inputPricePer1M,
      outputPricePer1M: p.outputPricePer1M,
      dailyBudget: p.dailyBudget,
      calls24: mine.length,
      successRate24: mine.length ? mineOk.length / mine.length : null,
      medianLatency24: median(mineOk.map((l) => l.latencyMs)),
      circuitOpenUntil: c.until ? new Date(c.until).toISOString() : null,
    };
  });
  const total = logs24.length;
  return (
    <>
      <ProvidersClient
        providers={rows}
        presets={PROVIDER_PRESETS}
        activePrompts={prompts.map((p) => `${p.key} v${p.version}`)}
        kpis={
          <KpiGrid>
            <KpiCard
              label="Thành công · 24 giờ"
              value={total ? formatPercent(ok.length / total) : "-"}
              tone={total && ok.length / total < 0.9 ? "warning" : "default"}
              hint={`${formatNumber(total)} lượt gọi`}
            />
            <KpiCard
              label="Độ trễ trung vị"
              value={formatDuration(median(ok.map((l) => l.latencyMs)))}
              hint="Các lượt gọi thành công"
            />
            <KpiCard
              label="Chi phí hôm nay"
              value={formatCurrency(costToday._sum.cost ?? 0)}
              hint="Theo bảng giá bạn cấu hình"
            />
            <KpiCard
              label="Lượt chuyển backup · 24 giờ"
              value={formatNumber(failovers)}
              tone={failovers > 0 ? "warning" : "default"}
              hint={failovers > 0 ? "Xem Nhật ký AI để biết lý do" : "Chưa phải chuyển backup"}
            />
          </KpiGrid>
        }
      />
    </>
  );
}
