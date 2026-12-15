import { ACCOUNT_ROLES, roleFromSlug } from "@/lib/account-role";
import { can } from "@/server/auth/rbac";
import { requireAdmin } from "@/server/auth/session";
import { loadAllQuestions, surveyResults } from "@/server/survey/repo";
import { SurveyAdminView } from "./survey-admin";

export const metadata = { title: "Khảo sát" };
export const dynamic = "force-dynamic";

export default async function SurveyAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const admin = await requireAdmin("surveys.view");
  const role = roleFromSlug((await searchParams)["vai-tro"]) ?? ACCOUNT_ROLES[0];
  const questions = await loadAllQuestions(role);
  const results = await surveyResults(role, questions);
  return (
    <SurveyAdminView
      role={role}
      questions={questions}
      results={results}
      canManage={can(admin.admin.role, "surveys.manage")}
    />
  );
}
