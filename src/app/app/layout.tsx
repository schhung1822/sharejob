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
  const [announcements, cvCount, mcp, cvReview, jobs] = await Promise.all([
    activeAnnouncements("CANDIDATE"),
    db.cvDocument.count({ where: { userId: viewer.id } }),
    getSetting("mcp"),
    getSetting("cvReview"),
    getSetting("jobs"),
  ]);
  // Mục "Việc đã ứng tuyển": hiện khi cho ứng tuyển qua sharejob.vn, hoặc khi công tắc đã tắt mà ứng viên còn hồ sơ đã nộp
  const applications =
    jobs.applicationsEnabled ||
    (await db.jobApplication.findFirst({ where: { applicantId: viewer.id }, select: { id: true } })) !== null;
  return (
    <AppShell
      area="candidate"
      user={{ name: viewer.name, email: viewer.email, imageUrl: viewer.imageUrl, isAdmin: Boolean(viewer.admin) }}
      permissions={[]}
      badges={{ cvCount }}
      announcements={announcements}
      features={[
        ...(mcp.enabled ? ["mcp"] : []),
        ...(cvReview.enabled ? ["cvReview"] : []),
        ...(applications ? ["applications"] : []),
      ]}
    >
      <MaintenanceBanner />
      {children}
      <CookieBanner aboveTabs />
    </AppShell>
  );
}
