import Link from "next/link";
import { ToneBadge, type Tone } from "@/app/admin/_components/ui";
import { formatDate, formatDateTime } from "@/lib/format";
import { TRACK_PHASES, type TrackPhase } from "@/lib/headhunt";
import type { listCandidates } from "@/server/collaborator/headhunt-data";
import { money } from "./parts";

const PHASE_TONES: Record<TrackPhase, Tone> = {
  review: "warning",
  employer: "info",
  interview: "info",
  offer: "success",
  placed: "success",
  closed: "neutral",
};

export const phaseLabel = (phase: TrackPhase) => TRACK_PHASES.find((p) => p.id === phase)!.label;

export function PhaseBadge({ phase }: { phase: TrackPhase }) {
  return <ToneBadge tone={PHASE_TONES[phase]}>{phaseLabel(phase)}</ToneBadge>;
}

/** Lịch chi dự kiến viết gọn: "4.500.000 đ khi đi làm · 4.500.000 đ ngày thứ 60". */
export const payoutLine = (payouts: { payoutVnd: number; day: number }[]) =>
  payouts.map((p) => `${money(p.payoutVnd)} ${p.day === 0 ? "khi đi làm" : `ngày thứ ${p.day}`}`).join(" · ");

export function CandidateList({
  rows,
  showJob = true,
}: {
  rows: Awaited<ReturnType<typeof listCandidates>>;
  showJob?: boolean;
}) {
  return (
    <ul className="overflow-hidden rounded-2xl border bg-card">
      {rows.map((r) => (
        <li key={r.id} className="border-b last:border-b-0">
          <Link
            href={`/app/cong-tac-vien/ung-vien/${r.id}`}
            prefetch={false}
            className="flex flex-wrap items-center gap-3 px-4 py-3.5 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset sm:px-5"
          >
            <span className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
              <span className="font-semibold break-words">{r.name}</span>
              {showJob ? (
                <span className="text-sm text-muted-foreground wrap-anywhere">
                  {r.postingTitle} · {r.company}
                </span>
              ) : null}
              <span className="text-sm">
                {r.step}
                {r.interviewAt ? ` · hẹn ${formatDateTime(r.interviewAt)}` : ""}
              </span>
              <span className="text-xs text-muted-foreground">
                Nộp {formatDate(r.referredAt)} · Cập nhật {formatDate(r.updatedAt)}
              </span>
            </span>
            <PhaseBadge phase={r.phase} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
