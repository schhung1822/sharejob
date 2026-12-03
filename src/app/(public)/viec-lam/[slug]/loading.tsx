import { Skeleton } from "@/components/ui/skeleton";
import { NoticeSkeleton } from "@/components/jobs/skeletons";

export default function Loading() {
  return (
    <div
      className="mx-auto flex w-full max-w-page flex-col gap-5 px-3 pt-5 md:px-4 md:pt-8"
      aria-busy="true"
      aria-label="Đang tải việc làm"
    >
      <Skeleton className="h-5 w-72 max-w-full" />
      <NoticeSkeleton />
      {/* Khối đầu: thông tin chính xếp 1 cột trên điện thoại, 2 cột ở tablet, 4 cột ở desktop */}
      <Skeleton className="h-[33rem] rounded-3xl sm:h-[21rem] lg:h-[17.5rem]" />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-5">
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
        </div>
        <div className="flex flex-col gap-5">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-60 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
