import Link from "next/link";
import { Panel } from "@/components/page";
import { Progress } from "@/components/ui/progress";
import type { JobSuggestion } from "@/server/jobapply/suggest";

// Không đặt "use client": trang chấm hồ sơ (máy chủ) và phần chấm tệp (trình duyệt) dùng chung các khối này

export type ReviewView = {
  total: number;
  criteria: Array<{ key: string; title: string; score: number; summary: string; tips: string[] }>;
  lines: Array<{ where: string; line: string; issues: string[]; suggestion: string }>;
  lineCount: number;
};

function verdict(score: number) {
  if (score >= 80) return "Hồ sơ đã khá vững";
  if (score >= 60) return "Ổn, còn vài chỗ nên sửa";
  return "Nên bổ sung trước khi nộp";
}

/** Điểm tổng, từng tiêu chí và gợi ý viết lại. */
export function ReviewResult({ review, emptyLines }: { review: ReviewView; emptyLines: string }) {
  return (
    <>
      <section aria-label="Điểm tổng" className="flex flex-col gap-3 rounded-2xl border bg-card p-5 md:p-6">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <p className="tabular text-5xl font-semibold tracking-tight text-primary">
            {review.total}
            <span className="text-xl text-muted-foreground">/100</span>
          </p>
          <p className="text-lg font-semibold">{verdict(review.total)}</p>
        </div>
        <Progress value={review.total} aria-label="Điểm tổng" />
        <p className="text-sm text-muted-foreground">
          Điểm giúp bạn tự rà soát, không phải đánh giá của nhà tuyển dụng.
        </p>
      </section>

      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {review.criteria.map((c) => (
          <li key={c.key} className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[15px] font-semibold">{c.title}</h2>
              <span className="tabular text-lg font-semibold">{c.score}</span>
            </div>
            <Progress value={c.score} aria-label={c.title} className="h-2" />
            <p className="text-sm text-muted-foreground">{c.summary}</p>
            {c.tips.length ? (
              <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
                {c.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>

      <Panel
        title="Gợi ý viết lại từng dòng"
        description="Phần trong ngoặc [ ] bạn tự điền bằng số liệu thật. Không điền điều chưa xảy ra."
      >
        {review.lines.length ? (
          <ul className="flex flex-col divide-y">
            {review.lines.map((l, i) => (
              <li key={`${i}-${l.line}`} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
                <p className="text-xs text-muted-foreground">{l.where}</p>
                <p className="text-sm break-words">{l.line}</p>
                <ul className="flex flex-wrap gap-1.5" aria-label="Cần sửa">
                  {l.issues.map((x) => (
                    <li
                      key={x}
                      className="rounded-4xl bg-warning/20 px-2.5 py-0.5 text-xs font-semibold text-warning-foreground"
                    >
                      {x}
                    </li>
                  ))}
                </ul>
                {l.suggestion ? (
                  <p className="rounded-xl bg-muted/70 px-3 py-2 text-sm break-words">
                    <span className="font-semibold">Thử viết: </span>
                    {l.suggestion}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{emptyLines}</p>
        )}
      </Panel>
    </>
  );
}

/** "Việc đang tuyển gần với CV của bạn" - không có việc khớp thì không hiện gì. */
export function JobSuggestions({ jobs }: { jobs: JobSuggestion[] }) {
  if (!jobs.length) return null;
  return (
    <Panel title="Việc đang tuyển gần với CV của bạn" description="Chọn theo chức danh, kỹ năng và ngành.">
      <ul className="flex flex-col divide-y">
        {jobs.map((j) => (
          <li key={j.slug} className="py-3 first:pt-0 last:pb-0">
            <Link
              href={`/viec-lam/${j.slug}`}
              prefetch={false}
              className="flex flex-col gap-0.5 rounded-xl outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <span className="font-semibold break-words">{j.title}</span>
              <span className="text-sm break-words text-muted-foreground">
                {j.company} · {j.detail}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
