import { AppShell } from "@/components/shell/app-shell";
import { SystemInbox } from "@/components/system-inbox";
import { requireAdmin } from "@/server/auth/session";
import { ROLE_PERMISSIONS, can } from "@/server/auth/rbac";
import { activeAnnouncements } from "@/server/content/announcements";
import { db } from "@/lib/db";
import { OPEN_DSR } from "@/server/privacy/dsr";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireAdmin();
  const [announcements, dsrOpen, knowledgeDrafts, pendingJobs, pendingEmployers] = await Promise.all([
    activeAnnouncements("ADMIN"),
    can(viewer.admin.role, "dsr.manage") ? db.dataSubjectRequest.count({ where: { status: { in: OPEN_DSR } } }) : 0,
    can(viewer.admin.role, "knowledge.manage") ? db.knowledgeDraft.count({ where: { status: "PENDING" } }) : 0,
    can(viewer.admin.role, "jobs.moderate") ? db.jobPosting.count({ where: { status: "PENDING" } }) : 0,
    can(viewer.admin.role, "jobs.moderate")
      ? db.employer.count({ where: { verifyStatus: "PENDING", owner: { status: "ACTIVE" } } })
      : 0,
  ]);
  return (
    <AppShell
      area="admin"
      user={{ name: viewer.name, email: viewer.email, imageUrl: viewer.imageUrl, isAdmin: true }}
      permissions={Array.from(ROLE_PERMISSIONS[viewer.admin.role])}
      badges={{ dsrOpen, knowledgeDrafts, pendingJobs, pendingEmployers }}
      announcements={announcements.map(({ id, title, level }) => ({ id, title, level }))}
    >
      {children}
      {/* Màn hẹp: nằm trên thanh tab ở đáy */}
      <SystemInbox audience="ADMIN" className="bottom-24" />
    </AppShell>
  );
}
