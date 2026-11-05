import { LegalPage, legalMetadata } from "../legal-page";

export const dynamic = "force-dynamic";
export const generateMetadata = () => legalMetadata("TERMS");

export default async function Page({ searchParams }: { searchParams: Promise<{ "phien-ban"?: string }> }) {
  const { "phien-ban": version } = await searchParams;
  return (
    <LegalPage type="TERMS" version={version}>
      
    </LegalPage>
  );
}
