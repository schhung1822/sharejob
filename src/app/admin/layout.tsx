import { AppShell } from "@/components/shell/app-shell";
import { requireAdmin } from "@/server/auth/session";
import { ROLE_PERMISSIONS } from "@/server/auth/rbac";
import { activeAnnouncements } from "@/server/content/announcements";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireAdmin();
  const [announcements, dsrOpen] = await Promise.all([
    activeAnnouncements("ADMIN"),
    db.dataSubjectRequest.count({ where: { status: { in: ["RECEIVED", "ACKNOWLEDGED", "IN_PROGRESS", "EXTENDED"] } } }),
  ]);
  return (
    <AppShell
      area="admin"
      user={{ name: viewer.name, email: viewer.email, imageUrl: viewer.imageUrl, isAdmin: true }}
      permissions={Array.from(ROLE_PERMISSIONS[viewer.admin.role])}
      badges={{ dsrOpen }}
      announcements={announcements}
    >
      {children}
    </AppShell>
  );
}
