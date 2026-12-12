import { db } from "@/lib/db";
import { toDateInputValue, formatRelative } from "@/lib/format";
import { HANDBOOK_STATUSES, type HandbookStatusValue } from "@/lib/handbook-admin";
import { foldVi } from "@/lib/utils";
import { requireAdmin } from "@/server/auth/session";
import { handbookOrder } from "@/server/handbook/order";
import { HandbookListView, type HandbookListRow } from "./list-view";

export const metadata = { title: "Cẩm nang xin việc" };
export const dynamic = "force-dynamic";

/** Số bài tối đa đọc một lần - cẩm nang có vài chục bài, danh sách không phân trang. */
const MAX_ROWS = 500;

export default async function HandbookAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin("content.manage");
  const sp = await searchParams;
  const status = (HANDBOOK_STATUSES as readonly string[]).includes(sp.status ?? "")
    ? (sp.status as HandbookStatusValue)
    : undefined;
  const q = (sp.q ?? "").trim().slice(0, 100);

  const categories = await db.handbookCategory.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { articles: true } } },
  });
  const categoryId = categories.some((c) => c.id === sp.category) ? sp.category : undefined;

  const [statusCounts, rows, featured] = await Promise.all([
    db.handbookArticle.groupBy({ by: ["status"], _count: { _all: true } }),
    db.handbookArticle.findMany({
      where: { ...(status ? { status } : {}), ...(categoryId ? { categoryId } : {}) },
      orderBy: handbookOrder(),
      take: MAX_ROWS,
      select: {
        id: true,
        slug: true,
        title: true,
        excerpt: true,
        status: true,
        tags: true,
        aiAssisted: true,
        publishedAt: true,
        updatedAt: true,
        sortOrder: true,
        category: { select: { id: true, name: true } },
      },
    }),
    // Bài đầu tiên trong thứ tự hiển thị công khai là bài nổi bật
    db.handbookArticle.findFirst({ where: { status: "PUBLISHED" }, orderBy: handbookOrder(), select: { id: true } }),
  ]);

  // Tìm không phân biệt dấu ("dam phan" khớp "Đàm phán") nên lọc ở đây thay vì trong truy vấn
  const needle = foldVi(q);
  const matched = needle
    ? rows.filter((r) => foldVi(`${r.title} ${r.slug} ${r.excerpt} ${r.tags.join(" ")}`).includes(needle))
    : rows;

  const listRows: HandbookListRow[] = matched.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    status: r.status,
    categoryName: r.category.name,
    tags: r.tags,
    aiAssisted: r.aiAssisted,
    publishedAt: r.publishedAt ? toDateInputValue(r.publishedAt) : null,
    updatedLabel: formatRelative(r.updatedAt),
    sortOrder: r.sortOrder,
  }));
  const countOf = (s: HandbookStatusValue) => statusCounts.find((c) => c.status === s)?._count._all ?? 0;

  return (
    <HandbookListView
      rows={listRows}
      categories={categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug, count: c._count.articles }))}
      counts={{ published: countOf("PUBLISHED"), draft: countOf("DRAFT") }}
      filter={{ status: status ?? "", category: categoryId ?? "", q }}
      featuredId={featured?.id ?? null}
    />
  );
}
