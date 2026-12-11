import { Skeleton } from "@/components/ui/skeleton";

/** Khung chờ khớp bố cục trang bản đồ: cột bộ lọc + danh sách bên trái, bản đồ bên phải. */
export default function JobMapLoading() {
  return (
    <div
      role="status"
      className="grid border-b bg-card lg:h-[calc(100svh-4.75rem)] lg:min-h-[44rem] lg:grid-cols-[26.5rem_minmax(0,1fr)]"
    >
      <span className="sr-only">Đang tải bản đồ việc làm</span>
      <div className="flex flex-col gap-3 p-4 lg:border-r">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-64" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <div className="hidden grid-cols-2 gap-2 lg:grid">
          <Skeleton className="col-span-2 h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="hidden h-12 lg:block" />
        ))}
      </div>
      <Skeleton className="h-[66svh] min-h-[24rem] rounded-none lg:h-auto" />
    </div>
  );
}
