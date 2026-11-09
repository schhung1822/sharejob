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
    // Điền sẵn từ link gợi ý (Tổng quan): ?fieldId=...&roleId=...&companyId=...&provinceId=...&seniority=...
    const role = sp.roleId ? options.roles.find((r) => r.id === sp.roleId) : undefined;
    const company = sp.companyId ? options.companies.find((c) => c.id === sp.companyId) : undefined;
    const field = options.fields.find((f) => f.id === (role?.fieldId ?? sp.fieldId ?? company?.fieldId));
    const province = sp.provinceId ? options.provinces.find((p) => p.id === sp.provinceId && p.isActive) : undefined;
    const target = role?.name ?? (field ? `ngành ${field.name}` : "");
    const initial = criteriaFormFromData({
      roleId: role?.id ?? "",
      fieldId: field?.id ?? "",
      companyId: company?.id ?? "",
      provinceId: province?.id ?? "",
      seniority: sp.seniority ?? "",
      title: target
        ? `Tiêu chí tuyển ${target}${company ? ` - ${company.name}` : ""}${province ? ` - ${province.name}` : ""}`
        : "",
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
      company: { select: { id: true, name: true, fieldId: true, provinces: { select: { id: true } } } },
    },
  });
  if (!row) notFound();
  // Đối tượng đã lưu trữ vẫn hiện tên trong ô chọn.
  if (row.role && !options.roles.some((r) => r.id === row.role!.id)) options.roles.push(row.role);
  if (row.company && !options.companies.some((c) => c.id === row.company!.id)) {
    const { provinces, ...c } = row.company;
    options.companies.push({ ...c, provinceIds: provinces.map((p) => p.id) });
  }

  return (
    <CriteriaEditorPage
      key={row.id}
      meta={{ id: row.id, status: row.status, version: row.version, updatedLabel: formatRelative(row.updatedAt) }}
      // Bộ tiêu chí cũ có thể thiếu ngành: điền theo vị trí / công ty.
      initial={criteriaFormFromData({ ...row, fieldId: row.fieldId ?? row.role?.fieldId ?? row.company?.fieldId })}
      options={options}
      canPublishCompany={canPublishCompany}
    />
  );
}
