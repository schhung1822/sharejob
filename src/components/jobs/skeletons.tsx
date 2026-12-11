import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Khung tìm việc - cùng lưới container query với JobSearchForm để không nhảy bố cục khi dữ liệu về. */
export function JobSearchFormSkeleton({ className }: { className?: string }) {
  return (
    <div className="@container">
      <div
        className={cn(
          "grid gap-2 rounded-3xl border bg-card p-2 @md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] @4xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]",
          className,
        )}
      >
        <Skeleton className="h-10 @md:col-span-3 @4xl:col-span-1" />
        <Skeleton className="h-10 rounded-4xl" />
        <Skeleton className="h-10 rounded-4xl" />
        <Skeleton className="h-10 rounded-4xl @md:w-28" />
      </div>
    </div>
  );
}

export function JobCardSkeleton() {
  return (
    <div className="flex gap-3 rounded-2xl border bg-card p-4">
      <Skeleton className="size-12 shrink-0 rounded-2xl" />
      <div className="flex flex-1 flex-col gap-2.5">
        <Skeleton className="h-5 w-3/5" />
        <Skeleton className="h-4 w-2/5" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-5 w-1/2" />
      </div>
    </div>
  );
}

/** Ghi chú "dữ liệu minh hoạ" - luôn hiện khi trang chạy bằng dữ liệu minh hoạ. */
export function NoticeSkeleton() {
  return <Skeleton className="h-[5.375rem] rounded-2xl sm:h-[2.875rem]" />;
}

export function HomeSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Đang tải trang chủ" className="flex flex-col gap-16 md:gap-24">
      <div className="mx-auto grid w-full max-w-page items-center gap-12 px-4 pt-8 md:px-6 md:pt-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Skeleton className="h-7 w-64 max-w-full rounded-4xl" />
          <Skeleton className="h-12 w-full md:h-16" />
          <Skeleton className="h-12 w-3/4 md:h-16" />
          <Skeleton className="h-12 w-full max-w-xl" />
          <JobSearchFormSkeleton />
        </div>
        <Skeleton className="mx-auto hidden h-[26rem] w-full max-w-md rounded-3xl sm:block" />
      </div>
      <div className="mx-auto flex w-full max-w-page flex-col gap-8 px-3 md:px-4">
        <Skeleton className="h-10 w-72 max-w-full" />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <JobCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
