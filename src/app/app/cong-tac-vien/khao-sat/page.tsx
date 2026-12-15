import { SurveyPage } from "@/components/survey/survey-page";

export const metadata = { title: "Khảo sát cộng tác viên" };
export const dynamic = "force-dynamic";

export default async function CollaboratorSurveyPage({
  searchParams,
}: {
  searchParams: Promise<{ "lan-dau"?: string }>;
}) {
  return <SurveyPage role="COLLABORATOR" firstTime={(await searchParams)["lan-dau"] === "1"} />;
}
