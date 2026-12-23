import { Skeleton } from "@/components/ui/skeleton";

/** Khung chờ đúng hình trang: tiêu đề, thanh lọc (ô tìm + chip) và lưới thẻ có ảnh tỉ lệ giấy A4. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Đang tải">
      <div className="flex flex-col gap-2 px-1">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-3 sm:p-4">
        <Skeleton className="h-10 w-full rounded-xl sm:max-w-sm" />
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-24 rounded-4xl" />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4 2xl:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="flex flex-col overflow-hidden rounded-2xl border bg-card">
            <div className="bg-muted/50 px-3 pt-3 sm:px-4 sm:pt-4">
              <Skeleton className="aspect-[794/1123] w-full rounded-t-lg rounded-b-none" />
            </div>
            <div className="flex flex-col gap-2 border-t p-3">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-8 w-full rounded-4xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
