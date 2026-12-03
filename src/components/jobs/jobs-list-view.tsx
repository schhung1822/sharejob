import Link from "next/link";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  FilterHorizontalIcon,
  Search01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { EmptyState, PageHeader } from "@/components/page";
import { JobCard, SampleDataNotice } from "@/components/jobs/job-card";
import { JobSearchForm } from "@/components/jobs/job-search-form";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  EXPERIENCE_BUCKETS,
  JOB_LEVELS,
  JOB_LEVEL_LABELS,
  JOB_SORTS,
  JOB_TYPES,
  JOB_TYPE_LABELS,
  SALARY_BUCKETS,
  describeJobFilters,
  jobsHref,
  type FieldOption,
  type JobCompany,
  type JobFilters,
  type JobSummary,
  type ProvinceOption,
} from "@/lib/jobboard";

type Facet = { key: keyof JobFilters; title: string; options: Array<{ value: string; label: string }> };

const FACETS: Facet[] = [
  { key: "salary", title: "Mức lương", options: SALARY_BUCKETS.map((b) => ({ value: b.key, label: b.label })) },
  {
    key: "experience",
    title: "Kinh nghiệm",
    options: EXPERIENCE_BUCKETS.map((b) => ({ value: b.key, label: b.label })),
  },
  { key: "level", title: "Cấp bậc", options: JOB_LEVELS.map((l) => ({ value: l, label: JOB_LEVEL_LABELS[l] })) },
  { key: "type", title: "Hình thức", options: JOB_TYPES.map((t) => ({ value: t, label: JOB_TYPE_LABELS[t] })) },
];

