import { Skeleton } from "@/components/ui/skeleton";

/** Skeleton cho trang soạn tiêu chí / bố cục: đầu trang + các panel trường. */
export function EditorSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Đang tải">
      <div className="flex flex-wrap items-end justify-between gap-4 px-1 pt-1">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-96 max-w-full" />
          <Skeleton className="h-6 w-40 rounded-4xl" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-32 rounded-4xl" />
          <Skeleton className="h-10 w-40 rounded-4xl" />
        </div>
      </div>
      {[4, 3, 6].map((fields, p) => (
        <div key={p} className="flex flex-col gap-5 rounded-2xl border bg-card p-5 md:p-6">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Array.from({ length: fields }).map((_, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-10 w-full rounded-xl" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
