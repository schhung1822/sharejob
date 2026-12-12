/**
 * Nạp bộ bài khởi đầu của cẩm nang xin việc vào cơ sở dữ liệu (bảng HandbookCategory, HandbookArticle).
 *
 * - Chỉ nạp khi CẢ HAI bảng còn trống hoàn toàn: quản trị viên đã sửa, xoá hay gỡ bài thì lần seed sau
 *   không ghi đè, không thêm lại. Bài khởi đầu nằm trong src/server/handbook/articles.ts.
 * - Chạy lại an toàn (không làm gì khi đã có dữ liệu); kiểm tra và ghi trong cùng một giao dịch.
 */
import type { PrismaClient } from "@prisma/client";
import { HANDBOOK_ARTICLES, HANDBOOK_CATEGORIES } from "../../src/server/handbook/articles";

const SEED_ACTOR = "seed";

/** "2026-12-02" (ngày theo giờ Việt Nam) → 00:00 giờ VN của ngày đó. */
function vnDate(day: string): Date {
  return new Date(`${day}T00:00:00+07:00`);
}

export async function seedHandbook(db: PrismaClient): Promise<{ seeded: boolean }> {
  const seeded = await db.$transaction(
    async (tx) => {
      const [articles, categories] = await Promise.all([tx.handbookArticle.count(), tx.handbookCategory.count()]);
      if (articles > 0 || categories > 0) return false;

      const created = new Map<string, string>();
      let order = 0;
      for (const c of Object.values(HANDBOOK_CATEGORIES)) {
        const row = await tx.handbookCategory.create({ data: { slug: c.slug, name: c.name, sortOrder: order++ } });
        created.set(c.slug, row.id);
      }

      // Thứ tự trong mảng là thứ tự hiển thị (bài đầu tiên là bài nổi bật)
      let position = 0;
      for (const a of HANDBOOK_ARTICLES) {
        const categoryId = created.get(a.category.slug);
        if (!categoryId) throw new Error(`Bài ${a.slug}: chủ đề ${a.category.slug} chưa khai báo`);
        await tx.handbookArticle.create({
          data: {
            slug: a.slug,
            title: a.title,
            excerpt: a.excerpt,
            categoryId,
            tags: a.tags,
            body: a.body,
            coverIcon: a.cover.icon,
            coverTone: a.cover.tone,
            coverImage: a.cover.image ?? null,
            aiAssisted: a.aiAssisted,
            status: "PUBLISHED",
            sortOrder: position++,
            publishedAt: vnDate(a.publishedAt),
            createdBy: SEED_ACTOR,
          },
        });
      }
      return true;
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
  if (seeded) console.log(`Cẩm nang: nạp ${HANDBOOK_ARTICLES.length} bài khởi đầu.`);
  return { seeded };
}
