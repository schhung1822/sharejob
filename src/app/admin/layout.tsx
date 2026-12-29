import { AppShell } from "@/components/shell/app-shell";
import { SystemInbox } from "@/components/system-inbox";
import { requireAdmin } from "@/server/auth/session";
import { ROLE_PERMISSIONS } from "@/server/auth/rbac";
import { activeAnnouncements } from "@/server/content/announcements";
import { loadWorkQueues } from "@/server/admin/work-queue";
import { queueBadges } from "@/lib/work-queue";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireAdmin();
  const [announcements, queues] = await Promise.all([activeAnnouncements("ADMIN"), loadWorkQueues(viewer.admin.role)]);
  return (
    <AppShell
      area="admin"
      user={{ name: viewer.name, email: viewer.email, imageUrl: viewer.imageUrl, isAdmin: true }}
      permissions={Array.from(ROLE_PERMISSIONS[viewer.admin.role])}
      badges={queueBadges(queues)}
      announcements={announcements.map(({ id, title, level }) => ({ id, title, level }))}
    >
      {children}
      {/* Màn hẹp: nằm trên thanh tab ở đáy */}
      <SystemInbox audience="ADMIN" className="bottom-24" />
    </AppShell>
  );
}
