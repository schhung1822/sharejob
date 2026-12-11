import Link from "next/link";
import { redirect } from "next/navigation";
import { PencilEdit02Icon, TaskDone01Icon } from "@hugeicons/core-free-icons";
import { ClearResume } from "@/components/clear-resume";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState, PageHeader, Panel, PrimaryLink } from "@/components/page";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth/session";
import { liveMatchReport } from "@/server/cv/pipeline";
import { parseWordList, reviewProfile } from "@/server/cv/review";
import { getProfile } from "@/server/profile/repo";
import { getSetting } from "@/server/settings";

export const metadata = { title: "Chấm CV" };

function verdict(score: number) {
  if (score >= 80) return "Hồ sơ đã khá vững";
  if (score >= 60) return "Ổn, còn vài chỗ nên sửa";
  return "Nên bổ sung trước khi nộp";
}

/** Chấm hồ sơ theo 6 tiêu chí bằng quy tắc, tuỳ chọn so với tin tuyển dụng của một CV đã tạo (?cv=). */
export default async function CvReviewPage({ searchParams }: { searchParams: Promise<{ cv?: string | string[] }> }) {
  const viewer = await requireUser();
  const cfg = await getSetting("cvReview");
  if (!cfg.enabled) redirect("/app");
  const [profile, cvs, { cv }] = await Promise.all([
    getProfile(viewer.id),
    db.cvDocument.findMany({
      where: { userId: viewer.id, status: "READY" },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, title: true, analysis: true, templateId: true },
    }),
    searchParams,
  ]);

  const header = (
    <>
      <ClearResume />
      <PageHeader
        title="Chấm CV"
        description="Chấm hồ sơ theo 6 tiêu chí bằng quy tắc trên máy chủ - hồ sơ của bạn không được gửi cho AI."
        // Chưa có hồ sơ thì chỉ giữ một nút chính trong khung trống bên dưới
        action={
          profile ? (
            <PrimaryLink href="/app/ho-so" icon={PencilEdit02Icon}>
              Sửa hồ sơ
            </PrimaryLink>
          ) : undefined
        }
      />
    </>
  );

  if (!profile)
    return (
      <>
        {header}
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={TaskDone01Icon}
            title="Chưa có hồ sơ để chấm"
            description="Nhập kinh nghiệm và kỹ năng một lần, hệ thống chấm ngay."
            action={
              <Button asChild size="lg" variant="brand">
                <Link href="/app/ho-so?lan-dau=1">Nhập hồ sơ</Link>
              </Button>
            }
          />
        </section>
      </>
    );

  const selected = typeof cv === "string" ? cvs.find((c) => c.id === cv) : undefined;
  const report = selected ? await liveMatchReport(viewer.id, selected.analysis, selected.templateId) : null;
  const review = reviewProfile(
    profile,
    { resultWords: parseWordList(cfg.resultWords), weakStarters: parseWordList(cfg.weakStarters) },
    selected && report ? { title: selected.title, report } : null,
  );
  const pill = (active: boolean) =>
    cn(
      "max-w-64 truncate rounded-4xl px-4 py-2 text-sm font-semibold",
      active ? "bg-foreground text-background" : "border bg-card",
    );

  return (
    <>
      {header}

      {cvs.length ? (
        <nav aria-label="So với tin tuyển dụng" className="flex flex-wrap items-center gap-2">
          <span className="px-1 text-sm text-muted-foreground">So với:</span>
          <Link
            href="/app/cham-cv"
            prefetch={false}
            aria-current={!selected ? "page" : undefined}
            className={pill(!selected)}
          >
            Chấm chung
          </Link>
          {cvs.map((c) => (
            <Link
              key={c.id}
              href={`/app/cham-cv?cv=${c.id}`}
              prefetch={false}
              aria-current={selected?.id === c.id ? "page" : undefined}
              className={pill(selected?.id === c.id)}
            >
              {c.title}
            </Link>
          ))}
        </nav>
      ) : null}
      {selected && !report ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Chưa so được với CV này vì hồ sơ chưa đầy đủ. Đang hiển thị điểm chấm chung.
        </p>
      ) : null}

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
          <p className="text-sm text-muted-foreground">
            {review.lineCount
              ? "Các dòng mô tả của bạn đều đã ổn."
              : "Hồ sơ chưa có dòng mô tả công việc nào. Thêm vài dòng rồi quay lại nhé."}
          </p>
        )}
      </Panel>
    </>
  );
}
