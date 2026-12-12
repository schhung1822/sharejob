"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  BookEditIcon,
  Delete02Icon,
  Edit02Icon,
  Layers01Icon,
  Search01Icon,
  SparklesIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { EmptyState, PageHeader } from "@/components/page";
import { ConfirmDialog, MoreMenu } from "@/components/dialogs";
import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { HANDBOOK_STATUS_LABELS, type HandbookStatusValue } from "@/lib/handbook-admin";
import { deleteHandbookArticle, moveHandbookArticle, setHandbookStatus } from "@/server/admin/handbook";
import { useAction } from "../_components/client";
import { ToneBadge } from "../_components/ui";
import { CategoryManager, type CategoryRow } from "./category-manager";

export type HandbookListRow = {
  id: string;
  slug: string;
  title: string;
  status: HandbookStatusValue;
  categoryName: string;
  tags: string[];
  aiAssisted: boolean;
  /** yyyy-MM-dd (giờ VN), null nếu chưa từng đăng */
  publishedAt: string | null;
  updatedLabel: string;
  sortOrder: number;
};

type Filter = { status: HandbookStatusValue | ""; category: string; q: string };

const ALL = "all";

function hrefFor(patch: Partial<Filter>, filter: Filter) {
  const next = { ...filter, ...patch };
  const sp = new URLSearchParams();
  if (next.status) sp.set("status", next.status);
  if (next.category) sp.set("category", next.category);
  if (next.q) sp.set("q", next.q);
  const query = sp.toString();
  return query ? `/admin/cam-nang?${query}` : "/admin/cam-nang";
}

