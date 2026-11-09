import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Đang tải">
      <div className="flex flex-col gap-2 px-1">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="flex w-fit max-w-full gap-1 overflow-hidden rounded-4xl bg-muted p-1">
        {[16, 28, 20, 20, 32, 24, 34].map((w, i) => (
          <Skeleton key={i} className="h-8 rounded-4xl bg-background/60" style={{ width: `${w * 4}px` }} />
        ))}
      </div>
      <div className="flex flex-col gap-5 rounded-2xl border bg-card p-5 md:p-6">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
          ))}
        </div>
        <Skeleton className="h-10 w-36 rounded-4xl" />
      </div>
    </div>
  );
}
