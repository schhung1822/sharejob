import { Alert02Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { formatPercent } from "@/lib/format";
import type { MatchReport } from "@/server/cv/types";

/** Độ khớp hồ sơ ↔ tiêu chí JD (tính local). */
export function MatchReportCard({ report, compact = false }: { report: MatchReport; compact?: boolean }) {
  const missing = report.criteria.filter((c) => !c.covered);
  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold">Độ khớp với JD</h2>
        <span className="font-mono text-2xl font-semibold tabular">
          {report.covered}/{report.total}
        </span>
      </div>
      <Progress value={report.score} aria-label={`Độ khớp ${report.score}%`} className="h-2" />
      <p className="text-xs text-muted-foreground">Theo trọng số tiêu chí: {formatPercent(report.score / 100)}</p>
      {!compact ? (
        <ul className="flex flex-col gap-2.5 text-sm">
          {report.criteria.map((c) => (
            <li key={c.id} className="flex items-start gap-2.5">
              <Icon
                icon={c.covered ? CheckmarkCircle02Icon : Alert02Icon}
                size={18}
                className={c.covered ? "mt-0.5 text-success-foreground" : "mt-0.5 text-warning-foreground"}
              />
              <span className="flex-1">{c.label}</span>
              {c.mustHave ? (
                <Badge variant="outline" className="shrink-0">
                  Bắt buộc
                </Badge>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {missing.length ? (
        <p className="rounded-xl bg-warning/15 p-3 text-[13px] leading-relaxed text-warning-foreground">
          JD cần {missing.length} tiêu chí chưa thấy trong hồ sơ. Bạn bổ sung nếu bạn <strong>thực sự có</strong> kinh
          nghiệm này - hệ thống không tự thêm.
        </p>
      ) : (
        <p className="rounded-xl bg-success/15 p-3 text-[13px] text-success-foreground">
          Hồ sơ của bạn đáp ứng đủ tiêu chí JD.
        </p>
      )}
    </section>
  );
}
