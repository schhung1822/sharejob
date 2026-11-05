import "server-only";
import { db } from "@/lib/db";
import type { ZnsOption } from "./[id]/template-editor";

export async function loadZnsOptions(): Promise<ZnsOption[]> {
  const rows = await db.znsTemplate.findMany({ include: { oa: { select: { name: true } } }, orderBy: { name: "asc" } });
  return rows.map((z) => ({
    id: z.id,
    name: z.name,
    templateId: z.templateId,
    status: z.status,
    tag: z.tag,
    oaName: z.oa.name,
    params: ((z.params ?? []) as Array<{ name: string; require?: boolean; maxLength?: number }>).map((p) => ({
      name: p.name,
      require: Boolean(p.require),
      maxLength: p.maxLength,
    })),
  }));
}
