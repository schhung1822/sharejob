"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  Search01Icon,
  Tick02Icon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  EMPTY_FILTER,
  PAGE_SIZE,
  QUERY_MAX,
  clampPage,
  countByCategory,
  filterTemplates,
  libraryQuery,
  matchesFilter,
  pageCount,
  pageList,
  pageSlice,
  templateHref,
  type LibraryFilter,
  type LibraryTemplate,
} from "@/lib/cv-template-library";
import {
  TEMPLATE_CATEGORIES,
  TEMPLATE_CATEGORY_LABELS,
  TEMPLATE_LEVELS,
  TEMPLATE_LEVEL_LABELS,
  type TemplateCategory,
  type TemplateLevel,
} from "@/server/cv/types";
import { CvFrame } from "../_components/cv-frame";

/** Chip chọn một (nhóm, cấp bậc): đang chọn thì tô đặc màu chính. */
const pick = (on: boolean) =>
  cn(
    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-4xl border px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
    on
      ? "border-transparent bg-primary text-primary-foreground"
      : "bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground",
  );

/** Chip bật / tắt (có ảnh, chuẩn ATS): đang bật thì viền và nền nhạt màu chính kèm dấu tích. */
const toggle = (on: boolean) =>
  cn(
    "inline-flex h-8 shrink-0 items-center gap-1 rounded-4xl border px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
    on
      ? "border-primary/40 bg-primary/10 text-primary"
      : "bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground",
  );

function TemplateBadges({ t, className }: { t: LibraryTemplate; className?: string }) {
  const region = t.category !== "vietnam" || t.region !== "VN";
  if (!region && !t.level && !t.atsFriendly && !t.hasPhoto) return null;
  return (
    <div className={cn("flex flex-wrap gap-1", className)}>
      {region ? (
        <Badge variant="outline" className="h-5 px-1.5 font-mono text-xs">
          {t.region}
        </Badge>
      ) : null}
      {t.level ? (
        <Badge variant="outline" className="h-5 px-1.5 text-xs">
          {TEMPLATE_LEVEL_LABELS[t.level]}
        </Badge>
      ) : null}
      {t.atsFriendly ? (
        <Badge variant="secondary" className="h-5 px-1.5 text-xs">
          ATS
        </Badge>
      ) : null}
      {t.hasPhoto ? (
        <Badge variant="secondary" className="h-5 px-1.5 text-xs">
          Có ảnh
        </Badge>
      ) : null}
    </div>
  );
}

/**
 * Lưới mẫu CV lọc và phân trang ngay trên trình duyệt (danh sách mẫu đã gửi sẵn, chỉ là dữ liệu thuần): đổi bộ lọc
 * hay sang trang không gọi máy chủ. Mỗi trang `PAGE_SIZE` mẫu, chỉ dựng thẻ của trang đang xem; ảnh xem trước được
 * trình duyệt cache nên quay lại trang cũ không tải lại. Nhóm, cấp bậc và trang ghi lên URL (?nhom=&cap=&trang=)
 * để tải lại vẫn đúng chỗ. Bấm "Dùng mẫu này" sang trang gửi JD với mẫu chọn sẵn.
 */
