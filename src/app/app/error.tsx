"use client";

import { RefreshIcon } from "@hugeicons/core-free-icons";
import { ErrorState } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";

export default function CandidateError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="rounded-2xl border bg-card">
      <ErrorState
        title="Không tải được trang"
        description="Có lỗi khi tải dữ liệu. Bạn thử lại nhé - hồ sơ và CV của bạn vẫn an toàn."
        action={
          <Button variant="brand" size="lg" onClick={reset}>
            <Icon icon={RefreshIcon} /> Thử lại
          </Button>
        }
      />
    </div>
  );
}
