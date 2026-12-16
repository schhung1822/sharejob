"use client";

import { toast } from "sonner";
import { SentIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";

/**
 * Nút ứng tuyển của tin MINH HOẠ: tin minh hoạ không có nhà tuyển dụng thật nên nút chỉ thông báo trung thực.
 * Tin thật dùng nút "Ứng tuyển qua sharejob.vn" (liên kết sang trang nộp hồ sơ), không dùng nút này.
 */
export function ApplyButton({ className }: { className?: string }) {
  return (
    <Button
      type="button"
      variant="brand"
      size="lg"
      className={className}
      onClick={() =>
        toast.info("Đây là tin minh hoạ nên chưa nhận hồ sơ", {
          description: "Bạn có thể tạo CV khớp với vị trí này để xem thử.",
        })
      }
    >
      <Icon icon={SentIcon} /> Ứng tuyển ngay
    </Button>
  );
}
