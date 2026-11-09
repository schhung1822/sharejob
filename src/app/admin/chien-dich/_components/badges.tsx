import * as React from "react";
import { cn } from "@/lib/utils";

/** Badge trạng thái + nhãn dùng chung (server và client đều dùng được - không đặt "use client"). */
export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "brand";

const TONES: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-success/15 text-success-foreground",
  warning: "bg-warning/20 text-warning-foreground",
  danger: "bg-destructive/12 text-destructive",
  info: "bg-chart-3/15 text-chart-3",
  brand: "bg-primary/10 text-primary",
};

export function ToneBadge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-4xl px-2.5 text-xs font-semibold whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export const CAMPAIGN_STATUS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: "Nháp", tone: "neutral" },
  SCHEDULED: { label: "Đã lên lịch", tone: "info" },
  SENDING: { label: "Đang gửi", tone: "warning" },
  DONE: { label: "Hoàn tất", tone: "success" },
  CANCELLED: { label: "Đã huỷ", tone: "neutral" },
  FAILED: { label: "Lỗi", tone: "danger" },
};

export const MESSAGE_STATUS: Record<string, { label: string; tone: Tone }> = {
  queued: { label: "Đang chờ", tone: "info" },
  sending: { label: "Đang gửi", tone: "warning" },
  sent: { label: "Đã gửi", tone: "success" },
  delivered: { label: "Đã nhận", tone: "success" },
  failed: { label: "Lỗi", tone: "danger" },
  skipped: { label: "Bỏ qua", tone: "neutral" },
};

export const CHANNEL_LABEL: Record<string, string> = { EMAIL: "Email", ZNS: "Zalo ZNS" };
export const PURPOSE_LABEL: Record<string, string> = { MARKETING: "Marketing", TRANSACTIONAL: "Giao dịch" };
