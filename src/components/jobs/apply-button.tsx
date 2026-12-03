"use client";

import { toast } from "sonner";
import { SentIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";

/**
 * Nút ứng tuyển. Luồng nộp hồ sơ cho nhà tuyển dụng CHƯA được xây (cần mô hình dữ liệu, đồng ý chia sẻ hồ sơ
 * và cập nhật Chính sách bảo mật trước) nên hiện tại nút chỉ thông báo trung thực cho người dùng.
 */
export function ApplyButton({ sample, className }: { sample: boolean; className?: string }) {
  return (
    <Button
      type="button"
      variant="brand"
      size="lg"
      className={className}
      onClick={() =>
        toast.info(sample ? "Đây là tin minh hoạ nên chưa nhận hồ sơ" : "Ứng tuyển trực tuyến sắp ra mắt", {
          description: "Trong lúc chờ, bạn có thể tạo CV khớp với vị trí này.",
        })
      }
    >
      <Icon icon={SentIcon} /> Ứng tuyển ngay
    </Button>
  );
}
