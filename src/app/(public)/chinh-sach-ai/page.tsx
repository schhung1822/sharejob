import { LegalPage, legalMetadata } from "../legal-page";

export const dynamic = "force-dynamic";
export const generateMetadata = () => legalMetadata("AI_NOTICE");

export default async function Page({ searchParams }: { searchParams: Promise<{ "phien-ban"?: string }> }) {
  const { "phien-ban": version } = await searchParams;
  return (
    <LegalPage type="AI_NOTICE" version={version}>
      
    </LegalPage>
  );
}
