import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/server/auth/session";
import { parseTemplate } from "@/server/cv/templates-repo";
import { TemplateEditor } from "../template-editor";

export const metadata = { title: "Sửa mẫu CV" };
export const dynamic = "force-dynamic";

export default async function EditTemplatePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("templates.manage");
  const { id } = await params;
  const row = await db.cvTemplate.findUnique({ where: { id } });
  if (!row) notFound();
  const t = parseTemplate(row);
  return (
    <TemplateEditor
      id={t.id}
      initial={{
        name: t.name,
        slug: t.slug,
        description: t.description ?? "",
        order: row.order,
        isActive: t.isActive,
        previewAccent: t.previewAccent,
        manifest: JSON.stringify(t.manifest, null, 2),
        designTokens: JSON.stringify(t.tokens, null, 2),
        html: t.html,
        css: t.css,
      }}
    />
  );
}
