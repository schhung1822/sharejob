import { CookieSettings } from "@/components/cookie-banner";
import { loadConsentScope } from "@/server/tracking/gate";
import { LegalPage, legalMetadata } from "../legal-page";

export const dynamic = "force-dynamic";
export const generateMetadata = () => legalMetadata("COOKIE");

export default async function Page({ searchParams }: { searchParams: Promise<{ "phien-ban"?: string }> }) {
  const { "phien-ban": version } = await searchParams;
  const scope = await loadConsentScope().catch(() => 1);
  return (
    <LegalPage type="COOKIE" version={version}>
      <CookieSettings scope={scope} />
    </LegalPage>
  );
}
