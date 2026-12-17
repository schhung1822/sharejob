import { Skeleton } from "@/components/ui/skeleton";

export default function SavedJobsLoading() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Đang tải việc đã lưu">
      <Skeleton className="h-16 w-full max-w-md rounded-2xl" />
      <div className="overflow-hidden rounded-2xl border bg-card">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 border-b p-4 last:border-b-0">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="ml-auto h-8 w-20 rounded-4xl" />
          </div>
        ))}
      </div>
    </div>
  );
}
