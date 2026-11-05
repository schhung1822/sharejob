"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setFeedbackStatus } from "@/server/admin/misc";
import { FEEDBACK_LABELS, FEEDBACK_STATUSES } from "@/server/admin/constants";
import { useAction } from "../_components/client";

export function FeedbackStatus({ id, status }: { id: string; status: string }) {
  const { pending, run } = useAction();
  return (
    <Select value={status} disabled={pending} onValueChange={(v) => run(() => setFeedbackStatus({ id, status: v }))}>
      <SelectTrigger className="h-9 w-40" aria-label="Đổi trạng thái">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {FEEDBACK_STATUSES.map((s) => (
          <SelectItem key={s} value={s}>
            {FEEDBACK_LABELS[s]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
