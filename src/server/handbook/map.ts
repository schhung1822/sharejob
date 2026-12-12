import { toDateInputValue } from "@/lib/format";
import type { HandbookArticle } from "@/lib/handbook";
import { isHandbookCoverIcon, normalizeCoverTone } from "@/lib/handbook-admin";

/** Một dòng bảng HandbookArticle kèm chủ đề - đúng những trường giao diện công khai cần. */
export type HandbookRow = {
  slug: string;
  title: string;
  excerpt: string;
  tags: string[];
  body: string;
  coverIcon: string;
  coverTone: number;
  coverImage: string | null;
  aiAssisted: boolean;
  publishedAt: Date | null;
  createdAt: Date;
  category: { slug: string; name: string };
};

/**
 * Dòng cơ sở dữ liệu → bài viết cho giao diện công khai. Ngày đăng là yyyy-MM-dd theo giờ Việt Nam
 * (chưa có ngày đăng thì lấy ngày tạo); biểu tượng / tông màu lạ về giá trị an toàn để ảnh bìa không hỏng.
 */
export function toHandbookArticle(row: HandbookRow): HandbookArticle {
  const image = row.coverImage?.trim();
  return {
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    category: { slug: row.category.slug, name: row.category.name },
    publishedAt: toDateInputValue(row.publishedAt ?? row.createdAt),
    tags: [...row.tags],
    cover: {
      icon: isHandbookCoverIcon(row.coverIcon) ? row.coverIcon : "cv",
      tone: normalizeCoverTone(row.coverTone),
      ...(image ? { image } : {}),
    },
    body: row.body,
    aiAssisted: row.aiAssisted,
  };
}
