import { db } from "@/lib/db";
import { requireAdmin } from "@/server/auth/session";
import { TagsManager } from "./tags-manager";

export const metadata = { title: "Thẻ người dùng" };
export const dynamic = "force-dynamic";

export default async function TagsPage() {
  await requireAdmin("candidates.edit");
  const tags = await db.tag.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { users: true } } } });
  return <TagsManager tags={tags.map((t) => ({ id: t.id, name: t.name, color: t.color, count: t._count.users }))} />;
}
