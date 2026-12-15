import { SurveyPage } from "@/components/survey/survey-page";

export const metadata = { title: "Khảo sát nhu cầu tìm việc" };
export const dynamic = "force-dynamic";

export default async function CandidateSurveyPage({ searchParams }: { searchParams: Promise<{ "lan-dau"?: string }> }) {
  return <SurveyPage role="CANDIDATE" firstTime={(await searchParams)["lan-dau"] === "1"} />;
}