export function TemplateLibrary({
  items,
  initialCategory,
  initialLevel,
  initialPage = 1,
}: {
  items: LibraryTemplate[];
  initialCategory: TemplateCategory | null;
  initialLevel: TemplateLevel | null;
  initialPage?: number;
}) {
  const [filter, setFilter] = React.useState<LibraryFilter>({
    ...EMPTY_FILTER,
    category: initialCategory,
    level: initialCategory === "level" ? initialLevel : null,
  });
  const [page, setPage] = React.useState(initialPage);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const top = React.useRef<HTMLDivElement>(null);

  /** Mọi thay đổi bộ lọc đều đưa về trang 1. */
  const applyFilter = (next: (f: LibraryFilter) => LibraryFilter) => {
    setFilter(next);
    setPage(1);
  };
  const setCategory = (category: TemplateCategory | null, level: TemplateLevel | null = null) =>
    applyFilter((f) => ({ ...f, category, level: category === "level" ? level : null }));

  const counts = countByCategory(items, filter);
  const visible = filterTemplates(items, filter);
  const pages = pageCount(visible.length);
  const current = clampPage(page, visible.length);
  const shown = pageSlice(visible, current);
  const from = visible.length ? (current - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(visible.length, current * PAGE_SIZE);
  const opened = openId ? (items.find((t) => t.id === openId) ?? null) : null;
  const filtered = visible.length !== items.length;

  // Nhóm, cấp bậc và trang nằm trên URL; ô tìm và hai nút bật / tắt thì không (tải lại là bỏ)
  React.useEffect(() => {
    const qs = libraryQuery(filter.category, filter.level, current);
    const next = qs ? `?${qs}` : "";
    if (window.location.search !== next) window.history.replaceState(null, "", next || window.location.pathname);
  }, [filter.category, filter.level, current]);

  const goTo = (p: number) => {
    setPage(p);
    // Sang trang thì đưa đầu lưới về tầm mắt; trình duyệt tự bỏ hiệu ứng trượt khi người dùng chọn giảm chuyển động
    top.current?.scrollIntoView({ block: "start" });
  };

  return (
    <>
      <section
        ref={top}
        aria-label="Bộ lọc mẫu CV"
        className="flex scroll-mt-24 flex-col gap-3 rounded-2xl border bg-card p-3 sm:p-4"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-56 sm:max-w-sm">
            <Icon
              icon={Search01Icon}
              size={18}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={filter.query}
              maxLength={QUERY_MAX}
              onChange={(e) => applyFilter((f) => ({ ...f, query: e.target.value }))}
              placeholder="Tìm theo tên, ngành hoặc cấp bậc"
              aria-label="Tìm mẫu CV"
              className="pl-10"
            />
          </div>
          <div role="group" aria-label="Đặc điểm của mẫu" className="flex items-center gap-1.5 sm:ml-auto">
            <button
              type="button"
              aria-pressed={filter.photoOnly}
              onClick={() => applyFilter((f) => ({ ...f, photoOnly: !f.photoOnly }))}
              className={toggle(filter.photoOnly)}
            >
              {filter.photoOnly ? <Icon icon={Tick02Icon} size={14} /> : null} Có ảnh
            </button>
            <button
              type="button"
              aria-pressed={filter.atsOnly}
              onClick={() => applyFilter((f) => ({ ...f, atsOnly: !f.atsOnly }))}
              className={toggle(filter.atsOnly)}
            >
              {filter.atsOnly ? <Icon icon={Tick02Icon} size={14} /> : null} Chuẩn ATS
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div role="group" aria-label="Nhóm mẫu" className="flex flex-wrap gap-1.5">
            {([null, ...TEMPLATE_CATEGORIES] as const).map((c) => {
              const n = c ? counts[c] : counts.all;
              if (c && n === 0 && filter.category !== c) return null;
              const on = filter.category === c;
              return (
                <button
                  key={c ?? "all"}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCategory(c)}
                  className={pick(on)}
                >
                  {c ? TEMPLATE_CATEGORY_LABELS[c] : "Tất cả"}
                  <span className={cn("font-mono text-xs tabular", on ? "opacity-80" : "opacity-70")}>{n}</span>
                </button>
              );
            })}
          </div>
          <p className="ml-auto text-sm text-muted-foreground tabular" aria-live="polite">
            {filtered ? `${visible.length} / ${items.length} mẫu` : `${items.length} mẫu`}
          </p>
        </div>

        {filter.category === "level" ? (
          <div role="group" aria-label="Cấp bậc" className="flex flex-wrap gap-1.5 border-t pt-3">
            {([null, ...TEMPLATE_LEVELS] as const).map((l) => {
              const n = items.filter((t) => matchesFilter(t, { ...filter, category: "level", level: l })).length;
              const on = filter.level === l;
              return (
                <button
                  key={l ?? "all-levels"}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCategory("level", l)}
                  className={toggle(on)}
                >
                  {l ? TEMPLATE_LEVEL_LABELS[l] : "Mọi cấp bậc"}
                  <span className="font-mono text-xs opacity-70 tabular">{n}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">Không có mẫu phù hợp với bộ lọc này.</p>
          <Button type="button" variant="outline" onClick={() => applyFilter(() => EMPTY_FILTER)}>
            <Icon icon={Cancel01Icon} /> Xoá bộ lọc
          </Button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4 2xl:grid-cols-5">
          {shown.map((t) => (
            <li
              key={t.id}
              className="group flex flex-col overflow-hidden rounded-2xl border bg-card transition-[border-color,box-shadow] duration-200 focus-within:border-primary/40 hover:border-primary/40 hover:shadow-card-hover"
            >
              {/* Bấm vào ảnh là xem lớn; nút mắt ở góc để trên màn chạm vẫn thấy là bấm được */}
              <button
                type="button"
                onClick={() => setOpenId(t.id)}
                aria-label={`Xem lớn mẫu ${t.name}`}
                className="relative block bg-muted/50 px-3 pt-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset sm:px-4 sm:pt-4"
              >
                <span className="block overflow-hidden rounded-t-lg bg-white shadow-sm ring-1 ring-foreground/5">
                  <CvFrame src={t.preview} fit="page" />
                </span>
                <span
                  aria-hidden
                  className="absolute right-2 bottom-2 flex size-8 items-center justify-center rounded-full border bg-background/95 text-muted-foreground shadow-sm transition-colors group-hover:border-primary/40 group-hover:text-primary sm:right-3 sm:bottom-3"
                >
                  <Icon icon={ViewIcon} size={16} />
                </span>
              </button>
              <div className="flex flex-1 flex-col gap-2 border-t p-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className="truncate text-sm font-semibold" title={t.name}>
                    {t.name}
                  </h2>
                  {t.description ? (
                    <p className="truncate text-xs text-muted-foreground" title={t.description}>
                      {t.description}
                    </p>
                  ) : null}
                </div>
                <TemplateBadges t={t} />
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="mt-auto w-full hover:border-primary/40 hover:text-primary"
                >
                  <Link prefetch={false} href={templateHref(t.id)}>
                    Dùng mẫu này<span className="sr-only"> {t.name}</span> <Icon icon={ArrowRight01Icon} />
                  </Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {visible.length > 0 ? (
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
          <p className="text-sm text-muted-foreground tabular">
            Hiển thị {from}-{to} / {visible.length} mẫu
          </p>
          {pages > 1 ? (
            <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Trang trước"
                disabled={current <= 1}
                onClick={() => goTo(current - 1)}
              >
                <Icon icon={ArrowLeft01Icon} />
              </Button>
              {pageList(current, pages).map((p, i) =>
                p === "gap" ? (
                  <span key={`gap-${i}`} aria-hidden className="px-1 text-muted-foreground">
                    ...
                  </span>
                ) : (
                  <Button
                    key={p}
                    type="button"
                    variant={p === current ? "default" : "outline"}
                    size="icon"
                    className="tabular"
                    aria-label={`Trang ${p}`}
                    aria-current={p === current ? "page" : undefined}
                    onClick={() => goTo(p)}
                  >
                    {p}
                  </Button>
                ),
              )}
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Trang sau"
                disabled={current >= pages}
                onClick={() => goTo(current + 1)}
              >
                <Icon icon={ArrowRight01Icon} />
              </Button>
            </nav>
          ) : null}
        </div>
      ) : null}

      <ResponsiveDialog
        open={opened !== null}
        onOpenChange={(o) => {
          if (!o) setOpenId(null);
        }}
        title={opened?.name ?? "Xem mẫu CV"}
        description={opened?.description ?? "Xem trước bằng dữ liệu mẫu. Mẫu không dùng dữ liệu của bạn."}
        scrollBody
        // Hộp xem lớn bo 16px (hộp thoại thường bo 32px): khung chứa tờ CV vuông vắn nên bo nhỏ mới hợp
        className="rounded-2xl sm:max-w-[min(48rem,calc(100%-2rem))]"
        footer={
          opened ? (
            <>
              <Button type="button" variant="outline" onClick={() => setOpenId(null)}>
                Xem mẫu khác
              </Button>
              <Button asChild variant="brand">
                <Link prefetch={false} href={templateHref(opened.id)}>
                  Dùng mẫu này<span className="sr-only"> {opened.name}</span> <Icon icon={ArrowRight01Icon} />
                </Link>
              </Button>
            </>
          ) : null
        }
      >
        {opened ? (
          <div className="flex flex-col gap-3">
            <TemplateBadges t={opened} />
            <div className="overflow-hidden rounded-lg border bg-white">
              <CvFrame src={opened.preview} fit="width" focusable={false} title={`Bản xem trước mẫu ${opened.name}`} />
            </div>
            {opened.standardNote ? (
              <p className="rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">{opened.standardNote}</p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Đây là CV mẫu với thông tin giả. Khi tạo CV, hệ thống ghép hồ sơ của bạn vào mẫu này ngay trên máy chủ.
            </p>
          </div>
        ) : null}
      </ResponsiveDialog>
    </>
  );
}
