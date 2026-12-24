import { db } from "@/lib/db";
import { decryptOptional } from "@/lib/crypto";
import { requireAdmin } from "@/server/auth/session";
import { ADMIN_ROLES, PERMISSION_GROUPS, ROLE_DESCRIPTIONS, ROLE_LABELS, can } from "@/server/auth/rbac";
import { formatDate, formatRelative } from "@/lib/format";
import { inviteExpired } from "@/server/auth/login";
import { AdminsManager } from "./admins-client";

export const metadata = { title: "Quản trị viên" };
export const dynamic = "force-dynamic";

export default async function AdminsPage() {
  const viewer = await requireAdmin("admins.manage");
  const [members, invites] = await Promise.all([
    db.adminMember.findMany({
      orderBy: { createdAt: "asc" },
      include: { user: { select: { id: true, emailEnc: true, nameEnc: true, lastLoginAt: true } } },
    }),
    db.adminInvite.findMany({ orderBy: { createdAt: "desc" } }),
  ]);
  return (
    <AdminsManager
      selfId={viewer.id}
      members={members.map((m) => ({
        userId: m.userId,
        name: decryptOptional(m.user.nameEnc) ?? "",
        email: decryptOptional(m.user.emailEnc) ?? "",
        role: m.role,
        totp: m.totpEnabled,
        since: formatDate(m.createdAt),
        lastLogin: m.user.lastLoginAt ? formatRelative(m.user.lastLoginAt) : "chưa đăng nhập",
      }))}
      invites={invites.map((i) => ({
        id: i.id,
        email: i.email,
        role: i.role,
        at: formatDate(i.createdAt),
        expired: inviteExpired(i.createdAt),
      }))}
      roles={ADMIN_ROLES.map((r) => ({ id: r, label: ROLE_LABELS[r], description: ROLE_DESCRIPTIONS[r] }))}
      matrix={PERMISSION_GROUPS.map((g) => ({
        label: g.label,
        items: g.items.map((p) => ({ label: p.label, roles: ADMIN_ROLES.filter((r) => can(r, p.id)) })),
      }))}
    />
  );
}
