import { Skeleton } from "@/components/ui/skeleton";

/** Khung chờ trang duyệt nguồn: đầu trang + nút, cột trái 3 thẻ bản nháp, cột phải panel nguồn. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Đang tải">
      <div className="flex flex-wrap items-end justify-between gap-4 px-1">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-72 max-w-full" />
          <Skeleton className="h-4 w-96 max-w-full" />
          <Skeleton className="h-6 w-48" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-36 rounded-4xl" />
          <Skeleton className="h-10 w-40 rounded-4xl" />
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-3">
          <Skeleton className="h-12 w-full rounded-2xl xl:hidden" />
          <Skeleton className="h-5 w-32" />
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:px-5">
              <div className="flex items-center gap-3">
                <Skeleton className="size-9 rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              </div>
              <Skeleton className="h-20 w-full" />
              <div className="flex justify-end gap-2">
                <Skeleton className="h-8 w-24 rounded-4xl" />
                <Skeleton className="h-8 w-36 rounded-4xl" />
              </div>
            </div>
          ))}
        </div>
        <div className="hidden min-w-0 flex-[1_1_320px] flex-col gap-3 rounded-2xl border bg-card p-5 xl:flex">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
