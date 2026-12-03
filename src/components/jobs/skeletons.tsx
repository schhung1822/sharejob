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
    <div aria-busy="true" aria-label="Đang tải trang chủ">
      <div className="bg-brand-gradient">
        <div className="mx-auto flex max-w-page flex-col items-center gap-4 px-4 pt-9 pb-28 md:gap-5 md:pt-14 md:pb-36">
          <Skeleton className="h-7 w-64 max-w-full rounded-4xl bg-white/20" />
          <Skeleton className="h-10 w-[34rem] max-w-full bg-white/20 md:h-12" />
          <Skeleton className="h-6 w-[30rem] max-w-full bg-white/20" />
          <div className="w-full max-w-4xl">
            <JobSearchFormSkeleton className="border-transparent" />
          </div>
        </div>
      </div>
      <div className="relative z-10 mx-auto -mt-20 grid w-full max-w-page grid-cols-[minmax(0,1fr)] gap-4 px-3 md:-mt-24 md:px-4 xl:grid-cols-[18rem_minmax(0,1fr)]">
        <Skeleton className="hidden h-[36rem] rounded-3xl bg-card xl:block" />
        <div className="flex flex-col overflow-hidden rounded-3xl border bg-card">
          <div className="flex items-center gap-4 border-b px-4 py-3">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-9 w-56 rounded-4xl" />
          </div>
          <div className="grid lg:h-[32rem] lg:grid-cols-[minmax(0,1fr)_22rem]">
            <Skeleton className="h-[22rem] rounded-none sm:h-[26rem] lg:h-auto" />
            <div className="flex flex-col gap-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-page flex-col gap-5 px-3 pt-12 md:px-4">
        <Skeleton className="h-8 w-56" />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <JobCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
