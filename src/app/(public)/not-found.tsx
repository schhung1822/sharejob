import Link from "next/link";
import { Search01Icon } from "@hugeicons/core-free-icons";
import { EmptyState } from "@/components/page";
import { Button } from "@/components/ui/button";

/** 404 của khu công khai - thường gặp nhất là tin tuyển dụng đã hết hạn hoặc đã gỡ. */
export default function PublicNotFound() {
  return (
    <div className="mx-auto w-full max-w-3xl px-3 pt-8">
      <div className="rounded-2xl border bg-card">
        <EmptyState
          icon={Search01Icon}
          title="Không tìm thấy trang"
          description="Tin tuyển dụng có thể đã hết hạn hoặc đường dẫn không đúng. Bạn xem các việc đang tuyển nhé."
          action={
            <Button asChild variant="brand" size="lg">
              <Link href="/viec-lam">Xem tất cả việc làm</Link>
            </Button>
          }
        />
      </div>
    </div>
  );
}
