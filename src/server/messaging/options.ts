import "server-only";
import { db } from "@/lib/db";

export type FilterOptions = {
  fields: Array<{ value: string; label: string }>;
  schools: Array<{ value: string; label: string; hint?: string }>;
  tags: Array<{ value: string; label: string }>;
};

/** Danh mục cho trình dựng điều kiện phân khúc. */
export async function getFilterOptions(): Promise<FilterOptions> {
  const [fields, schools, tags] = await Promise.all([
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
  ]);
  return {
    fields: fields.map((f) => ({ value: f.id, label: f.name })),
    schools: schools.map((s) => ({ value: s.id, label: s.name, hint: s.shortName ?? undefined })),
    tags: tags.map((t) => ({ value: t.id, label: t.name })),
  };
}

/** Mô tả điều kiện lọc bằng tiếng Việt (hiển thị trong danh sách/chi tiết). */
export function describeFilter(filter: Record<string, unknown>, opts: FilterOptions): string[] {
  const out: string[] = [];
  const names = (ids: unknown, list: Array<{ value: string; label: string }>) =>
    (Array.isArray(ids) ? ids : []).map((id) => list.find((x) => x.value === id)?.label ?? "(đã xoá)").join(", ");
  if (filter.q) out.push(`Từ khoá: ${String(filter.q)}`);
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
  return out.length ? out : ["Tất cả ứng viên đang hoạt động"];
}
