"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Alert02Icon, RefreshIcon, SparklesIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Icon } from "@/components/icon";
import { getCvStatusAction, retryCvAction } from "@/server/cv/actions";
import { firePixels } from "@/components/tracking/track";

/** Trạng thái đang xử lý - hỏi lại trạng thái mỗi 2,5 giây rồi làm mới trang khi đổi. */
export function Processing({
  cvId,
  status,
  title,
  description,
}: {
  cvId: string;
  status: string;
  title: string;
  description: string;
}) {
  const router = useRouter();
  const [progress, setProgress] = React.useState(8);
  React.useEffect(() => {
    let alive = true;
    const tick = setInterval(() => setProgress((p) => Math.min(92, p + (100 - p) * 0.06)), 600);
    const poll = setInterval(async () => {
      const r = await getCvStatusAction(cvId);
      if (!alive) return;
      if (r.ok && r.data.status !== status) {
        clearInterval(poll);
        if (r.data.status === "READY") firePixels("cv_created", `cvc_${cvId}`);
        router.refresh();
      }
    }, 2500);
    return () => {
      alive = false;
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [cvId, status, router]);
  return (
    <div
      className="flex flex-col items-center gap-4 rounded-2xl border bg-card px-6 py-16 text-center"
      role="status"
      aria-live="polite"
    >
      <span className="flex size-14 animate-pulse items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon icon={SparklesIcon} size={26} />
      </span>
      <div className="flex max-w-md flex-col gap-1">
        <p className="text-lg font-semibold">{title}</p>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <Progress value={progress} className="h-1.5 w-full max-w-sm" aria-label="Tiến độ" />
    </div>
  );
}

export function FailedState({ cvId, error }: { cvId: string; error: string | null }) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border bg-card px-6 py-16 text-center" role="alert">
      <span className="flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <Icon icon={Alert02Icon} size={26} />
      </span>
      <div className="flex max-w-md flex-col gap-1">
        <p className="text-lg font-semibold">Chưa xử lý được CV</p>
        <p className="text-sm text-muted-foreground">{error ?? "Có lỗi khi xử lý. Bạn thử lại nhé."}</p>
      </div>
      <Button
        variant="brand"
        size="lg"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          const r = await retryCvAction(cvId);
          if (r.ok) router.refresh();
          else {
            toast.error(r.error);
            setPending(false);
          }
        }}
      >
        <Icon icon={RefreshIcon} /> {pending ? "Đang thử lại..." : "Thử lại"}
      </Button>
    </div>
  );
}
