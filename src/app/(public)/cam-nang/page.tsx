import type { Metadata } from "next";
import { HandbookList } from "@/components/handbook/handbook-list";
import { listHandbookArticles, listHandbookCategories } from "@/server/handbook";

export const metadata: Metadata = {
  title: "Cẩm nang xin việc",
  description: "Hướng dẫn thực hành về viết CV, phỏng vấn, tìm việc theo khu vực và thương lượng lương.",
};

/** Danh sách bài viết cẩm nang xin việc. */
export default async function HandbookPage() {
  const [articles, categories] = await Promise.all([listHandbookArticles(), listHandbookCategories()]);
  return <HandbookList articles={articles} categories={categories} />;
}
