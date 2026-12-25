import Image from "next/image";
import {
  ArrowUpRight01Icon,
  File01Icon,
  Idea01Icon,
  MapsLocation01Icon,
  Message01Icon,
  Money03Icon,
  Mortarboard02Icon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import { Icon, type IconType } from "@/components/icon";
import { NavLink } from "@/components/nav-link";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { handbookHref, type HandbookCoverIcon, type HandbookSummary } from "@/lib/handbook";
import { HANDBOOK_THUMB_WIDTH, articleImageThumb, parseArticleImage } from "@/lib/handbook-image";

const COVER_ICONS: Record<HandbookCoverIcon, IconType> = {
  cv: File01Icon,
  ats: Target02Icon,
  interview: Message01Icon,
  question: Idea01Icon,
  salary: Money03Icon,
  map: MapsLocation01Icon,
  graduate: Mortarboard02Icon,
};

const COVER_TONES = [
  "from-primary/25 via-primary/5 to-brand-blue/25 text-primary",
  "from-brand-blue/25 via-brand-blue/5 to-chart-4/20 text-brand-blue-foreground",
  "from-chart-4/25 via-chart-4/5 to-chart-5/20 text-chart-4",
  "from-warning/30 via-warning/5 to-chart-5/20 text-warning-foreground",
  "from-primary/25 via-warning/10 to-warning/25 text-primary",
  "from-brand-blue/25 via-primary/5 to-primary/25 text-brand-blue-foreground",
  "from-chart-5/25 via-chart-5/5 to-chart-4/20 text-chart-5",
];

/**
 * Ảnh bìa bài viết: ảnh của bài, chưa có ảnh thì vẽ bằng CSS (nền chuyển màu + biểu tượng).
 * Đặt trong phần tử có class `group` để có hiệu ứng phóng nhẹ khi rê chuột.
 */
export function ArticleCover({
  cover,
  className,
  iconSize = 44,
}: {
  cover: HandbookSummary["cover"];
  className?: string;
  iconSize?: number;
}) {
  // Ảnh tải lên đã nén và có sẵn hai cỡ ở máy chủ; ảnh của bản nháp chỉ quản trị viên mở được nên không qua bộ tối ưu ảnh
  const uploaded = cover.image ? parseArticleImage(cover.image) : null;
  if (cover.image && uploaded?.id) {
    return (
      <div className={cn("relative overflow-hidden bg-muted", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- xem ghi chú trên */}
        <img
          src={cover.image}
          srcSet={`${articleImageThumb(cover.image)} ${HANDBOOK_THUMB_WIDTH}w, ${cover.image} ${uploaded.width ?? 1920}w`}
          sizes="(min-width: 1024px) 50vw, 100vw"
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none"
        />
      </div>
    );
  }
  if (cover.image) {
    // Ảnh chỉ minh hoạ, tiêu đề bài nằm ngay cạnh nên để alt rỗng
    return (
      <div className={cn("relative overflow-hidden bg-muted", className)}>
        <Image
          src={cover.image}
          alt=""
          fill
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none"
        />
      </div>
    );
  }
  return (
    <div
      aria-hidden
      className={cn(
        "relative flex items-center justify-center overflow-hidden bg-linear-to-br",
        COVER_TONES[cover.tone % COVER_TONES.length],
        className,
      )}
    >
      <span className="absolute -top-10 -right-10 size-40 rounded-full bg-card/40" />
      <span className="absolute -bottom-14 -left-8 size-48 rounded-full bg-card/30" />
      <span className="relative flex items-center justify-center rounded-3xl bg-card/85 p-5 shadow-card-hover transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none">
        <Icon icon={COVER_ICONS[cover.icon]} size={iconSize} />
      </span>
    </div>
  );
}

/** Dòng "CHỦ ĐỀ · NGÀY · THỜI GIAN ĐỌC". */
export function ArticleMeta({ article, className }: { article: HandbookSummary; className?: string }) {
  return (
    <p
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase",
        className,
      )}
    >
      <span className="text-primary">{article.category.name}</span>
      <span aria-hidden>·</span>
      <time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time>
      <span aria-hidden>·</span>
      <span>{article.readingMinutes} phút đọc</span>
    </p>
  );
}

/** Nhãn viên thuốc kèm vòng tròn mũi tên - chỉ là phần hiển thị, bọc trong link/nút có class `group`. */
export function PillLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-3 rounded-4xl bg-foreground py-1.5 pr-1.5 pl-5 text-[15px] font-medium text-background transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none",
        className,
      )}
    >
      {children}
      <span className="flex size-9 items-center justify-center rounded-full bg-background text-foreground">
        <Icon
          icon={ArrowUpRight01Icon}
          size={18}
          className="transition-transform duration-300 group-hover:rotate-12 motion-reduce:transition-none"
        />
      </span>
    </span>
  );
}

/** Thẻ bài viết trong lưới. */
export function ArticleCard({ article, className }: { article: HandbookSummary; className?: string }) {
  return (
    <NavLink
      href={handbookHref(article)}
      className={cn(
        "group flex flex-col rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
    >
      <ArticleCover cover={article.cover} className="aspect-[16/10] rounded-2xl border" />
      <ArticleMeta article={article} className="mt-4" />
      <h3 className="mt-2.5 line-clamp-2 text-lg leading-snug font-semibold underline-offset-4 group-hover:underline">
        {article.title}
      </h3>
      <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{article.excerpt}</p>
      <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-semibold text-primary">
        Đọc bài viết <Icon icon={ArrowUpRight01Icon} />
      </span>
    </NavLink>
  );
}

/** Bài mới nhất, làm nổi bật ở đầu trang danh sách. */
export function FeaturedArticle({ article }: { article: HandbookSummary }) {
  return (
    <NavLink
      href={handbookHref(article)}
      className="group grid gap-5 rounded-3xl border bg-card p-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-4 md:grid-cols-[1.2fr_1fr] md:gap-8"
    >
      <ArticleCover cover={article.cover} iconSize={64} className="aspect-[16/10] rounded-2xl" />
      <div className="flex flex-col justify-center gap-4 px-2 pb-3 md:px-0 md:pr-6 md:pb-0">
        <div className="flex flex-wrap items-center gap-3">
          <span className="bg-brand-gradient rounded-4xl px-3 py-1 text-xs font-medium text-white">Nổi bật</span>
          <ArticleMeta article={article} />
        </div>
        <h2 className="text-2xl leading-tight font-semibold tracking-tight text-balance md:text-3xl">
          {article.title}
        </h2>
        <p className="line-clamp-3 text-[15px] text-muted-foreground">{article.excerpt}</p>
        <PillLabel className="mt-1">Đọc bài viết</PillLabel>
      </div>
    </NavLink>
  );
}
