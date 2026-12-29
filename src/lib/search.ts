import { foldVi } from "@/lib/utils";

/** Độ dài tối đa của từ khoá tìm kiếm ở trang quản trị. */
export const SEARCH_MAX = 100;

/** Từ khoá đã cắt gọn: giới hạn độ dài, gộp khoảng trắng. */
export function cleanQuery(raw: string | null | undefined): string {
  return (raw ?? "").slice(0, SEARCH_MAX).replace(/\s+/g, " ").trim();
}

/**
 * Mọi từ của từ khoá đều có trong một trong các trường, không phân biệt dấu và hoa thường ("cong ty" khớp "Công ty").
 * Từ khoá rỗng khớp mọi thứ.
 */
export function matchesSearch(query: string, ...fields: Array<string | null | undefined>): boolean {
  const words = foldVi(cleanQuery(query)).split(" ").filter(Boolean);
  const text = foldVi(fields.filter(Boolean).join(" "));
  return words.every((word) => text.includes(word));
}
