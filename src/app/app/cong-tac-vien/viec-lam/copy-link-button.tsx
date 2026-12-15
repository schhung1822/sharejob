"use client";

import { Link01Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";

export function CopyLinkButton({ url, title }: { url: string; title: string }) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="max-md:h-10"
      aria-label={`Sao chép liên kết tin ${title}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          toast.success("Đã sao chép liên kết.");
        } catch {
          toast.error("Không sao chép được. Bạn mở tin rồi chép địa chỉ trên thanh trình duyệt nhé.");
        }
      }}
    >
      <Icon icon={Link01Icon} /> Sao chép liên kết
    </Button>
  );
}
