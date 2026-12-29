"use client";

import * as React from "react";
import { Search01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Pager } from "@/components/pager";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { paginate } from "@/lib/paginate";
import { matchesSearch, SEARCH_MAX } from "@/lib/search";

const PAGE_SIZE = 25;

/** Thứ tự (trong `texts`) của các mục đang được hiện. */
const ShownContext = React.createContext<ReadonlySet<number>>(new Set());

/**
 * Lọc và chia trang ngay trên trình duyệt một danh sách đã tải: từ khoá không lên URL và không gửi về máy chủ, nên dùng
 * được cho tên người và email. `texts` là chữ tìm được của từng mục, chỉ gồm những gì người xem đang thấy trên trang.
 */
export function ListFilter({
  label,
  texts,
  limit = 200,
  oldestFirst = false,
  children,
}: {
  label: string;
  texts: string[];
  /** Số mục tối đa máy chủ tải về; chạm mức này thì báo là còn mục chưa hiện */
  limit?: number;
  /** Máy chủ tải mục cũ nhất trước (hàng chờ): chạm mức thì mục mới gửi mới là phần chưa hiện */
  oldestFirst?: boolean;
  children: React.ReactNode;
}) {
  const [query, setQuery] = React.useState("");
  const [page, setPage] = React.useState(0);
  const topRef = React.useRef<HTMLDivElement>(null);
  const searching = query.trim().length > 0;
  const matched = texts.flatMap((text, i) => (matchesSearch(query, text) ? [i] : []));
  const view = paginate(matched, page, PAGE_SIZE);
  return (
    <ShownContext.Provider value={new Set(view.items)}>
      <div
        ref={topRef}
        tabIndex={-1}
        role="group"
        aria-label="Đầu danh sách"
        className="flex scroll-mt-24 flex-wrap items-center gap-3 outline-none"
      >
        <div className="relative min-w-52 flex-1 sm:max-w-sm">
          <Icon
            icon={Search01Icon}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label={label}
            placeholder={label}
            maxLength={SEARCH_MAX}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            className="bg-card pl-9"
          />
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {searching ? `Khớp ${formatNumber(matched.length)} / ${formatNumber(texts.length)}` : ""}
        </p>
      </div>
      {texts.length >= limit ? (
        <p role="note" className="px-1 text-sm text-muted-foreground">
          Chỉ tải {formatNumber(limit)} mục {oldestFirst ? "chờ lâu nhất. Mục gửi sau" : "mới nhất. Mục cũ hơn"} chưa
          hiện và ô tìm không thấy chúng.
        </p>
      ) : null}
      {searching && !matched.length ? (
        <p className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          Không có mục nào khớp.
        </p>
      ) : null}
      {children}
      <Pager view={view} onChange={setPage} targetRef={topRef} />
    </ShownContext.Provider>
  );
}

/** Một mục của danh sách: `index` là thứ tự của nó trong `texts`. */
export function ListFilterItem({ index, children }: { index: number; children: React.ReactNode }) {
  return React.useContext(ShownContext).has(index) ? children : null;
}
