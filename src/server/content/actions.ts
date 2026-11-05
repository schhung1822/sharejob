"use server";

import { db } from "@/lib/db";
import { getViewer } from "@/server/auth/session";

/** Nội dung panel "Hướng dẫn" theo trang - admin quản lý trong Admin › Thông báo & hướng dẫn. */
export async function getHelpArticle(routeKey: string) {
  const viewer = await getViewer();
  if (!viewer) return null;
  const key = routeKey.slice(0, 80);
  const article =
    (await db.helpArticle.findUnique({ where: { routeKey: key } })) ??
    (await db.helpArticle.findUnique({
      where: { routeKey: key.startsWith("admin") ? "admin.default" : "candidate.default" },
    }));
  return article ? { title: article.title, content: article.content } : null;
}
