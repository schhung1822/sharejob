import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatRelative } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { guidelineFormFromData } from "../../_components/values";
import { loadKnowledgeOptions } from "../../_lib/queries";
import { GuidelineEditorPage } from "../../entity-editor-page";

export const metadata = { title: "Bố cục CV" };
export const dynamic = "force-dynamic";

export default async function GuidelinePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin("knowledge.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const options = await loadKnowledgeOptions();

  if (id === "moi") {
    // Điền sẵn từ link gợi ý: ?fieldId=...&roleId=...&seniority=...
    const role = sp.roleId ? options.roles.find((r) => r.id === sp.roleId) : undefined;
    const field = options.fields.find((f) => f.id === (role?.fieldId ?? sp.fieldId));
    const initial = guidelineFormFromData({
      fieldId: field?.id ?? "",
      roleId: role?.id ?? "",
      seniority: sp.seniority ?? "",
      title: role ? `Bố cục CV ${role.name}` : field ? `Bố cục CV ngành ${field.name}` : "",
    });
    return (
      <GuidelineEditorPage
        meta={{ id: null, status: null, version: null, updatedLabel: null }}
        initial={initial}
        options={options}
      />
    );
  }

  const row = await db.cvGuideline.findUnique({
    where: { id },
    include: { role: { select: { id: true, name: true, fieldId: true } } },
  });
  if (!row) notFound();
  if (row.role && !options.roles.some((r) => r.id === row.role!.id)) options.roles.push(row.role);

  return (
    <GuidelineEditorPage
      key={row.id}
      meta={{ id: row.id, status: row.status, version: row.version, updatedLabel: formatRelative(row.updatedAt) }}
      initial={guidelineFormFromData(row)}
      options={options}
    />
  );
}
