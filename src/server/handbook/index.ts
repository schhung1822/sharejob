import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";
import {
  pickRelated,
  toHandbookSummary,
  type HandbookArticle,
  type HandbookCategory,
  type HandbookSummary,
} from "@/lib/handbook";
import { HANDBOOK_ARTICLES, HANDBOOK_CATEGORIES } from "./articles";
import { toHandbookArticle } from "./map";
import { handbookOrder } from "./order";

/**
 * Lớp đọc dữ liệu cẩm nang xin việc. Giao diện chỉ gọi các hàm ở đây.
 * Nguồn: bảng HandbookArticle (chỉ bài "Đã đăng"), Admin soạn ở Admin › Cẩm nang. Khi chưa cấu hình cơ sở dữ liệu
 * (chế độ xem giao diện) thì dùng bộ bài khởi đầu trong ./articles.ts. Đã có cơ sở dữ liệu mà không bài nào được
 * đăng thì trả danh sách rỗng - quản trị viên có quyền gỡ hết bài; bộ khởi đầu chỉ được nạp vào DB bằng seed.
 *
 * Mọi hàm dùng chung một lần đọc theo mỗi request (`cache`), nên trang chi tiết (bài + bài liền kề + bài liên quan)
 * chỉ truy vấn một lần.
 */

/** Toàn bộ bài đã đăng, đúng thứ tự hiển thị (bài đầu tiên là bài nổi bật). */
const loadPublished = cache(async (): Promise<HandbookArticle[]> => {
  if (!hasDatabase()) return HANDBOOK_ARTICLES;
  const rows = await db.handbookArticle.findMany({
    where: { status: "PUBLISHED" },
    orderBy: handbookOrder(),
    include: { category: { select: { slug: true, name: true } } },
  });
  return rows.map(toHandbookArticle);
});

export async function listHandbookArticles(): Promise<HandbookSummary[]> {
  return (await loadPublished()).map(toHandbookSummary);
}

/** Chỉ trả các chủ đề đang có bài đã đăng, theo thứ tự Admin sắp xếp. */
export const listHandbookCategories = cache(async (): Promise<HandbookCategory[]> => {
  if (!hasDatabase()) {
    const used = new Set(HANDBOOK_ARTICLES.map((a) => a.category.slug));
    return Object.values(HANDBOOK_CATEGORIES).filter((c) => used.has(c.slug));
  }
  return db.handbookCategory.findMany({
    where: { articles: { some: { status: "PUBLISHED" } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { slug: true, name: true },
  });
});

export async function getHandbookArticle(slug: string): Promise<HandbookArticle | null> {
  return (await loadPublished()).find((a) => a.slug === slug) ?? null;
}

/** Bài liền trước / liền sau theo thứ tự hiển thị và các bài liên quan cho trang chi tiết. */
export async function getHandbookNeighbours(
  slug: string,
  relatedLimit = 3,
): Promise<{ previous: HandbookSummary | null; next: HandbookSummary | null; related: HandbookSummary[] }> {
  const all = (await loadPublished()).map(toHandbookSummary);
  const index = all.findIndex((a) => a.slug === slug);
  if (index === -1) return { previous: null, next: null, related: [] };
  return {
    previous: all[index - 1] ?? null,
    next: all[index + 1] ?? null,
    related: pickRelated(all, all[index]!, relatedLimit),
  };
}
