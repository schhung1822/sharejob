import { Skeleton } from "@/components/ui/skeleton";
import { JobCardSkeleton, JobSearchFormSkeleton, NoticeSkeleton } from "@/components/jobs/skeletons";

export default function Loading() {
  return (
    <div
      className="mx-auto flex w-full max-w-page flex-col gap-5 px-3 pt-5 md:px-4 md:pt-8"
      aria-busy="true"
      aria-label="Đang tải việc làm"
    >
      <div className="flex flex-col gap-2 px-1">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <JobSearchFormSkeleton />
      <NoticeSkeleton />
      <div className="grid items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
        {/* Điện thoại: thanh "Bộ lọc" thu gọn; desktop: cột bộ lọc đầy đủ */}
        <Skeleton className="h-[2.875rem] rounded-2xl lg:h-[54rem]" />
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-8 w-28 rounded-4xl" />
            <Skeleton className="h-9 w-48 rounded-4xl" />
          </div>
          {Array.from({ length: 6 }).map((_, i) => (
            <JobCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
