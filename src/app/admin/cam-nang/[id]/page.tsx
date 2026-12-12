import { readdirSync } from "node:fs";
import { join } from "node:path";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatRelative } from "@/lib/format";
import { coverImageError, isHandbookCoverIcon, normalizeCoverTone } from "@/lib/handbook-admin";
import { requireAdmin } from "@/server/auth/session";
import { HandbookEditor, type EditorForm } from "../article-editor";

export const metadata = { title: "Soạn bài cẩm nang" };
export const dynamic = "force-dynamic";

/** Ảnh có sẵn trong public/handbook để gợi ý cho ô ảnh bìa (chưa có chức năng tải ảnh lên). */
function listCoverImages(): string[] {
  try {
    return readdirSync(join(process.cwd(), "public", "handbook"))
      .map((name) => `/handbook/${name}`)
      .filter((path) => path.length > "/handbook/".length && coverImageError(path) === null)
      .sort();
  } catch {
    return [];
  }
}

const BLANK: EditorForm = {
  title: "",
  slug: "",
  excerpt: "",
  categoryId: "",
  tagsText: "",
  body: "",
  coverIcon: "cv",
  coverTone: 0,
  coverImage: "",
  aiAssisted: false,
  status: "DRAFT",
  sortOrder: "",
};

export default async function HandbookEditPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("content.manage");
  const { id } = await params;
  const [categories, row] = await Promise.all([
    db.handbookCategory.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    id === "moi" ? Promise.resolve(null) : db.handbookArticle.findUnique({ where: { id } }),
  ]);
  if (id !== "moi" && !row) notFound();
  const images = listCoverImages();

  if (!row) {
    return (
      <HandbookEditor
        key="moi"
        meta={{ id: null, savedSlug: null, savedStatus: null, updatedLabel: null }}
        initial={{ ...BLANK, categoryId: categories[0]?.id ?? "" }}
        categories={categories}
        images={images}
      />
    );
  }

  return (
    <HandbookEditor
      key={row.id}
      meta={{ id: row.id, savedSlug: row.slug, savedStatus: row.status, updatedLabel: formatRelative(row.updatedAt) }}
      initial={{
        title: row.title,
        slug: row.slug,
        excerpt: row.excerpt,
        categoryId: row.categoryId,
        tagsText: row.tags.join(", "),
        body: row.body,
        coverIcon: isHandbookCoverIcon(row.coverIcon) ? row.coverIcon : "cv",
        coverTone: normalizeCoverTone(row.coverTone),
        coverImage: row.coverImage ?? "",
        aiAssisted: row.aiAssisted,
        status: row.status,
        sortOrder: String(row.sortOrder),
      }}
      categories={categories}
      images={images}
    />
  );
}
