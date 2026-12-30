import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-3 pt-3 md:px-4" role="status">
      <span className="sr-only">Đang tải...</span>
      <Skeleton className="h-96 w-full rounded-3xl" />
      <div className="grid gap-3 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-44 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
