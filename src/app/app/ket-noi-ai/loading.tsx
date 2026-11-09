import { Skeleton } from "@/components/ui/skeleton";

/** Khung chờ khớp bố cục trang Kết nối AI: đầu trang · cột trái (3 bước + hướng dẫn) · cột phải (2 panel ngắn). */
export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Đang tải">
      <div className="flex flex-wrap items-end justify-between gap-4 px-1 pt-1">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-[28rem] max-w-full" />
        </div>
        <Skeleton className="h-10 w-48 rounded-4xl" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-6 rounded-2xl border bg-card p-5 md:p-6">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-80 max-w-full" />
            </div>
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex gap-4">
                <Skeleton className="size-8 shrink-0 rounded-full" />
                <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-4 w-72 max-w-full" />
                  <Skeleton className="h-10 w-full rounded-xl" />
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5 md:p-6">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-9 w-96 max-w-full rounded-4xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-4 rounded-2xl border bg-card p-5 md:p-6">
              <Skeleton className="h-5 w-48" />
              {Array.from({ length: 3 }).map((__, j) => (
                <div key={j} className="flex items-center gap-3">
                  <Skeleton className="size-8 shrink-0 rounded-full" />
                  <Skeleton className="h-4 flex-1" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
