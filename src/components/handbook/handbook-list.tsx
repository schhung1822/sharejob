"use client";

import * as React from "react";
import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";
import { cn, foldVi } from "@/lib/utils";
import type { HandbookCategory, HandbookSummary } from "@/lib/handbook";
import { ArticleCard, FeaturedArticle, PillLabel } from "./parts";

const ALL = "__all__";
const PAGE_SIZE = 6;

/** Danh sách cẩm nang: tìm theo từ khoá, lọc theo chủ đề, bài mới nhất làm nổi bật khi chưa lọc. */
export function HandbookList({
  articles,
  categories,
}: {
  articles: HandbookSummary[];
  categories: HandbookCategory[];
}) {
  const [category, setCategory] = React.useState(ALL);
  const [search, setSearch] = React.useState("");
  const [visible, setVisible] = React.useState(PAGE_SIZE);

  const term = foldVi(search.trim());
  const filtered = articles.filter((a) => {
    if (category !== ALL && a.category.slug !== category) return false;
    if (!term) return true;
    return foldVi([a.title, a.excerpt, a.category.name, ...a.tags].join(" ")).includes(term);
  });
  const filtering = category !== ALL || term.length > 0;
  const featured = filtering ? null : (filtered[0] ?? null);
  const grid = featured ? filtered.slice(1) : filtered;
  const shown = grid.slice(0, visible);

  const changeCategory = (value: string) => {
    setCategory(value);
    setVisible(PAGE_SIZE);
  };
  const changeSearch = (value: string) => {
    setSearch(value);
    setVisible(PAGE_SIZE);
  };

  return (
    <div className="mx-auto flex w-full max-w-page flex-col gap-8 px-3 pt-8 md:px-4 md:pt-12">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex max-w-3xl flex-col gap-3">
          <h1 className="text-4xl font-semibold tracking-tight text-balance md:text-5xl lg:text-6xl">
            Cẩm nang xin việc
          </h1>
          <p className="text-[15px] text-muted-foreground md:text-base">
            Hướng dẫn thực hành về viết CV, phỏng vấn, tìm việc và thương lượng đãi ngộ.
          </p>
        </div>
        <label className="relative flex w-full items-center lg:w-90">
          <span className="sr-only">Tìm trong cẩm nang</span>
          <Icon icon={Search01Icon} className="pointer-events-none absolute left-3.5 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(e) => changeSearch(e.target.value)}
            maxLength={80}
            placeholder="Tìm bài viết..."
            className="h-11 rounded-4xl bg-card pr-10 pl-10 [&::-webkit-search-cancel-button]:hidden"
          />
          {search ? (
            <button
              type="button"
              onClick={() => changeSearch("")}
              aria-label="Xoá từ khoá"
              className="absolute right-2 flex size-7 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <Icon icon={Cancel01Icon} size={14} />
            </button>
          ) : null}
        </label>
      </div>

      <div className="flex items-center gap-4 border-b pb-5">
        <div
          role="group"
          aria-label="Lọc theo chủ đề"
          className="-mx-3 flex flex-1 gap-2 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {[{ slug: ALL, name: "Tất cả" }, ...categories].map((c) => {
            const active = category === c.slug;
            return (
              <button
                key={c.slug}
                type="button"
                aria-pressed={active}
                onClick={() => changeCategory(c.slug)}
                className={cn(
                  "h-9 shrink-0 rounded-4xl border px-4 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "bg-card text-muted-foreground hover:border-foreground/40 hover:text-foreground",
                )}
              >
                {c.name}
              </button>
            );
          })}
        </div>
        <p className="hidden shrink-0 text-sm text-muted-foreground sm:block" aria-live="polite">
          <span className="tabular">{formatNumber(filtered.length)}</span> bài viết
        </p>
      </div>

      {featured ? <FeaturedArticle article={featured} /> : null}

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-6 py-16 text-center">
          <p className="text-lg font-semibold">Chưa có bài viết phù hợp</p>
          <p className="text-[15px] text-muted-foreground">Bạn thử từ khoá khác hoặc chọn lại chủ đề nhé.</p>
          <Button
            type="button"
            size="lg"
            onClick={() => {
              changeCategory(ALL);
              setSearch("");
            }}
          >
            Xem tất cả bài viết
          </Button>
        </div>
      ) : (
        <>
          <div className="reveal-grid grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((a) => (
              <ArticleCard key={a.slug} article={a} />
            ))}
          </div>
          {grid.length > visible ? (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisible((n) => n + PAGE_SIZE)}
                className="group rounded-4xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <PillLabel>Xem thêm bài viết</PillLabel>
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
