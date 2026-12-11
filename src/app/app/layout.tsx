import { AppShell } from "@/components/shell/app-shell";
import { requireUser } from "@/server/auth/session";
import { activeAnnouncements } from "@/server/content/announcements";
import { db } from "@/lib/db";
import { getSetting } from "@/server/settings";
import { CookieBanner } from "@/components/cookie-banner";
import { MaintenanceBanner } from "@/components/maintenance-banner";

export const dynamic = "force-dynamic";

export default async function CandidateLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireUser();
  const [announcements, cvCount, mcp, cvReview] = await Promise.all([
    activeAnnouncements("CANDIDATE"),
    db.cvDocument.count({ where: { userId: viewer.id } }),
    getSetting("mcp"),
    getSetting("cvReview"),
  ]);
  return (
    <AppShell
      area="candidate"
      user={{ name: viewer.name, email: viewer.email, imageUrl: viewer.imageUrl, isAdmin: Boolean(viewer.admin) }}
      permissions={[]}
      badges={{ cvCount }}
      announcements={announcements}
      features={[...(mcp.enabled ? ["mcp"] : []), ...(cvReview.enabled ? ["cvReview"] : [])]}
    >
      <MaintenanceBanner />
      {children}
      <CookieBanner aboveTabs />
    </AppShell>
  );
}
