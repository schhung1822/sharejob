import type { Prisma } from "@prisma/client";

/**
 * Thứ tự hiển thị của cẩm nang: số thứ tự tăng dần (bài đầu là bài nổi bật), cùng số thì bài đăng sau lên trước.
 * Trang công khai và màn hình Admin dùng chung để thứ tự trong Admin đúng bằng thứ tự người đọc thấy.
 */
export function handbookOrder(): Prisma.HandbookArticleOrderByWithRelationInput[] {
  return [
    { sortOrder: "asc" },
    { publishedAt: { sort: "desc", nulls: "last" } },
    // Chỉ để thứ tự ổn định khi trùng hết các khoá trên
    { createdAt: "desc" },
    { id: "asc" },
  ];
}
