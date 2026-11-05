import Link from "next/link";
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format";
import { TAG_COLOR_CLASSES, type TagColor } from "@/server/admin/constants";

export type Tone = "neutral" | "success" | "warning" | "danger" | "brand" | "info";

const TONES: Record<Tone, string> = {
  neutral: "bg-muted text-foreground/75",
  success: "bg-success/15 text-success-foreground",
  warning: "bg-warning/20 text-warning-foreground",
  danger: "bg-destructive/12 text-destructive",
  brand: "bg-primary/10 text-primary",
  info: "bg-blue-500/12 text-blue-700 dark:text-blue-300",
};

export function ToneBadge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-4xl px-2.5 text-xs font-semibold whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function TagChip({ name, color }: { name: string; color: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-4xl px-2.5 text-xs font-semibold whitespace-nowrap",
        TAG_COLOR_CLASSES[(color as TagColor) in TAG_COLOR_CLASSES ? (color as TagColor) : "neutral"],
      )}
    >
      {name}
    </span>
  );
}

/** Phân trang dạng link (giữ nguyên các tham số khác). */
export function Pagination({
  page,
  pageSize,
  total,
  basePath,
  params,
}: {
  page: number;
  pageSize: number;
  total: number;
  basePath: string;
  params: Record<string, string | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== "page") sp.set(k, v);
    if (p > 1) sp.set("page", String(p));
    const q = sp.toString();
    return q ? `${basePath}?${q}` : basePath;
  };
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-sm text-muted-foreground">
      <span className="tabular">
        Hiển thị {formatNumber(from)}-{formatNumber(to)} / {formatNumber(total)}
      </span>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Button asChild variant="outline" size="sm">
            <Link href={href(page - 1)}>
              <Icon icon={ArrowLeft01Icon} /> Trước
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            <Icon icon={ArrowLeft01Icon} /> Trước
          </Button>
        )}
        <span className="tabular">
          Trang {page}/{pages}
        </span>
        {page < pages ? (
          <Button asChild variant="outline" size="sm">
            <Link href={href(page + 1)}>
              Sau <Icon icon={ArrowRight01Icon} />
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Sau <Icon icon={ArrowRight01Icon} />
          </Button>
        )}
      </div>
    </div>
  );
}

export function parsePage(v: string | undefined) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

/** Hàng thông tin dạng nhãn - giá trị. */
export function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[160px_1fr] sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{children ?? "-"}</dd>
    </div>
  );
}

export function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="-mx-5 overflow-x-auto px-5 md:-mx-6 md:px-6">{children}</div>;
}
