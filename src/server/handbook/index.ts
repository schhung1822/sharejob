import "server-only";
import {
  pickRelated,
  toHandbookSummary,
  type HandbookArticle,
  type HandbookCategory,
  type HandbookSummary,
} from "@/lib/handbook";
import { HANDBOOK_ARTICLES, HANDBOOK_CATEGORIES } from "./articles";

/**
 * Lớp đọc dữ liệu cẩm nang xin việc. Giao diện chỉ gọi các hàm ở đây (đều async để sau này thay bằng truy vấn DB
 * mà không phải sửa trang). HIỆN TẠI bài viết nằm trong ./articles.ts - chưa có màn hình Admin để soạn.
 */
export async function listHandbookArticles(): Promise<HandbookSummary[]> {
  return HANDBOOK_ARTICLES.map(toHandbookSummary);
}

/** Chỉ trả các chủ đề đang có bài. */
export async function listHandbookCategories(): Promise<HandbookCategory[]> {
  const used = new Set(HANDBOOK_ARTICLES.map((a) => a.category.slug));
  return Object.values(HANDBOOK_CATEGORIES).filter((c) => used.has(c.slug));
}

export async function getHandbookArticle(slug: string): Promise<HandbookArticle | null> {
  return HANDBOOK_ARTICLES.find((a) => a.slug === slug) ?? null;
}

/** Bài liền trước / liền sau theo thứ tự hiển thị và các bài liên quan cho trang chi tiết. */
export async function getHandbookNeighbours(
  slug: string,
  relatedLimit = 3,
): Promise<{ previous: HandbookSummary | null; next: HandbookSummary | null; related: HandbookSummary[] }> {
  const all = HANDBOOK_ARTICLES.map(toHandbookSummary);
  const index = all.findIndex((a) => a.slug === slug);
  if (index === -1) return { previous: null, next: null, related: [] };
  return {
    previous: all[index - 1] ?? null,
    next: all[index + 1] ?? null,
    related: pickRelated(all, all[index]!, relatedLimit),
  };
}
