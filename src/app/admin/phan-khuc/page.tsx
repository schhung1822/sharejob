import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { db } from "@/lib/db";
import { countCandidates, candidateFilterSchema } from "@/server/candidates/filter";
import { describeFilter, getFilterOptions } from "@/server/messaging/options";
import { SegmentsClient } from "./segments-client";

export const metadata = { title: "Phân khúc" };
export const dynamic = "force-dynamic";

export default async function SegmentsPage() {
  const viewer = await requireAdmin("campaigns.send");
  const [segments, options] = await Promise.all([
    db.segment.findMany({ orderBy: { updatedAt: "desc" } }),
    getFilterOptions(),
  ]);
  const rows = await Promise.all(
    segments.map(async (s) => {
      const parsed = candidateFilterSchema.safeParse(s.filter ?? {});
      const filter = parsed.success ? parsed.data : {};
      return {
        id: s.id,
        name: s.name,
        filter,
        summary: describeFilter(filter as Record<string, unknown>, options),
        count: parsed.success ? await countCandidates(filter) : 0,
        updatedAt: s.updatedAt.toISOString(),
      };
    }),
  );
  return <SegmentsClient segments={rows} options={options} showInterest={can(viewer.admin.role, "mcp.view")} />;
}
