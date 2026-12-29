import Form from "next/form";
import Link from "next/link";
import { Search01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { SEARCH_MAX } from "@/lib/search";
import { SearchInput } from "./search-input";

/**
 * Ô tìm của các danh sách phân trang ở máy chủ: từ khoá nằm trên URL (`?q=`). Chỉ dùng cho tên công ty / tên tin -
 * tìm theo tên người thì dùng `ListFilter` (lọc trên trình duyệt, không đưa dữ liệu cá nhân lên URL).
 */
export function SearchForm({
  action,
  query,
  label,
  params = {},
}: {
  action: string;
  query: string;
  label: string;
  /** Tham số giữ nguyên khi tìm và khi xoá tìm kiếm, vd trạng thái đang xem */
  params?: Record<string, string | undefined>;
}) {
  const kept = Object.entries(params).filter((e): e is [string, string] => Boolean(e[1]));
  const clear = new URLSearchParams(kept).toString();
  return (
    <Form action={action} role="search" className="flex flex-wrap items-center gap-2">
      {kept.map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="relative min-w-52 flex-1 sm:max-w-sm">
        <Icon
          icon={Search01Icon}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
        />
        <SearchInput
          query={query}
          type="search"
          name="q"
          maxLength={SEARCH_MAX}
          aria-label={label}
          placeholder={label}
          className="bg-card pl-9"
        />
      </div>
      <Button type="submit" variant="outline" size="lg">
        Tìm
      </Button>
      {query ? (
        <Button asChild variant="ghost" size="lg">
          <Link href={clear ? `${action}?${clear}` : action}>Xoá tìm kiếm</Link>
        </Button>
      ) : null}
    </Form>
  );
}
