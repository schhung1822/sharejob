"use client";

import * as React from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  TEMPLATE_CATEGORIES,
  TEMPLATE_CATEGORY_LABELS,
  TEMPLATE_LEVELS,
  TEMPLATE_LEVEL_LABELS,
  type TemplateCategory,
  type TemplateLevel,
} from "@/server/cv/types";
import { TemplateRowActions, TemplateThumb } from "./row-actions";

export type GridItem = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  category: TemplateCategory;
  level: TemplateLevel | null;
  region: string;
  atsFriendly: boolean;
  standardNote: string;
  meta: string;
  used: number;
  preview: string;
};

const chip = (on: boolean) =>
  cn(
    "inline-flex h-9 items-center gap-1.5 rounded-4xl border px-4 text-sm font-medium transition-colors",
    on ? "border-primary/40 bg-primary/10 text-primary" : "bg-card text-muted-foreground hover:text-foreground",
  );

/**
 * Lưới mẫu CV lọc ngay trên trình duyệt: đổi nhóm/cấp bậc không gọi máy chủ, ảnh xem trước đã tải được giữ nguyên
 * (thẻ bị lọc chỉ ẩn đi). URL vẫn cập nhật (?nhom=&cap=) để chia sẻ / tải lại giữ đúng bộ lọc.
 */
export function TemplatesGrid({
  items,
  initialGroup,
  initialLevel,
}: {
  items: GridItem[];
  initialGroup: TemplateCategory | null;
  initialLevel: TemplateLevel | null;
}) {
  const [group, setGroup] = React.useState<TemplateCategory | null>(initialGroup);
  const [level, setLevel] = React.useState<TemplateLevel | null>(initialLevel);

  const apply = (g: TemplateCategory | null, l: TemplateLevel | null) => {
    setGroup(g);
    setLevel(g === "level" ? l : null);
    const q = new URLSearchParams();
    if (g) q.set("nhom", g);
    if (g === "level" && l) q.set("cap", l);
    const qs = q.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };

  const show = (t: GridItem) => (!group || t.category === group) && (!level || t.level === level);
  const visibleCount = items.filter(show).length;

  return (
    <>
      <nav aria-label="Nhóm mẫu" className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[null, ...TEMPLATE_CATEGORIES].map((c) => {
            const n = c ? items.filter((t) => t.category === c).length : items.length;
            if (c && n === 0) return null;
            return (
              <button
                key={c ?? "all"}
                type="button"
                aria-pressed={group === c}
                onClick={() => apply(c, null)}
                className={chip(group === c)}
              >
                {c ? TEMPLATE_CATEGORY_LABELS[c] : "Tất cả"} <span className="font-mono text-xs tabular">{n}</span>
              </button>
            );
          })}
        </div>
        {group === "level" ? (
          <div className="flex flex-wrap gap-1.5" aria-label="Cấp bậc">
            {[null, ...TEMPLATE_LEVELS].map((l) => {
              const n = items.filter((t) => t.category === "level" && (!l || t.level === l)).length;
              return (
                <button
                  key={l ?? "all-levels"}
                  type="button"
                  aria-pressed={level === l}
                  onClick={() => apply("level", l)}
                  className={cn(chip(level === l), "h-8 px-3")}
                >
                  {l ? TEMPLATE_LEVEL_LABELS[l] : "Mọi cấp bậc"} <span className="font-mono text-xs tabular">{n}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </nav>
      {visibleCount === 0 ? (
        <p className="rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground">
          Không có mẫu trong nhóm này.
        </p>
      ) : null}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {items.map((t, i) => (
          <li
            key={t.id}
            hidden={!show(t)}
            className="flex flex-col gap-3 rounded-2xl border bg-card p-4 [contain-intrinsic-size:auto_720px] [content-visibility:auto]"
          >
            <Link
              prefetch={false}
              href={`/admin/mau-cv/${t.id}`}
              className="overflow-hidden rounded-xl border bg-white"
              aria-label={`Sửa mẫu ${t.name}`}
            >
              <TemplateThumb src={t.preview} />
            </Link>
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <Link
                  prefetch={false}
                  href={`/admin/mau-cv/${t.id}`}
                  className="truncate font-semibold hover:underline"
                >
                  {t.name}
                </Link>
                <span className="truncate font-mono text-xs text-muted-foreground">{t.slug}</span>
              </div>
              {t.isActive ? (
                <Badge className="bg-success/15 text-success-foreground">Đang bật</Badge>
              ) : (
                <Badge variant="secondary">Đang tắt</Badge>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              <Badge variant="outline">{TEMPLATE_CATEGORY_LABELS[t.category]}</Badge>
              {t.level ? <Badge variant="outline">{TEMPLATE_LEVEL_LABELS[t.level]}</Badge> : null}
              <Badge variant="outline" className="font-mono">
                {t.region}
              </Badge>
              {t.atsFriendly ? <Badge variant="secondary">ATS</Badge> : null}
            </div>
            <p className="line-clamp-2 text-sm text-muted-foreground">{t.description ?? "Không có mô tả"}</p>
            {t.standardNote ? <p className="line-clamp-2 text-xs text-muted-foreground">{t.standardNote}</p> : null}
            <p className="text-xs text-muted-foreground">{t.meta}</p>
            <TemplateRowActions
              id={t.id}
              name={t.name}
              isActive={t.isActive}
              first={i === 0}
              last={i === items.length - 1}
              used={t.used}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
