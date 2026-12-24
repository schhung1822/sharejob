import * as React from "react";
import Link from "next/link";
import type { IconSvgElement } from "@hugeicons/react";
import { Alert02Icon, InboxIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

/**
 * Đầu trang: tiêu đề + 1 câu mô tả + đúng 1 nút chính (brand).
 * Hành động phụ truyền vào `more` (thường là <MoreMenu/>).
 */
export function PageHeader({
  title,
  description,
  action,
  more,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  more?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 px-1 pt-1">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-balance break-words md:text-[28px]">{title}</h1>
        {description ? <p className="text-[15px] text-muted-foreground">{description}</p> : null}
        {children}
      </div>
      {action || more ? (
        <div className="flex flex-wrap items-center gap-2">
          {more}
          {action}
        </div>
      ) : null}
    </div>
  );
}

/** Nút chính dạng link. */
export function PrimaryLink({
  href,
  icon,
  children,
}: {
  href: string;
  icon?: IconSvgElement;
  children: React.ReactNode;
}) {
  return (
    <Button asChild variant="brand" size="lg">
      <Link href={href}>
        {icon ? <Icon icon={icon} /> : null}
        {children}
      </Link>
    </Button>
  );
}

export function EmptyState({
  icon = InboxIcon,
  title,
  description,
  action,
  className,
}: {
  icon?: IconSvgElement;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 px-6 py-14 text-center", className)}>
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon icon={icon} size={22} />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <p className="font-semibold">{title}</p>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function ErrorState({
  title = "Không tải được dữ liệu",
  description,
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center" role="alert">
      <span className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <Icon icon={Alert02Icon} size={22} />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-muted-foreground">{description ?? "Bạn kiểm tra kết nối rồi thử lại nhé."}</p>
      </div>
      {action}
    </div>
  );
}

/** Thẻ KPI - bề mặt kính. */
export function KpiCard({
  label,
  value,
  hint,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "default" | "success" | "warning" | "danger";
  className?: string;
}) {
  return (
    <div
      className={cn("glass flex min-w-0 flex-col gap-1 rounded-3xl px-4 py-3.5 md:gap-1.5 md:px-5 md:py-4", className)}
    >
      <span className="truncate text-xs font-semibold text-muted-foreground md:text-[13px]">{label}</span>
      {/* Số tiền dài phải đọc được trọn vẹn trên điện thoại: xuống dòng, không cắt */}
      <span className="font-mono text-lg leading-tight font-semibold wrap-anywhere tabular sm:text-xl md:text-[26px]">
        {value}
      </span>
      {hint ? (
        <span
          className={cn(
            "text-[13px]",
            tone === "success" && "text-success-foreground",
            tone === "warning" && "text-warning-foreground",
            tone === "danger" && "text-destructive",
            tone === "default" && "text-muted-foreground",
          )}
        >
          {hint}
        </span>
      ) : null}
    </div>
  );
}

export function KpiGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">{children}</div>;
}

/** Card đặc cho bảng/form. */
export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("rounded-2xl border bg-card text-card-foreground", className)}>
      {title || actions ? (
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 md:px-6">
          <div className="flex min-w-0 flex-col gap-1">
            {title ? <h2 className="text-base font-semibold">{title}</h2> : null}
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className={cn("p-5 md:p-6", bodyClassName)}>{children}</div>
    </section>
  );
}

export function PageSkeleton({
  rows = 6,
  stats = true,
}: {
  rows?: number;
  /** Trang có hàng thẻ số liệu */ stats?: boolean;
}) {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Đang tải">
      <div className="flex flex-col gap-2 px-1">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      {stats ? (
        <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-3xl" />
          ))}
        </div>
      ) : null}
      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-6">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    </div>
  );
}

export function StatusDot({ tone }: { tone: "success" | "warning" | "danger" | "muted" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        tone === "success" && "bg-success",
        tone === "warning" && "bg-warning",
        tone === "danger" && "bg-destructive",
        tone === "muted" && "bg-muted-foreground/40",
      )}
    />
  );
}
