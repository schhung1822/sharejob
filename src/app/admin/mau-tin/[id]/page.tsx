import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth/session";
import { db } from "@/lib/db";
import { TEMPLATE_VARIABLES } from "@/server/messaging/render";
import { TemplateEditor } from "./template-editor";
import { loadZnsOptions } from "../zns-options";

export const metadata = { title: "Sửa mẫu tin" };
export const dynamic = "force-dynamic";

export default async function EditTemplatePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("messaging.config");
  const { id } = await params;
  if (id === "moi") notFound();
  const [t, zns] = await Promise.all([db.messageTemplate.findUnique({ where: { id } }), loadZnsOptions()]);
  if (!t) notFound();
  return (
    <TemplateEditor
      initial={{
        id: t.id,
        key: t.key,
        isSystem: t.isSystem,
        name: t.name,
        channel: t.channel,
        purpose: t.purpose,
        subject: t.subject ?? "",
        bodyHtml: t.bodyHtml ?? "",
        znsTemplateRefId: t.znsTemplateRefId,
        paramMapping: (t.paramMapping ?? {}) as Record<string, string>,
        enabled: t.enabled,
      }}
      znsTemplates={zns}
      variables={TEMPLATE_VARIABLES.map(({ key, label }) => ({ key, label }))}
    />
  );
}
