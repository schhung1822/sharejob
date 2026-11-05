import { AppShell } from "@/components/shell/app-shell";
import { requireUser } from "@/server/auth/session";
import { activeAnnouncements } from "@/server/content/announcements";
import { db } from "@/lib/db";
import { CookieBanner } from "@/components/cookie-banner";
import { MaintenanceBanner } from "@/components/maintenance-banner";

export const dynamic = "force-dynamic";

export default async function CandidateLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireUser();
  const [announcements, cvCount] = await Promise.all([
    activeAnnouncements("CANDIDATE"),
    db.cvDocument.count({ where: { userId: viewer.id } }),
  ]);
  return (
    <AppShell
      area="candidate"
      user={{ name: viewer.name, email: viewer.email, imageUrl: viewer.imageUrl, isAdmin: Boolean(viewer.admin) }}
      permissions={[]}
      badges={{ cvCount }}
      announcements={announcements}
    >
      <MaintenanceBanner />
      {children}
      <CookieBanner aboveTabs />
    </AppShell>
  );
}
