import type { CvStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const CV_STATUS: Record<CvStatus, { label: string; tone: "muted" | "warning" | "success" | "danger" }> = {
  PENDING: { label: "Chờ xử lý", tone: "muted" },
  ANALYZING: { label: "Đang phân tích", tone: "warning" },
  WAITING_TEMPLATE: { label: "Chờ chọn mẫu", tone: "warning" },
  BUILDING: { label: "Đang tạo", tone: "warning" },
  READY: { label: "Sẵn sàng", tone: "success" },
  FAILED: { label: "Lỗi", tone: "danger" },
};

export function CvStatusBadge({ status }: { status: CvStatus }) {
  const s = CV_STATUS[status];
  return (
    <Badge
      variant="secondary"
      className={cn(
        s.tone === "success" && "bg-success/15 text-success-foreground",
        s.tone === "warning" && "bg-warning/15 text-warning-foreground",
        s.tone === "danger" && "bg-destructive/10 text-destructive",
      )}
    >
      {s.label}
    </Badge>
  );
}

export function cvHref(cv: { id: string; status: CvStatus }) {
  return cv.status === "READY" ? `/app/cv/${cv.id}` : `/app/tao-cv/${cv.id}`;
}
