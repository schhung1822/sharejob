import { SurveyPage } from "@/components/survey/survey-page";

export const metadata = { title: "Khảo sát nhu cầu tuyển dụng" };
export const dynamic = "force-dynamic";

export default async function EmployerSurveyPage({ searchParams }: { searchParams: Promise<{ "lan-dau"?: string }> }) {
  return <SurveyPage role="EMPLOYER" firstTime={(await searchParams)["lan-dau"] === "1"} />;
}
