import Link from "next/link";
import { Search01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { NativeSelect } from "@/components/jobs/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import {
  COMMISSION_STEPS,
  DEADLINE_STEPS,
  followQuery,
  hasFollowable,
  isFiltering,
  MARKET_PARAMS,
  MARKET_SORTS,
  SALARY_STEPS,
  type MarketFilter,
} from "@/lib/headhunt-filter";

type Option = { slug: string; name: string };

/** Bộ lọc chợ việc của cộng tác viên. Form GET: bộ lọc nằm trên URL, dùng được khi chưa tải JavaScript. */
export function MarketFilterForm({
  base,
  tab,
  filter,
  fields,
  provinces,
  shown,
  total,
  followHref,
}: {
  base: string;
  /** Giữ mục đang xem (`?xem=`) khi lọc */
  tab?: string;
  filter: MarketFilter;
  fields: readonly Option[];
  provinces: readonly Option[];
  shown: number;
  total: number;
  /** Trang Theo dõi việc (khi tính năng đang mở): hiện link "Theo dõi bộ lọc này" điền sẵn tiêu chí đang lọc */
  followHref?: string;
}) {
  const filtering = isFiltering(filter);
  return (
    <section aria-label="Lọc việc" className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
      <form
        // Đổi bộ lọc bằng liên kết (Bỏ lọc) thì dựng lại form để các ô về đúng giá trị
        key={JSON.stringify(filter)}
        method="get"
        action={base}
        className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:items-end"
      >
        {tab ? <input type="hidden" name="xem" value={tab} /> : null}
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium max-lg:col-span-2 lg:col-span-2">
          Tên việc, công ty
          <Input
            name={MARKET_PARAMS.q}
            type="search"
            defaultValue={filter.q}
            maxLength={80}
            placeholder="Ví dụ: kế toán"
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium max-[400px]:col-span-2">
          Ngành
          <NativeSelect name={MARKET_PARAMS.field} defaultValue={filter.field}>
            <option value="">Tất cả ngành</option>
            {fields.map((f) => (
              <option key={f.slug} value={f.slug}>
                {f.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium max-[400px]:col-span-2">
          Nơi làm việc
          <NativeSelect name={MARKET_PARAMS.province} defaultValue={filter.province}>
            <option value="">Tất cả nơi</option>
            {provinces.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium max-[400px]:col-span-2">
          Hoa hồng
          <NativeSelect name={MARKET_PARAMS.minCommission} defaultValue={filter.minCommission || ""}>
            <option value="">Mọi mức</option>
            {COMMISSION_STEPS.map((v) => (
              <option key={v} value={v}>
                Từ {formatNumber(v)} triệu
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium max-[400px]:col-span-2">
          Lương
          <NativeSelect name={MARKET_PARAMS.minSalary} defaultValue={filter.minSalary || ""}>
            <option value="">Mọi mức</option>
            {SALARY_STEPS.map((v) => (
              <option key={v} value={v}>
                Từ {formatNumber(v)} triệu/tháng
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium max-[400px]:col-span-2">
          Hạn nộp
          <NativeSelect name={MARKET_PARAMS.deadlineDays} defaultValue={filter.deadlineDays || ""}>
            <option value="">Mọi hạn</option>
            {DEADLINE_STEPS.map((v) => (
              <option key={v} value={v}>
                Trong {formatNumber(v)} ngày
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium max-[400px]:col-span-2">
          Sắp xếp
          <NativeSelect name={MARKET_PARAMS.sort} defaultValue={filter.sort}>
            {MARKET_SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </NativeSelect>
        </label>
        <Button type="submit" variant="outline" size="lg" className="col-span-2 lg:col-span-4 lg:justify-self-end">
          <Icon icon={Search01Icon} /> Lọc
        </Button>
      </form>
      {filtering ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <p role="status">
            {formatNumber(shown)}/{formatNumber(total)} việc khớp bộ lọc
          </p>
          <Link
            href={tab ? `${base}?xem=${tab}` : base}
            prefetch={false}
            className="inline-flex min-h-10 items-center font-medium text-primary underline underline-offset-4"
          >
            Bỏ lọc
          </Link>
          {followHref && hasFollowable(filter) ? (
            <Link
              href={`${followHref}?${followQuery(filter)}`}
              prefetch={false}
              className="inline-flex min-h-10 items-center font-medium text-primary underline underline-offset-4"
            >
              Theo dõi ngành, nơi làm việc và mức này
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
