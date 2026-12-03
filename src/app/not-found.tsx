import Link from "next/link";
import { Search01Icon } from "@hugeicons/core-free-icons";
import { EmptyState } from "@/components/page";
import { Button } from "@/components/ui/button";

/** 404 chung cho đường dẫn không thuộc khu nào. */
export default function NotFound() {
  return (
    <main className="flex min-h-svh items-center justify-center px-3">
      <div className="w-full max-w-xl rounded-2xl border bg-card">
        <EmptyState
          icon={Search01Icon}
          title="Không tìm thấy trang"
          description="Đường dẫn không đúng hoặc trang đã được gỡ."
          action={
            <Button asChild variant="brand" size="lg">
              <Link href="/">Về trang chủ</Link>
            </Button>
          }
        />
      </div>
    </main>
  );
}
