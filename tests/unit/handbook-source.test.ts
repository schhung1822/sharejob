import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ articles: vi.fn(), categories: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    handbookArticle: { findMany: mocks.articles },
    handbookCategory: { findMany: mocks.categories },
  },
}));

import {
  getHandbookArticle,
  getHandbookNeighbours,
  listHandbookArticles,
  listHandbookCategories,
} from "@/server/handbook";
import { HANDBOOK_ARTICLES } from "@/server/handbook/articles";

function row(slug: string, categorySlug: string, extra: Record<string, unknown> = {}) {
  return {
    slug,
    title: `Bài ${slug}`,
    excerpt: "Tóm tắt bài viết",
    tags: ["CV"],
    body: "## Mục\n\nNội dung",
    coverIcon: "cv",
    coverTone: 0,
    coverImage: null,
    aiAssisted: false,
    publishedAt: new Date("2026-12-02T00:00:00+07:00"),
    createdAt: new Date("2026-12-01T00:00:00Z"),
    category: { slug: categorySlug, name: `Chủ đề ${categorySlug}` },
    ...extra,
  };
}

describe("cẩm nang - nguồn đọc từ cơ sở dữ liệu", () => {
  beforeEach(() => {
    mocks.articles.mockReset();
    mocks.categories.mockReset();
  });

  it("chỉ đọc bài đã đăng, theo thứ tự số thứ tự rồi ngày đăng mới nhất", async () => {
    mocks.articles.mockResolvedValue([row("a", "x"), row("b", "y")]);
    const list = await listHandbookArticles();
    expect(list.map((a) => a.slug)).toEqual(["a", "b"]);
    const query = mocks.articles.mock.calls[0]![0] as { where: unknown; orderBy: unknown[] };
    expect(query.where).toEqual({ status: "PUBLISHED" });
    expect(query.orderBy[0]).toEqual({ sortOrder: "asc" });
    expect(query.orderBy[1]).toEqual({ publishedAt: { sort: "desc", nulls: "last" } });
    expect(list[0]).not.toHaveProperty("body");
    expect(list[0]!.publishedAt).toBe("2026-12-02");
  });

  it("chi tiết bài, bài liền kề và bài liên quan dùng cùng thứ tự đó", async () => {
    mocks.articles.mockResolvedValue([row("a", "x"), row("b", "y"), row("c", "x")]);
    expect((await getHandbookArticle("b"))?.body).toContain("Nội dung");
    expect(await getHandbookArticle("khong-co")).toBeNull();
    const around = await getHandbookNeighbours("b", 3);
    expect(around.previous?.slug).toBe("a");
    expect(around.next?.slug).toBe("c");
    expect(around.related.map((r) => r.slug)).toEqual(["a", "c"]);
    expect(await getHandbookNeighbours("khong-co")).toEqual({ previous: null, next: null, related: [] });
  });

  it("đã có cơ sở dữ liệu mà chưa bài nào được đăng thì trả rỗng, không quay về bộ khởi đầu", async () => {
    mocks.articles.mockResolvedValue([]);
    mocks.categories.mockResolvedValue([]);
    await expect(listHandbookArticles()).resolves.toEqual([]);
    await expect(getHandbookArticle(HANDBOOK_ARTICLES[0]!.slug)).resolves.toBeNull();
    await expect(listHandbookCategories()).resolves.toEqual([]);
  });

  it("chỉ liệt kê chủ đề đang có bài đã đăng, theo thứ tự Admin sắp xếp", async () => {
    mocks.categories.mockResolvedValue([{ slug: "x", name: "Chủ đề x" }]);
    await expect(listHandbookCategories()).resolves.toEqual([{ slug: "x", name: "Chủ đề x" }]);
    const query = mocks.categories.mock.calls[0]![0] as { where: unknown; orderBy: unknown[] };
    expect(query.where).toEqual({ articles: { some: { status: "PUBLISHED" } } });
    expect(query.orderBy[0]).toEqual({ sortOrder: "asc" });
  });

  describe("chưa cấu hình cơ sở dữ liệu", () => {
    let saved: string | undefined;
    beforeEach(() => {
      saved = process.env.DATABASE_URL;
      delete process.env.DATABASE_URL;
    });
    afterEach(() => {
      if (saved === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = saved;
    });

    it("dùng bộ bài khởi đầu trong mã và không chạm cơ sở dữ liệu", async () => {
      const list = await listHandbookArticles();
      expect(list).toHaveLength(HANDBOOK_ARTICLES.length);
      expect(list.map((a) => a.slug)).toEqual(HANDBOOK_ARTICLES.map((a) => a.slug));
      expect((await listHandbookCategories()).length).toBeGreaterThan(0);
      expect((await getHandbookArticle(HANDBOOK_ARTICLES[0]!.slug))?.title).toBe(HANDBOOK_ARTICLES[0]!.title);
      expect(mocks.articles).not.toHaveBeenCalled();
      expect(mocks.categories).not.toHaveBeenCalled();
    });
  });
});
