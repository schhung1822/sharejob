import { Skeleton } from "@/components/ui/skeleton";

/** Khung chờ đúng hình trang: tiêu đề, ô tìm, hàng chip lọc và lưới thẻ có ảnh tỉ lệ giấy A4. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Đang tải">
      <div className="flex flex-col gap-2 px-1">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-10 w-full max-w-md rounded-xl" />
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-24 rounded-4xl" />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
            <Skeleton className="aspect-[794/1123] w-full rounded-xl" />
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-8 w-full rounded-4xl" />
          </div>
        ))}
      </div>
    </div>
  );
}
