import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Đang tải">
      <div className="flex flex-wrap items-end justify-between gap-4 px-1 pt-1">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-24 rounded-4xl" />
          <Skeleton className="h-10 w-36 rounded-4xl" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className={i === 4 ? "col-span-2 h-24 rounded-3xl lg:col-span-1" : "h-24 rounded-3xl"} />
        ))}
      </div>
      <div className="flex w-fit max-w-full gap-1 overflow-hidden rounded-4xl bg-muted p-1">
        {[44, 16, 20, 18, 24].map((w, i) => (
          <Skeleton key={i} className="h-8 rounded-4xl bg-background/60" style={{ width: `${w * 4}px` }} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-4">
        <Skeleton className="h-10 min-w-0 flex-1 basis-64 rounded-xl" />
        <Skeleton className="h-10 w-full rounded-4xl sm:w-56" />
        <Skeleton className="h-10 w-full rounded-4xl sm:w-44" />
      </div>
      <div className="overflow-hidden rounded-2xl border bg-card">
        <Skeleton className="h-10 w-full rounded-none" />
        <div className="flex flex-col divide-y">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-3">
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-56 max-w-full" />
                <Skeleton className="h-3 w-32" />
              </div>
              <Skeleton className="hidden h-4 w-28 lg:block" />
              <Skeleton className="hidden h-6 w-20 rounded-4xl lg:block" />
              <Skeleton className="h-6 w-24 rounded-4xl" />
              <Skeleton className="size-8 rounded-4xl" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
