"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loading03Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { StatusDot } from "@/components/page";
import { ToneBadge, type Tone } from "@/app/admin/_components/ui";

export type SourceStatus = "PENDING" | "PROCESSING" | "DONE" | "FAILED";

const VIEW: Record<
  SourceStatus | "REVIEW",
  { label: string; tone: Tone; dot: "success" | "warning" | "danger" | "muted" }
> = {
  PENDING: { label: "Chờ xử lý", tone: "neutral", dot: "muted" },
  PROCESSING: { label: "AI đang đọc", tone: "info", dot: "warning" },
  REVIEW: { label: "Chờ duyệt", tone: "warning", dot: "warning" },
  DONE: { label: "Đã xong", tone: "success", dot: "success" },
  FAILED: { label: "Lỗi", tone: "danger", dot: "danger" },
};

/** Trạng thái nguồn: DONE còn bản nháp chờ → "Chờ duyệt". */
export function SourceStatusBadge({ status, pending }: { status: SourceStatus; pending: number }) {
  const v = VIEW[status === "DONE" && pending > 0 ? "REVIEW" : status];
  const busy = status === "PENDING" || status === "PROCESSING";
  return (
    <ToneBadge tone={v.tone}>
      {busy ? (
        <Icon icon={Loading03Icon} size={12} className="animate-spin motion-reduce:animate-none" />
      ) : (
        <StatusDot tone={v.dot} />
      )}
      {v.label}
    </ToneBadge>
  );
}

/** Tự làm mới dữ liệu server định kỳ khi còn nguồn đang xử lý (dừng khi tab ẩn hoặc đang mở dialog). */
export function AutoRefresh({
  active,
  paused = false,
  intervalMs = 4000,
}: {
  active: boolean;
  paused?: boolean;
  intervalMs?: number;
}) {
  const router = useRouter();
  React.useEffect(() => {
    if (!active || paused) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, intervalMs);
    return () => clearInterval(t);
  }, [active, paused, intervalMs, router]);
  return null;
}
