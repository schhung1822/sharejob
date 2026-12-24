import "server-only";
import { db } from "@/lib/db";
import { ROLE_INFO, isAccountRole } from "@/lib/account-role";
import { SENIORITY_LABELS } from "@/server/ai/schemas";
import type { ProvinceOpt } from "@/app/admin/tri-thuc/_components/values";

export type FilterOptions = {
  fields: Array<{ value: string; label: string }>;
  schools: Array<{ value: string; label: string; hint?: string }>;
  tags: Array<{ value: string; label: string }>;
  /** Nhu cầu tìm việc (Kết nối AI) - vị trí, công ty, tỉnh/thành trong danh mục */
  roles?: Array<{ value: string; label: string }>;
  companies?: Array<{ value: string; label: string }>;
  provinces?: Array<{ value: string; label: string }>;
  /** Tỉnh/thành đầy đủ (tên cũ, miền) cho ô chọn có tìm theo tên cũ/viết tắt. */
  provinceOpts?: ProvinceOpt[];
};

/** Danh mục cho trình dựng điều kiện phân khúc. */
export async function getFilterOptions(): Promise<FilterOptions> {
  const [fields, schools, tags, roles, companies, provinces] = await Promise.all([
    db.fieldCategory.findMany({
      where: { status: "ACTIVE" },
      orderBy: { order: "asc" },
      select: { id: true, name: true },
    }),
    db.school.findMany({
      where: { status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, shortName: true },
    }),
    db.tag.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.jobRole.findMany({ where: { status: "PUBLISHED" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.company.findMany({ where: { status: "PUBLISHED" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.province.findMany({
      where: { isActive: true },
      orderBy: { order: "asc" },
      select: { id: true, name: true, slug: true, region: true, aliases: true, isRemote: true, isActive: true },
    }),
  ]);
  return {
    fields: fields.map((f) => ({ value: f.id, label: f.name })),
    schools: schools.map((s) => ({ value: s.id, label: s.name, hint: s.shortName ?? undefined })),
    tags: tags.map((t) => ({ value: t.id, label: t.name })),
    roles: roles.map((r) => ({ value: r.id, label: r.name })),
    companies: companies.map((c) => ({ value: c.id, label: c.name })),
    provinces: provinces.map((p) => ({ value: p.id, label: p.name })),
    provinceOpts: provinces,
  };
}

/** Mô tả điều kiện lọc bằng tiếng Việt (hiển thị trong danh sách/chi tiết). */
export function describeFilter(filter: Record<string, unknown>, opts: FilterOptions): string[] {
  const out: string[] = [];
  const names = (ids: unknown, list: Array<{ value: string; label: string }>) =>
    (Array.isArray(ids) ? ids : []).map((id) => list.find((x) => x.value === id)?.label ?? "(đã xoá)").join(", ");
  if (filter.q) out.push(`Từ khoá: ${String(filter.q)}`);
  if (isAccountRole(filter.role)) out.push(`Vai trò: ${ROLE_INFO[filter.role].label}`);
  if (filter.noRole) out.push("Chưa chọn vai trò");
  if (filter.isAdmin !== undefined) out.push(filter.isAdmin ? "Quản trị viên" : "Không phải quản trị viên");
  if (Array.isArray(filter.fieldIds) && filter.fieldIds.length)
    out.push(`Lĩnh vực: ${names(filter.fieldIds, opts.fields)}`);
  if (Array.isArray(filter.schoolIds) && filter.schoolIds.length)
    out.push(`Trường: ${names(filter.schoolIds, opts.schools)}`);
  if (Array.isArray(filter.tagIds) && filter.tagIds.length) out.push(`Thẻ: ${names(filter.tagIds, opts.tags)}`);
  if (filter.marketingEmail !== undefined) out.push(filter.marketingEmail ? "Đồng ý nhận email" : "Không nhận email");
  if (filter.marketingZns !== undefined) out.push(filter.marketingZns ? "Đồng ý nhận ZNS" : "Không nhận ZNS");
  if (filter.hasProfile !== undefined) out.push(filter.hasProfile ? "Đã có hồ sơ" : "Chưa có hồ sơ");
  if (filter.city) out.push(`Tỉnh/thành: ${String(filter.city)}`);
  if (filter.createdFrom || filter.createdTo)
    out.push(
      `Đăng ký: ${filter.createdFrom ? `từ ${String(filter.createdFrom)}` : ""} ${filter.createdTo ? `đến ${String(filter.createdTo)}` : ""}`.trim(),
    );
  if (typeof filter.minCv === "number" && filter.minCv > 0) out.push(`Số CV ≥ ${filter.minCv}`);
  if (typeof filter.minYears === "number" && filter.minYears > 0) out.push(`Kinh nghiệm ≥ ${filter.minYears} năm`);
  // Nhu cầu tìm việc (ghi nhận từ Kết nối AI)
  if (filter.jobSeeking !== undefined) out.push(filter.jobSeeking ? "Đang tìm việc" : "Không tra cứu gần đây");
  if (Array.isArray(filter.interestFieldIds) && filter.interestFieldIds.length)
    out.push(`Quan tâm ngành: ${names(filter.interestFieldIds, opts.fields)}`);
  if (Array.isArray(filter.interestRoleIds) && filter.interestRoleIds.length)
    out.push(`Quan tâm vị trí: ${names(filter.interestRoleIds, opts.roles ?? [])}`);
  if (Array.isArray(filter.interestCompanyIds) && filter.interestCompanyIds.length)
    out.push(`Quan tâm công ty: ${names(filter.interestCompanyIds, opts.companies ?? [])}`);
  if (Array.isArray(filter.interestProvinceIds) && filter.interestProvinceIds.length)
    out.push(`Khu vực quan tâm: ${names(filter.interestProvinceIds, opts.provinces ?? [])}`);
  if (Array.isArray(filter.interestSeniorities) && filter.interestSeniorities.length)
    out.push(
      `Cấp bậc quan tâm: ${filter.interestSeniorities.map((s) => SENIORITY_LABELS[s as keyof typeof SENIORITY_LABELS] ?? String(s)).join(", ")}`,
    );
  return out.length ? out : ["Tất cả ứng viên đang hoạt động"];
}
