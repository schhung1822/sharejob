"use client";

import { ErrorState } from "@/components/page";
import { Button } from "@/components/ui/button";

export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-2xl border bg-card">
      <ErrorState
        title="Không tải được trang"
        description="Có lỗi khi tải dữ liệu. Bạn thử lại sau ít giây nhé."
        action={
          <Button variant="brand" size="lg" onClick={reset}>
            Thử lại
          </Button>
        }
      />
    </div>
  );
}
