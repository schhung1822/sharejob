/**
 * Thư viện mẫu CV của ứng viên (`/app/mau-cv`): phần thuần (lọc, tìm, dựng link) dùng ở cả máy chủ lẫn trình duyệt.
 * Mẫu do quản trị viên quản lý (Admin › Mẫu CV) - ở đây không có danh sách mẫu viết cứng.
 */
import { foldVi } from "@/lib/utils";
import {
  TEMPLATE_CATEGORIES,
  TEMPLATE_CATEGORY_LABELS,
  TEMPLATE_LEVELS,
  TEMPLATE_LEVEL_LABELS,
  type TemplateCategory,
  type TemplateLevel,
} from "@/server/cv/types";

/** Dữ liệu thuần của một mẫu trong thư viện (không có HTML - ảnh xem trước tải riêng qua `preview`). */
export type LibraryTemplate = {
  id: string;
  name: string;
  description: string | null;
  category: TemplateCategory;
  level: TemplateLevel | null;
  region: string;
  standardNote: string;
  atsFriendly: boolean;
  hasPhoto: boolean;
  /** Đường dẫn ảnh xem trước (dữ liệu mẫu, không có dữ liệu ứng viên) */
  preview: string;
};

export type LibraryFilter = {
  category: TemplateCategory | null;
  /** Chỉ có nghĩa khi `category === "level"` */
  level: TemplateLevel | null;
  query: string;
  photoOnly: boolean;
  atsOnly: boolean;
};

export const EMPTY_FILTER: LibraryFilter = { category: null, level: null, query: "", photoOnly: false, atsOnly: false };

/** Tham số `?nhom=` / `?cap=` của trang: giá trị lạ thì bỏ qua. */
export function parseCategoryParam(v: string | string[] | undefined): TemplateCategory | null {
  return typeof v === "string" && (TEMPLATE_CATEGORIES as readonly string[]).includes(v)
    ? (v as TemplateCategory)
    : null;
}
export function parseLevelParam(v: string | string[] | undefined): TemplateLevel | null {
  return typeof v === "string" && (TEMPLATE_LEVELS as readonly string[]).includes(v) ? (v as TemplateLevel) : null;
}

/** Mã mẫu hợp lệ về hình thức (cuid) - chưa có nghĩa là mẫu tồn tại hay đang bật. */
export function isTemplateIdShape(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{10,40}$/.test(v);
}

/** Ô tìm kiếm tối đa bấy nhiêu ký tự (đủ cho tên mẫu; chặn chuỗi dài vô ích). */
export const QUERY_MAX = 60;

function haystack(t: LibraryTemplate): string {
  return foldVi(
    [
      t.name,
      t.description ?? "",
      t.standardNote,
      t.region,
      TEMPLATE_CATEGORY_LABELS[t.category],
      t.level ? TEMPLATE_LEVEL_LABELS[t.level] : "",
    ].join(" "),
  );
}

/** Mỗi từ trong ô tìm phải có trong tên, mô tả, nhóm hoặc cấp bậc của mẫu (không phân biệt dấu, hoa thường). */
export function matchesQuery(t: LibraryTemplate, query: string): boolean {
  const words = foldVi(query.slice(0, QUERY_MAX)).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = haystack(t);
  return words.every((w) => hay.includes(w));
}

export function matchesFilter(t: LibraryTemplate, f: LibraryFilter): boolean {
  if (f.category && t.category !== f.category) return false;
  if (f.category === "level" && f.level && t.level !== f.level) return false;
  if (f.photoOnly && !t.hasPhoto) return false;
  if (f.atsOnly && !t.atsFriendly) return false;
  return matchesQuery(t, f.query);
}

export function filterTemplates(items: readonly LibraryTemplate[], f: LibraryFilter): LibraryTemplate[] {
  return items.filter((t) => matchesFilter(t, f));
}

/** Số mẫu của từng nhóm, đếm trên các bộ lọc còn lại (không tính chính bộ lọc nhóm). */
export function countByCategory(
  items: readonly LibraryTemplate[],
  f: LibraryFilter,
): Record<TemplateCategory | "all", number> {
  const base = items.filter((t) => matchesFilter(t, { ...f, category: null, level: null }));
  const out = { all: base.length } as Record<TemplateCategory | "all", number>;
  for (const c of TEMPLATE_CATEGORIES) out[c] = base.filter((t) => t.category === c).length;
  return out;
}

/** Số mẫu trên một trang của thư viện (chủ dịch vụ chốt 23/12/2026). */
export const PAGE_SIZE = 20;

/** Tham số `?trang=` của trang: số nguyên từ 1, giá trị lạ thì về trang 1. */
export function parsePageParam(v: string | string[] | undefined): number {
  if (typeof v !== "string" || !/^[1-9]\d{0,3}$/.test(v)) return 1;
  return Number(v);
}

export function pageCount(total: number, size = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / size));
}

/** Trang hợp lệ gần nhất: lọc xong còn ít mẫu hơn thì trang đang xem lùi về trang cuối. */
export function clampPage(page: number, total: number, size = PAGE_SIZE): number {
  if (!Number.isFinite(page)) return 1;
  return Math.min(Math.max(1, Math.trunc(page)), pageCount(total, size));
}

/** Các mẫu của một trang (trang đánh số từ 1; số trang ngoài khoảng được đưa về khoảng hợp lệ). */
export function pageSlice<T>(items: readonly T[], page: number, size = PAGE_SIZE): T[] {
  const p = clampPage(page, items.length, size);
  return items.slice((p - 1) * size, p * size);
}

/** Dãy nút số trang: trang đầu, trang cuối, trang đang xem và hai trang kề; chỗ nhảy cóc là "gap". */
export function pageList(page: number, pages: number): Array<number | "gap"> {
  const wanted = new Set([1, pages, page - 1, page, page + 1]);
  const list = [...wanted].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  list.forEach((p, i) => {
    if (i && p - list[i - 1]! > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

/** Tham số URL của trang thư viện theo bộ lọc nhóm, cấp bậc và trang đang xem (trang 1 không ghi). */
export function libraryQuery(category: TemplateCategory | null, level: TemplateLevel | null, page: number): string {
  const q = new URLSearchParams();
  if (category) q.set("nhom", category);
  if (category === "level" && level) q.set("cap", level);
  if (page > 1) q.set("trang", String(page));
  return q.toString();
}

/** CV tiếng Anh cho mẫu quốc tế, còn lại tiếng Việt - chỉ để chọn ngôn ngữ của dữ liệu mẫu trong ảnh xem trước. */
export function previewLang(category: TemplateCategory): "vi" | "en" {
  return category === "international" ? "en" : "vi";
}

/** Link ảnh xem trước một mẫu (đường dẫn này chỉ trả dữ liệu mẫu, xem `api/mau-cv/[id]/xem-truoc`). */
export function previewUrl(id: string, updatedAt: number, category: TemplateCategory): string {
  return `/api/mau-cv/${id}/xem-truoc?v=${updatedAt}&lang=${previewLang(category)}`;
}

/** Bấm "Dùng mẫu này": sang trang gửi JD với mẫu đã chọn sẵn. */
export function templateHref(id: string): string {
  return `/app/tao-cv?mau=${encodeURIComponent(id)}`;
}
