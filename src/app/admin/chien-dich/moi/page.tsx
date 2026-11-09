import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { db } from "@/lib/db";
import { candidateFilterSchema } from "@/server/candidates/filter";
import { getFilterOptions } from "@/server/messaging/options";
import { getSetting } from "@/server/settings";
import { CampaignForm } from "./campaign-form";

export const metadata = { title: "Tạo chiến dịch" };
export const dynamic = "force-dynamic";

export default async function NewCampaignPage({ searchParams }: { searchParams: Promise<{ segment?: string }> }) {
  const viewer = await requireAdmin("campaigns.send");
  const { segment } = await searchParams;
  const [options, segments, templates, messaging, emailChannels, zaloOas] = await Promise.all([
    getFilterOptions(),
    db.segment.findMany({ orderBy: { updatedAt: "desc" } }),
    db.messageTemplate.findMany({
      where: { enabled: true },
      orderBy: [{ isSystem: "asc" }, { name: "asc" }],
      include: { znsTemplate: { select: { name: true, status: true } } },
    }),
    getSetting("messaging"),
    db.emailChannel.findMany({
      where: { enabled: true },
      orderBy: [{ isDefault: "desc" }, { priority: "asc" }],
      select: { name: true, driver: true },
    }),
    db.zaloOa.findMany({ where: { enabled: true }, select: { name: true } }),
  ]);
  return (
    <CampaignForm
      options={options}
      showInterest={can(viewer.admin.role, "mcp.view")}
      segments={segments.map((s) => {
        const f = candidateFilterSchema.safeParse(s.filter ?? {});
        return { id: s.id, name: s.name, filter: f.success ? f.data : {} };
      })}
      templates={templates.map((t) => ({
        id: t.id,
        name: t.name,
        channel: t.channel,
        purpose: t.purpose,
        ready: t.channel === "EMAIL" ? Boolean(t.subject && t.bodyHtml) : Boolean(t.znsTemplate),
      }))}
      initialSegmentId={segments.some((s) => s.id === segment) ? segment : undefined}
      window={{
        start: messaging.windowStart,
        end: messaging.windowEnd,
        perDay: messaging.maxMarketingPerDay,
        perWeek: messaging.maxMarketingPerWeek,
      }}
      channelNotes={{
        EMAIL: emailChannels.length
          ? `Gửi qua ${emailChannels.map((c) => `${c.name} (${c.driver === "SMTP" ? "SMTP" : "Gmail OAuth"})`).join(" → ")}`
          : "Chưa có kênh email nào đang bật. Thêm ở Admin › Kênh gửi.",
        ZNS: zaloOas.length
          ? `Gửi qua Zalo OA: ${zaloOas.map((o) => o.name).join(", ")}`
          : "Chưa kết nối Zalo OA. Thêm ở Admin › Kênh gửi.",
      }}
    />
  );
}
