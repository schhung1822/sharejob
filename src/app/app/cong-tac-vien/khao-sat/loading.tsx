import { Skeleton } from "@/components/ui/skeleton";

/** Khung chờ cùng bề ngang với cột khảo sát (`SurveyPage`), để nội dung không nhảy từ tràn ngang về giữa trang. */
export default function Loading() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5" aria-busy="true" aria-label="Đang tải">
      <div className="flex flex-col gap-2 px-1">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-28 rounded-2xl" />
      <div className="flex flex-col gap-5 rounded-2xl border bg-card p-5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-2.5">
            <Skeleton className="h-5 w-2/3" />
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-9 w-28 rounded-4xl" />
              <Skeleton className="h-9 w-36 rounded-4xl" />
              <Skeleton className="h-9 w-24 rounded-4xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
