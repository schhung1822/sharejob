import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatRelative } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { criteriaFormFromData } from "../../_components/values";
import { loadKnowledgeOptions } from "../../_lib/queries";
import { CriteriaEditorPage } from "../../entity-editor-page";

export const metadata = { title: "Bộ tiêu chí tuyển dụng" };
export const dynamic = "force-dynamic";

export default async function CriteriaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const viewer = await requireAdmin("knowledge.manage");
  const canPublishCompany = can(viewer.admin.role, "knowledge.publishCompany");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const options = await loadKnowledgeOptions();

  if (id === "moi") {
    // Điền sẵn từ link gợi ý (Tổng quan theo ngành): ?scope=ROLE&roleId=...&seniority=...
    const role = sp.roleId ? options.roles.find((r) => r.id === sp.roleId) : undefined;
    const field = sp.fieldId ? options.fields.find((f) => f.id === sp.fieldId) : undefined;
    const initial = criteriaFormFromData({
      scope: sp.scope ?? (sp.fieldId && !sp.roleId ? "FIELD" : "ROLE"),
      roleId: role?.id ?? "",
      fieldId: field?.id ?? "",
      companyId: sp.companyId ?? "",
      seniority: sp.seniority ?? "",
      title: role ? `Tiêu chí tuyển ${role.name}` : field ? `Tiêu chí chung ngành ${field.name}` : "",
    });
    return (
      <CriteriaEditorPage
        meta={{ id: null, status: null, version: null, updatedLabel: null }}
        initial={initial}
        options={options}
        canPublishCompany={canPublishCompany}
      />
    );
  }

  const row = await db.hiringCriteria.findUnique({
    where: { id },
    include: {
      role: { select: { id: true, name: true, fieldId: true } },
      company: { select: { id: true, name: true } },
    },
  });
  if (!row) notFound();
  // Đối tượng đã lưu trữ vẫn hiện tên trong ô chọn.
  if (row.role && !options.roles.some((r) => r.id === row.role!.id)) options.roles.push(row.role);
  if (row.company && !options.companies.some((c) => c.id === row.company!.id)) options.companies.push(row.company);

  return (
    <CriteriaEditorPage
      key={row.id}
      meta={{ id: row.id, status: row.status, version: row.version, updatedLabel: formatRelative(row.updatedAt) }}
      initial={criteriaFormFromData(row)}
      options={options}
      canPublishCompany={canPublishCompany}
    />
  );
}