/** Nhóm bộ lọc dạng link: bấm để chọn, bấm lần nữa để bỏ - chia sẻ được URL, không cần JavaScript. */
function Facets({ filters }: { filters: JobFilters }) {
  return (
    <div className="flex flex-col gap-5">
      {FACETS.map((facet) => (
        <div key={facet.key} className="flex flex-col gap-1.5">
          <p className="px-2 text-sm font-semibold">{facet.title}</p>
          <ul className="flex flex-col">
            {facet.options.map((o) => {
              const active = filters[facet.key] === o.value;
              return (
                <li key={o.value}>
                  <Link
                    href={jobsHref(filters, { [facet.key]: active ? undefined : o.value })}
                    prefetch={false}
                    scroll={false}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50",
                      active ? "font-medium text-primary" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded-full border",
                        active ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card",
                      )}
                    >
                      {active ? <Icon icon={Tick02Icon} size={11} /> : null}
                    </span>
                    {o.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function pageList(page: number, pageCount: number): Array<number | "gap"> {
  const wanted = new Set([1, pageCount, page - 1, page, page + 1]);
  const pages = [...wanted].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  pages.forEach((p, i) => {
    if (i && p - pages[i - 1]! > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

/** Trang danh sách việc làm - chỉ hiển thị; bộ lọc nằm hết trên URL nên mọi điều khiển đều là link/form GET. */
export function JobsListView({
  filters,
  catalog,
  company,
  result,
  sample,
}: {
  filters: JobFilters;
  catalog: { provinces: ProvinceOption[]; fields: FieldOption[] };
  /** Công ty đang lọc (nếu có) */
  company: JobCompany | null;
  result: { items: JobSummary[]; total: number; page: number; pageCount: number };
  sample: boolean;
}) {
  const { province, field, title } = describeJobFilters(filters, catalog, company);

  const chips: Array<{ label: string; href: string }> = [];
  if (filters.q) chips.push({ label: `"${filters.q}"`, href: jobsHref(filters, { q: undefined }) });
  if (province) chips.push({ label: province.name, href: jobsHref(filters, { province: undefined }) });
  if (field) chips.push({ label: field.name, href: jobsHref(filters, { field: undefined }) });
  if (company) chips.push({ label: company.name, href: jobsHref(filters, { company: undefined }) });
  for (const facet of FACETS) {
    const option = facet.options.find((o) => o.value === filters[facet.key]);
    if (option) chips.push({ label: option.label, href: jobsHref(filters, { [facet.key]: undefined }) });
  }
  const facetCount = FACETS.filter((f) => filters[f.key]).length;
  const sort = filters.sort ?? JOB_SORTS[0].key;

  return (
    <div className="mx-auto flex w-full max-w-page flex-col gap-5 px-3 pt-5 md:px-4 md:pt-8">
      <PageHeader
        title={title}
        description={
          result.total
            ? `${formatNumber(result.total)} việc làm đang tuyển phù hợp với lựa chọn của bạn.`
            : "Chưa có việc làm nào khớp với lựa chọn của bạn."
        }
      />
      <JobSearchForm
        provinces={catalog.provinces}
        fields={catalog.fields}
        defaults={filters}
        keep={filters}
        className="bg-card"
        key={`${filters.q ?? ""}|${filters.province ?? ""}|${filters.field ?? ""}`}
      />
      {sample ? <SampleDataNotice /> : null}

      <div className="grid items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside aria-label="Bộ lọc" className="lg:sticky lg:top-24">
          <details className="group rounded-2xl border bg-card lg:hidden">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
              <Icon icon={FilterHorizontalIcon} /> Bộ lọc
              {facetCount ? (
                <span className="tabular rounded-4xl bg-primary px-1.5 text-xs text-primary-foreground">
                  {facetCount}
                </span>
              ) : null}
              <span className="ml-auto text-xs font-normal text-muted-foreground group-open:hidden">Mở</span>
              <span className="ml-auto hidden text-xs font-normal text-muted-foreground group-open:inline">Đóng</span>
            </summary>
            <div className="border-t p-3">
              <Facets filters={filters} />
            </div>
          </details>
          <div className="hidden rounded-2xl border bg-card p-3 lg:block">
            <Facets filters={filters} />
          </div>
        </aside>

        <section aria-labelledby="ket-qua" className="flex min-w-0 flex-col gap-3">
          <h2 id="ket-qua" className="sr-only">
            Kết quả tìm việc
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {chips.map((chip) => (
              <Link
                key={chip.href + chip.label}
                href={chip.href}
                prefetch={false}
                scroll={false}
                aria-label={`Bỏ lọc ${chip.label}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-4xl border bg-card pr-2 pl-3 text-sm outline-none hover:border-primary/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {chip.label} <Icon icon={Cancel01Icon} size={13} className="text-muted-foreground" />
              </Link>
            ))}
            {chips.length > 1 ? (
              <Link href="/viec-lam" prefetch={false} className="px-1 text-sm font-medium text-primary hover:underline">
                Bỏ hết bộ lọc
              </Link>
            ) : null}
            <div
              role="group"
              aria-label="Sắp xếp"
              className="ml-auto inline-flex h-9 items-center rounded-4xl bg-muted p-[3px] text-sm font-medium"
            >
              {JOB_SORTS.map((s) => (
                <Link
                  key={s.key}
                  href={jobsHref(filters, { sort: s.key })}
                  prefetch={false}
                  scroll={false}
                  aria-current={sort === s.key ? "true" : undefined}
                  className={cn(
                    "inline-flex h-full items-center rounded-4xl px-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    sort === s.key
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {s.label}
                </Link>
              ))}
            </div>
          </div>

          {result.items.length ? (
            <ul className="reveal-grid flex flex-col gap-3">
              {result.items.map((job) => (
                <li key={job.id}>
                  <JobCard job={job} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-2xl border bg-card">
              <EmptyState
                icon={Search01Icon}
                title="Không tìm thấy việc làm phù hợp"
                description="Bạn thử bỏ bớt bộ lọc, đổi từ khoá hoặc chọn tỉnh/thành khác nhé."
                action={
                  <Button asChild size="lg">
                    <Link href="/viec-lam">Bỏ hết bộ lọc</Link>
                  </Button>
                }
              />
            </div>
          )}

          {result.pageCount > 1 ? (
            <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
              {result.page > 1 ? (
                <Button asChild variant="outline" size="icon" aria-label="Trang trước">
                  <Link href={jobsHref(filters, { page: result.page - 1 })} prefetch={false}>
                    <Icon icon={ArrowLeft01Icon} />
                  </Link>
                </Button>
              ) : null}
              {pageList(result.page, result.pageCount).map((p, i) =>
                p === "gap" ? (
                  <span key={`gap-${i}`} aria-hidden className="px-1 text-muted-foreground">
                    ...
                  </span>
                ) : (
                  <Button
                    key={p}
                    asChild
                    variant={p === result.page ? "default" : "outline"}
                    size="icon"
                    className="tabular"
                  >
                    <Link
                      href={jobsHref(filters, { page: p })}
                      prefetch={false}
                      aria-label={`Trang ${p}`}
                      aria-current={p === result.page ? "page" : undefined}
                    >
                      {p}
                    </Link>
                  </Button>
                ),
              )}
              {result.page < result.pageCount ? (
                <Button asChild variant="outline" size="icon" aria-label="Trang sau">
                  <Link href={jobsHref(filters, { page: result.page + 1 })} prefetch={false}>
                    <Icon icon={ArrowRight01Icon} />
                  </Link>
                </Button>
              ) : null}
            </nav>
          ) : null}
        </section>
      </div>
    </div>
  );
}
