import Link from "next/link";
import { ArrowRight01Icon, Briefcase01Icon, ClipboardIcon, Target02Icon } from "@hugeicons/core-free-icons";
import { JobCard } from "@/components/jobs/job-card";
import { SavedJobsProvider } from "@/components/jobs/saved-jobs";
import { EmptyState, PageHeader, Panel, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";
import { jobsHref } from "@/lib/jobboard";
import { SURVEY_PATH, preferencesFrom, type SurveyQuestionView } from "@/lib/survey";
import { requireUser } from "@/server/auth/session";
import { getRecommendedJobs, jobsAreSample } from "@/server/jobboard";
import { listSavedIds } from "@/server/savedjob/repo";
import { getOwnSurvey, loadQuestions } from "@/server/survey/repo";

export const metadata = { title: "Việc phù hợp" };
export const dynamic = "force-dynamic";

const GROUP_LABEL: Record<string, string> = {
  FIELDS: "Ngành",
  PROVINCES: "Nơi làm việc",
  EXPERIENCE: "Kinh nghiệm",
  SALARY: "Mức lương",
};

/** Các tiêu chí đang dùng, ghi bằng chữ để người dùng biết gợi ý dựa trên gì. */
function criteria(questions: SurveyQuestionView[], choices: Record<string, string | string[]>) {
  const out: Array<{ group: string; labels: string[] }> = [];
  for (const q of questions) {
    const group = GROUP_LABEL[q.source];
    if (!group) continue;
    const raw = choices[q.key];
    const values = typeof raw === "string" ? [raw] : (raw ?? []);
    const labels = values
      .map((v) => q.options.find((o) => o.value === v)?.label)
      .filter((l): l is string => Boolean(l));
    if (labels.length) out.push({ group, labels });
  }
  return out;
}

export default async function MatchingJobsPage() {
  const viewer = await requireUser();
  const [questions, own, sample, savedIds] = await Promise.all([
    loadQuestions("CANDIDATE"),
    getOwnSurvey(viewer.id, "CANDIDATE"),
    jobsAreSample(),
    listSavedIds(viewer.id),
  ]);

  if (!own || own.status !== "COMPLETED") {
    return (
      <>
        <PageHeader
          title="Việc phù hợp"
          description="Gợi ý việc làm theo câu trả lời khảo sát của bạn."
          action={
            questions.length ? (
              <PrimaryLink href={SURVEY_PATH.CANDIDATE} icon={ClipboardIcon}>
                Trả lời khảo sát
              </PrimaryLink>
            ) : null
          }
        />
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={ClipboardIcon}
            title="Bạn chưa trả lời khảo sát"
            description={
              questions.length
                ? "Trả lời vài câu ngắn để chúng tôi gợi ý việc làm hợp với bạn."
                : "Khảo sát đang tạm tắt. Bạn xem toàn bộ việc làm ở trang Việc làm."
            }
            action={
              questions.length ? undefined : (
                <Button asChild size="lg" variant="outline">
                  <Link href="/viec-lam">Xem việc làm</Link>
                </Button>
              )
            }
          />
        </section>
      </>
    );
  }

  const prefs = preferencesFrom(questions, own.choices);
  const { items, total } = await getRecommendedJobs(prefs, 12);
  const chosen = criteria(questions, own.choices);

  return (
    <>
      <PageHeader
        title="Việc phù hợp"
        description="Gợi ý theo câu trả lời khảo sát của bạn và không gửi cho nhà tuyển dụng."
        action={
          <PrimaryLink
            href={jobsHref({
              // Trang việc làm lọc theo một ngành / một nơi: chỉ mang sang khi bạn chọn đúng một
              field: prefs.fields.length === 1 ? prefs.fields[0] : undefined,
              province: prefs.provinces.length === 1 ? prefs.provinces[0] : undefined,
            })}
            icon={Briefcase01Icon}
          >
            Xem thêm trên trang việc làm
          </PrimaryLink>
        }
      />

      <Panel
        title="Tiêu chí của bạn"
        description="Lấy từ khảo sát. Sửa câu trả lời thì gợi ý đổi theo."
        actions={
          <Button asChild variant="ghost" size="sm" className="max-md:h-10">
            <Link href={SURVEY_PATH.CANDIDATE} prefetch={false}>
              Sửa khảo sát <Icon icon={ArrowRight01Icon} />
            </Link>
          </Button>
        }
      >
        {chosen.length ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {chosen.map((c) => (
              <div key={c.group} className="flex flex-col gap-1">
                <dt className="text-muted-foreground">{c.group}</dt>
                <dd className="font-medium">{c.labels.join(", ")}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">
            Bạn chưa chọn ngành hay nơi làm việc nên chưa gợi ý được. Sửa khảo sát để chọn.
          </p>
        )}
      </Panel>

      {sample ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Đây là dữ liệu minh hoạ, chưa phải tin tuyển dụng thật.
        </p>
      ) : null}

      {items.length ? (
        <section aria-labelledby="matching-title" className="flex flex-col gap-3">
          <h2 id="matching-title" className="px-1 text-base font-semibold">
            {formatNumber(total)} việc phù hợp
            {total > items.length ? (
              <span className="font-normal text-muted-foreground"> · hiện {items.length} việc mới nhất</span>
            ) : null}
          </h2>
          {/* Trang này nằm ngoài khung công khai nên tự cấp trạng thái "đã lưu" cho nút Lưu việc trên thẻ */}
          <SavedJobsProvider initialIds={savedIds} signedIn>
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {items.map((job) => (
                <li key={job.id} className="min-w-0">
                  <JobCard job={job} className="h-full" />
                </li>
              ))}
            </ul>
          </SavedJobsProvider>
        </section>
      ) : (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={Target02Icon}
            title="Chưa có việc khớp với tiêu chí của bạn"
            description="Bạn thử mở rộng ngành hoặc nơi làm việc trong khảo sát, hoặc xem toàn bộ việc làm."
            action={
              <Button asChild size="lg" variant="outline">
                <Link href="/viec-lam">Xem tất cả việc làm</Link>
              </Button>
            }
          />
        </section>
      )}
    </>
  );
}
