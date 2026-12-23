import Link from "next/link";
import { ClipboardIcon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { ROLE_INFO, type AccountRole } from "@/lib/account-role";
import { SURVEY_CONSENT_LABEL, SURVEY_DOCS_OUTDATED_MESSAGE, SURVEY_NOTICE } from "@/lib/survey";
import { requireUser } from "@/server/auth/session";
import { loadSurveyDocs } from "@/server/survey/docs";
import { initialAnswers, loadQuestions, needsSurveyConsent, surveyFormVersion } from "@/server/survey/repo";
import { SurveyForm } from "./survey-form";

const TITLES: Record<AccountRole, string> = {
  CANDIDATE: "Khảo sát nhu cầu tìm việc",
  EMPLOYER: "Khảo sát nhu cầu tuyển dụng",
  COLLABORATOR: "Khảo sát cộng tác viên",
};

/** Khảo sát là một cột hẹp đặt giữa trang (tiêu đề cùng cột với form), không dàn hết bề ngang khu quản trị. */
function Column({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">{children}</div>;
}

/**
 * Trang khảo sát của một khu (ứng viên, doanh nghiệp, cộng tác viên dùng chung). Nằm trong khu của vai trò đó nên đã
 * qua `requireRole` ở layout của khu; ở đây chỉ nạp câu hỏi và câu trả lời của chính người xem.
 */
export async function SurveyPage({ role, firstTime }: { role: AccountRole; firstTime: boolean }) {
  const viewer = await requireUser();
  const [questions, docs] = await Promise.all([loadQuestions(role), loadSurveyDocs()]);
  const home = ROLE_INFO[role].home;

  if (!docs.ok) {
    return (
      <Column>
        <PageHeader title={TITLES[role]} description="Vài câu hỏi ngắn để chúng tôi hiểu bạn cần gì." />
        <EmptyState
          icon={ClipboardIcon}
          title="Khảo sát chưa mở"
          description={SURVEY_DOCS_OUTDATED_MESSAGE}
          action={
            <Button asChild size="lg" variant="outline">
              <Link href={home}>Về trang đầu của khu</Link>
            </Button>
          }
        />
      </Column>
    );
  }

  if (questions.length === 0) {
    return (
      <Column>
        <PageHeader title={TITLES[role]} description="Vài câu hỏi ngắn để chúng tôi hiểu bạn cần gì." />
        <EmptyState
          icon={ClipboardIcon}
          title="Khảo sát đang tạm tắt"
          description="Hiện chưa có câu hỏi nào. Bạn quay lại sau nhé."
          action={
            <Button asChild size="lg" variant="outline">
              <Link href={home}>Về trang đầu của khu</Link>
            </Button>
          }
        />
      </Column>
    );
  }

  const { values, own, prefilled } = await initialAnswers(viewer.id, role, questions);
  const formVersion = surveyFormVersion(role, questions);
  const consentNeeded = await needsSurveyConsent(viewer.id, role, formVersion);
  return (
    <Column>
      <PageHeader
        title={TITLES[role]}
        description={
          own?.status === "COMPLETED"
            ? "Bạn đã trả lời. Sửa lại câu trả lời bất cứ lúc nào."
            : "Vài câu hỏi ngắn, chọn đáp án là chính. Mất khoảng 2 phút."
        }
      />
      <SurveyForm
        role={role}
        questions={questions}
        initial={values}
        firstTime={firstTime}
        completed={own?.status === "COMPLETED"}
        canAnswer={viewer.roles.includes(role)}
        notice={SURVEY_NOTICE[role]}
        prefilled={prefilled}
        formVersion={formVersion}
        consentNeeded={consentNeeded}
        consentLabel={SURVEY_CONSENT_LABEL}
      />
    </Column>
  );
}
