import { CookieSettings } from "@/components/cookie-banner";
import { LegalPage, legalMetadata } from "../legal-page";

export const dynamic = "force-dynamic";
export const generateMetadata = () => legalMetadata("COOKIE");

export default async function Page({ searchParams }: { searchParams: Promise<{ "phien-ban"?: string }> }) {
  const { "phien-ban": version } = await searchParams;
  return (
    <LegalPage type="COOKIE" version={version}>
      <CookieSettings />
    </LegalPage>
  );
}