export function HandbookListView({
  rows,
  categories,
  counts,
  filter,
  featuredId,
}: {
  rows: HandbookListRow[];
  categories: CategoryRow[];
  counts: { published: number; draft: number };
  filter: Filter;
  featuredId: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { pending, run } = useAction();
  const [q, setQ] = React.useState(filter.q);
  const [del, setDel] = React.useState<HandbookListRow | null>(null);
  const [categoriesOpen, setCategoriesOpen] = React.useState(false);
  const total = counts.published + counts.draft;
  const filtered = Boolean(filter.status || filter.category || filter.q);

  React.useEffect(() => setQ(filter.q), [filter.q]);

  const go = (patch: Partial<Filter>) => router.push(hrefFor(patch, filter));

  const move = (id: string, targetId: string, placement: "before" | "after") =>
    run(() => moveHandbookArticle({ id, targetId, placement }), { success: "Đã đổi thứ tự." });

  const add = (
    <Button asChild variant="brand" size="lg">
      <Link href="/admin/cam-nang/moi" prefetch={false}>
        <Icon icon={Add01Icon} /> Viết bài mới
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Cẩm nang xin việc"
        description="Soạn, đăng và sắp xếp các bài hiển thị ở trang Cẩm nang."
        action={add}
        more={
          <MoreMenu
            items={[
              { label: "Quản lý chủ đề", icon: Layers01Icon, onSelect: () => setCategoriesOpen(true) },
              { label: "Xem trang Cẩm nang", icon: ViewIcon, href: "/cam-nang" },
            ]}
          />
        }
      />

      <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
        {(
          [
            ["", "Tất cả", total],
            ["PUBLISHED", HANDBOOK_STATUS_LABELS.PUBLISHED, counts.published],
            ["DRAFT", HANDBOOK_STATUS_LABELS.DRAFT, counts.draft],
          ] as const
        ).map(([value, label, count]) => (
          <Link
            prefetch={false}
            key={value || "all"}
            href={hrefFor({ status: value }, filter)}
            aria-current={filter.status === value ? "page" : undefined}
            className={cn(
              "rounded-4xl px-4 py-2 text-sm font-semibold",
              filter.status === value ? "bg-foreground text-background" : "border bg-card",
            )}
          >
            {label} · {formatNumber(count)}
          </Link>
        ))}
      </nav>

      <form
        role="search"
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go({ q: q.trim() });
        }}
      >
        <div className="relative min-w-52 flex-1 sm:max-w-sm">
          <Icon
            icon={Search01Icon}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Tìm bài viết"
            placeholder="Tìm theo tiêu đề, đường dẫn, thẻ"
            className="pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select value={filter.category || ALL} onValueChange={(v) => go({ category: v === ALL ? "" : v })}>
          <SelectTrigger aria-label="Lọc theo chủ đề" className="h-10 w-full sm:w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Mọi chủ đề</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="submit" variant="outline" size="lg">
          Tìm
        </Button>
        {filtered ? (
          <Button type="button" variant="ghost" size="lg" onClick={() => router.push(pathname)}>
            Xoá bộ lọc
          </Button>
        ) : null}
      </form>

      <section className="rounded-2xl border bg-card">
        {rows.length ? (
          <ul className="divide-y">
            {rows.map((r, i) => {
              const prev = rows[i - 1];
              const next = rows[i + 1];
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 md:px-5">
                  <div className="flex min-w-0 flex-1 basis-72 flex-col gap-1.5">
                    <Link
                      prefetch={false}
                      href={`/admin/cam-nang/${r.id}`}
                      className="font-medium break-words underline-offset-4 hover:text-primary hover:underline"
                    >
                      {r.title}
                    </Link>
                    <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <ToneBadge tone={r.status === "PUBLISHED" ? "success" : "neutral"}>
                        {HANDBOOK_STATUS_LABELS[r.status]}
                      </ToneBadge>
                      {r.id === featuredId ? <ToneBadge tone="brand">Bài nổi bật</ToneBadge> : null}
                      {r.aiAssisted ? (
                        <ToneBadge tone="info">
                          <Icon icon={SparklesIcon} size={12} /> Có AI hỗ trợ
                        </ToneBadge>
                      ) : null}
                      <span>{r.categoryName}</span>
                      <span aria-hidden>·</span>
                      <span className="font-mono">/cam-nang/{r.slug}</span>
                      <span aria-hidden>·</span>
                      <span>{r.publishedAt ? `Đăng ${formatDate(r.publishedAt)}` : "Chưa đăng"}</span>
                      <span aria-hidden>·</span>
                      <span>Sửa {r.updatedLabel}</span>
                    </p>
                    {r.tags.length ? <p className="text-xs text-muted-foreground">Thẻ: {r.tags.join(", ")}</p> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Đưa bài "${r.title}" lên trên`}
                      title="Đưa lên trên"
                      disabled={pending || !prev}
                      onClick={() => prev && move(r.id, prev.id, "before")}
                    >
                      <Icon icon={ArrowUp01Icon} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Đưa bài "${r.title}" xuống dưới`}
                      title="Đưa xuống dưới"
                      disabled={pending || !next}
                      onClick={() => next && move(r.id, next.id, "after")}
                    >
                      <Icon icon={ArrowDown01Icon} />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-w-26"
                      disabled={pending}
                      onClick={() =>
                        run(
                          () =>
                            setHandbookStatus({ id: r.id, status: r.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED" }),
                          {
                            success: r.status === "PUBLISHED" ? "Đã gỡ bài về bản nháp." : "Đã đăng bài.",
                          },
                        )
                      }
                    >
                      {r.status === "PUBLISHED" ? "Gỡ về nháp" : "Đăng bài"}
                    </Button>
                    <Button asChild variant="ghost" size="icon" aria-label={`Sửa bài "${r.title}"`} title="Sửa bài">
                      <Link prefetch={false} href={`/admin/cam-nang/${r.id}`}>
                        <Icon icon={Edit02Icon} />
                      </Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Xoá bài "${r.title}"`}
                      title="Xoá bài"
                      onClick={() => setDel(r)}
                    >
                      <Icon icon={Delete02Icon} />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : filtered && total > 0 ? (
          <EmptyState
            icon={Search01Icon}
            title="Không có bài nào khớp"
            description="Thử bỏ bớt bộ lọc hoặc tìm bằng từ khoá khác."
            action={
              <Button variant="outline" size="lg" onClick={() => router.push(pathname)}>
                Xoá bộ lọc
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={BookEditIcon}
            title="Chưa có bài viết nào"
            description="Viết bài đầu tiên để trang Cẩm nang có nội dung cho người tìm việc."
            action={add}
          />
        )}
      </section>
      {rows.length ? (
        <p className="px-1 text-xs text-muted-foreground">
          Thứ tự trên đây là thứ tự người đọc thấy ở trang Cẩm nang - bài đầu tiên đã đăng là bài nổi bật. Bản nháp
          không hiện ở trang công khai.
        </p>
      ) : null}

      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title="Xoá bài viết này?"
        description={
          del
            ? `Bài "${del.title}" sẽ biến mất khỏi trang Cẩm nang và không khôi phục được. Muốn giữ lại, bạn chỉ cần gỡ về nháp.`
            : undefined
        }
        confirmLabel="Xoá bài viết"
        onConfirm={async () => (del ? (await run(() => deleteHandbookArticle({ id: del.id }))).ok : true)}
      />
      <CategoryManager open={categoriesOpen} onOpenChange={setCategoriesOpen} categories={categories} />
    </>
  );
}
