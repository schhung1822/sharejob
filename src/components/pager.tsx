"use client";

import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import * as React from "react";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import type { Page } from "@/lib/paginate";

/** Nút sang trang của danh sách chia trang ở trình duyệt; một trang thì không hiện gì. */
export function Pager({
  view,
  onChange,
  targetRef,
}: {
  view: Pick<Page<unknown>, "page" | "pages" | "from" | "to" | "total">;
  onChange: (page: number) => void;
  /** Đầu danh sách, có `tabIndex={-1}`: sang trang thì cuộn và đưa con trỏ về đó */
  targetRef: React.RefObject<HTMLElement | null>;
}) {
  if (view.pages <= 1) return null;
  const go = (page: number) => {
    onChange(page);
    // Sang trang khác thì đọc từ đầu danh sách, không đứng ở cuối trang cũ; nút vừa bấm có thể bị khoá nên chuyển con trỏ
    targetRef.current?.focus({ preventScroll: true });
    targetRef.current?.scrollIntoView({ block: "start" });
  };
  return (
    <nav aria-label="Chuyển trang" className="flex flex-wrap items-center justify-between gap-3 px-1">
      <p role="status" className="text-sm text-muted-foreground tabular">
        {formatNumber(view.from)}-{formatNumber(view.to)} trên {formatNumber(view.total)}
      </p>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="lg" disabled={view.page === 0} onClick={() => go(view.page - 1)}>
          <Icon icon={ArrowLeft01Icon} /> Trang trước
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={view.page >= view.pages - 1}
          onClick={() => go(view.page + 1)}
        >
          Trang sau <Icon icon={ArrowRight01Icon} />
        </Button>
      </div>
    </nav>
  );
}
