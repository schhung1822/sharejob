import Link from "next/link";
import { ArrowRight01Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { formatNumber } from "@/lib/format";
import type { WorkQueue } from "@/lib/work-queue";

/** Hộp "Việc cần xử lý" ở Tổng quan: chỉ các hàng đang có việc, bấm là tới đúng danh sách. */
export function WorkQueuePanel({ queues }: { queues: WorkQueue[] }) {
  // Vai trò không xử lý hàng chờ nào thì không hiện hộp
  if (!queues.length) return null;
  const waiting = queues.filter((q) => q.count > 0);
  const total = waiting.reduce((sum, q) => sum + q.count, 0);
  return (
    <Panel title="Việc cần xử lý" description={total ? `${formatNumber(total)} việc đang chờ.` : undefined}>
      {waiting.length ? (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {waiting.map((q) => (
            <li key={q.id}>
              <Link
                prefetch={false}
                href={q.href}
                className="group flex h-full items-start justify-between gap-2 rounded-2xl border bg-card p-3.5 outline-none transition-colors hover:border-primary/40 hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="tabular text-2xl font-semibold">{formatNumber(q.count)}</span>
                  <span className="text-sm leading-snug text-muted-foreground group-hover:text-foreground">
                    {q.label}
                  </span>
                </span>
                <Icon icon={ArrowRight01Icon} size={16} className="mt-1 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 text-sm text-success-foreground">
          <Icon icon={CheckmarkCircle02Icon} size={18} /> Không còn việc nào đang chờ.
        </p>
      )}
    </Panel>
  );
}
