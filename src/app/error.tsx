"use client";

import { RefreshIcon } from "@hugeicons/core-free-icons";
import { ErrorState } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";

/**
 * Lỗi ở tầng layout của các khu (vd layout công khai không đọc được cài đặt khi máy chủ dữ liệu gián đoạn).
 * `error.tsx` trong từng khu không bắt được lỗi của chính layout khu đó nên cần lớp này.
 */
export default function RootError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-svh items-center justify-center px-3">
      <div className="w-full max-w-xl rounded-2xl border bg-card">
        <ErrorState
          title="Hệ thống đang gián đoạn"
          description="Chúng tôi chưa tải được trang này. Bạn thử lại sau ít phút nhé."
          action={
            <Button variant="brand" size="lg" onClick={reset}>
              <Icon icon={RefreshIcon} /> Thử lại
            </Button>
          }
        />
      </div>
    </main>
  );
}
