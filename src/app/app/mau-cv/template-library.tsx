"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight01Icon, Search01Icon, ViewIcon } from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  EMPTY_FILTER,
  QUERY_MAX,
  countByCategory,
  filterTemplates,
  matchesFilter,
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

const chip = (on: boolean, small = false) =>
  cn(
    "inline-flex items-center gap-1.5 rounded-4xl border font-medium transition-colors",
    small ? "h-8 px-3 text-sm" : "h-9 px-4 text-sm",
    on ? "border-primary/40 bg-primary/10 text-primary" : "bg-card text-muted-foreground hover:text-foreground",
  );

function TemplateBadges({ t }: { t: LibraryTemplate }) {
  return (
    <div className="flex flex-wrap gap-1">
      {t.category !== "vietnam" || t.region !== "VN" ? (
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
 * Lưới mẫu CV lọc ngay trên trình duyệt (tối đa vài chục mẫu): đổi bộ lọc không gọi máy chủ, ảnh xem trước đã tải được
 * giữ nguyên (thẻ bị lọc chỉ ẩn đi). Nhóm và cấp bậc ghi lên URL (?nhom=&cap=) để tải lại vẫn đúng bộ lọc.
 * Bấm "Dùng mẫu này" sang trang gửi JD với mẫu chọn sẵn.
 */
export function TemplateLibrary({
  items,
  initialCategory,
  initialLevel,
}: {
  items: LibraryTemplate[];
  initialCategory: TemplateCategory | null;
  initialLevel: TemplateLevel | null;
}) {
  const [filter, setFilter] = React.useState<LibraryFilter>({
    ...EMPTY_FILTER,
    category: initialCategory,
    level: initialCategory === "level" ? initialLevel : null,
  });
  const [openId, setOpenId] = React.useState<string | null>(null);

  const setCategory = (category: TemplateCategory | null, level: TemplateLevel | null = null) => {
    setFilter((f) => ({ ...f, category, level: category === "level" ? level : null }));
    const q = new URLSearchParams();
    if (category) q.set("nhom", category);
    if (category === "level" && level) q.set("cap", level);
    const qs = q.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };

  const counts = countByCategory(items, filter);
  const visible = filterTemplates(items, filter);
  const opened = openId ? (items.find((t) => t.id === openId) ?? null) : null;

  return (
    <>
      <section aria-label="Bộ lọc mẫu CV" className="flex flex-col gap-3">
        <div className="relative max-w-md">
          <Icon
            icon={Search01Icon}
            size={18}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={filter.query}
            maxLength={QUERY_MAX}
            onChange={(e) => setFilter((f) => ({ ...f, query: e.target.value }))}
            placeholder="Tìm theo tên, ngành hoặc cấp bậc"
            aria-label="Tìm mẫu CV"
            className="pl-10"
          />
        </div>
        <div role="group" aria-label="Nhóm mẫu" className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-1.5">
            {([null, ...TEMPLATE_CATEGORIES] as const).map((c) => {
              const n = c ? counts[c] : counts.all;
              if (c && n === 0 && filter.category !== c) return null;
              return (
                <button
                  key={c ?? "all"}
                  type="button"
                  aria-pressed={filter.category === c}
                  onClick={() => setCategory(c)}
                  className={chip(filter.category === c)}
                >
                  {c ? TEMPLATE_CATEGORY_LABELS[c] : "Tất cả"} <span className="font-mono text-xs tabular">{n}</span>
                </button>
              );
            })}
            <span aria-hidden className="mx-1 hidden w-px self-stretch bg-border sm:block" />
            <button
              type="button"
              aria-pressed={filter.photoOnly}
              onClick={() => setFilter((f) => ({ ...f, photoOnly: !f.photoOnly }))}
              className={chip(filter.photoOnly)}
            >
              Có ảnh
            </button>
            <button
              type="button"
              aria-pressed={filter.atsOnly}
              onClick={() => setFilter((f) => ({ ...f, atsOnly: !f.atsOnly }))}
              className={chip(filter.atsOnly)}
            >
              Chuẩn ATS
            </button>
          </div>
          {filter.category === "level" ? (
            <div role="group" aria-label="Cấp bậc" className="flex flex-wrap gap-1.5">
              {([null, ...TEMPLATE_LEVELS] as const).map((l) => {
                const n = items.filter((t) => matchesFilter(t, { ...filter, category: "level", level: l })).length;
                return (
                  <button
                    key={l ?? "all-levels"}
                    type="button"
                    aria-pressed={filter.level === l}
                    onClick={() => setCategory("level", l)}
                    className={chip(filter.level === l, true)}
                  >
                    {l ? TEMPLATE_LEVEL_LABELS[l] : "Mọi cấp bậc"}{" "}
                    <span className="font-mono text-xs tabular">{n}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {visible.length} / {items.length} mẫu
        </p>
      </section>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">Không có mẫu phù hợp với bộ lọc này.</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setFilter(EMPTY_FILTER);
              window.history.replaceState(null, "", window.location.pathname);
            }}
          >
            Xoá bộ lọc
          </Button>
        </div>
      ) : null}

      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {items.map((t) => (
          <li
            key={t.id}
            hidden={!matchesFilter(t, filter)}
            className="flex flex-col gap-3 rounded-2xl border bg-card p-4 [contain-intrinsic-size:auto_640px] [content-visibility:auto]"
          >
            <button
              type="button"
              onClick={() => setOpenId(t.id)}
              tabIndex={-1}
              aria-hidden="true"
              className="overflow-hidden rounded-xl border bg-white text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <CvFrame src={t.preview} fit="page" />
            </button>
            <div className="flex flex-col gap-1.5">
              <h2 className="font-semibold">{t.name}</h2>
              <TemplateBadges t={t} />
              {t.description ? <p className="line-clamp-2 text-xs text-muted-foreground">{t.description}</p> : null}
            </div>
            <div className="mt-auto flex flex-wrap gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setOpenId(t.id)}>
                <Icon icon={ViewIcon} /> Xem lớn<span className="sr-only"> mẫu {t.name}</span>
              </Button>
              <Button asChild variant="secondary">
                <Link prefetch={false} href={templateHref(t.id)}>
                  Dùng mẫu này<span className="sr-only"> {t.name}</span> <Icon icon={ArrowRight01Icon} />
                </Link>
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <ResponsiveDialog
        open={opened !== null}
        onOpenChange={(o) => {
          if (!o) setOpenId(null);
        }}
        title={opened?.name ?? "Xem mẫu CV"}
        description={opened?.description ?? "Xem trước bằng dữ liệu mẫu. Mẫu không dùng dữ liệu của bạn."}
        scrollBody
        className="sm:max-w-[min(48rem,calc(100%-2rem))]"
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
            <div className="overflow-hidden rounded-xl border bg-white">
              <CvFrame src={opened.preview} fit="width" focusable={false} title={`Bản xem trước mẫu ${opened.name}`} />
            </div>
            {opened.standardNote ? (
              <p className="rounded-2xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">{opened.standardNote}</p>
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
