import Link from "next/link";
import { redirect } from "next/navigation";
import { PencilEdit02Icon, TaskDone01Icon } from "@hugeicons/core-free-icons";
import { ClearResume } from "@/components/clear-resume";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth/session";
import { liveMatchReport } from "@/server/cv/pipeline";
import { parseWordList, reviewProfile } from "@/server/cv/review";
import { cvFileDocsReady } from "@/server/jobapply/docs";
import { loadJobSuggestions } from "@/server/jobapply/suggest";
import { getProfile } from "@/server/profile/repo";
import { getSetting } from "@/server/settings";
import { FileReview } from "./file-review";
import { JobSuggestions, ReviewResult } from "./review-result";

export const metadata = { title: "Chấm CV" };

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
  // Chấm tệp và gợi ý việc: chờ Điều khoản và Chính sách bảo mật bản có nói về hai việc này được công bố
  const docsReady = await cvFileDocsReady();
  const fileReview = docsReady && cfg.fileUploadEnabled ? <FileReview /> : null;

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
        {fileReview}
      </>
    );

  const selected = typeof cv === "string" ? cvs.find((c) => c.id === cv) : undefined;
  const report = selected ? await liveMatchReport(viewer.id, selected.analysis, selected.templateId) : null;
  const jobs = docsReady ? await loadJobSuggestions(viewer.id) : [];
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

      <ReviewResult
        review={review}
        emptyLines={
          review.lineCount
            ? "Các dòng mô tả của bạn đều đã ổn."
            : "Hồ sơ chưa có dòng mô tả công việc nào. Thêm vài dòng rồi quay lại nhé."
        }
      />
      <JobSuggestions jobs={jobs} />
      {fileReview}
    </>
  );
}
