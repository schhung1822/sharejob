import { AppShell } from "@/components/shell/app-shell";
import { requireUser } from "@/server/auth/session";
import { activeAnnouncements } from "@/server/content/announcements";
import { db } from "@/lib/db";
import { getSetting } from "@/server/settings";
import { CookieBanner } from "@/components/cookie-banner";
import { loadConsentScope } from "@/server/tracking/gate";
import { ACCOUNT_ROLES } from "@/lib/account-role";
import { MaintenanceBanner } from "@/components/maintenance-banner";
import { SystemInbox } from "@/components/system-inbox";
import { loadHeadhuntGate } from "@/server/collaborator/headhunt-gate";
import { loadJobAlertGate } from "@/server/collaborator/job-alert";
import { loadIdentityGate } from "@/server/identity/gate";
import { loadTalentPoolGate } from "@/server/talentpool/gate";

export const dynamic = "force-dynamic";

export default async function UserAreaLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireUser();
  const [announcements, cvCount, mcp, cvReview] = await Promise.all([
    // Thông báo dành riêng cho ứng viên chỉ hiện với người có vai trò ứng viên (và quản trị viên)
    activeAnnouncements(viewer.admin || viewer.roles.includes("CANDIDATE") ? "CANDIDATE" : "ALL"),
    db.cvDocument.count({ where: { userId: viewer.id } }),
    getSetting("mcp"),
    getSetting("cvReview"),
  ]);
  // Mục "Xác minh danh tính" của cộng tác viên: hiện khi bước nhập CCCD đang mở, hoặc người này đã nhập (để còn xoá được)
  // Phạm vi mà hộp cookie được ghi nhận: phụ thuộc văn bản đang công bố (xem loadConsentScope)
  const cookieScope = await loadConsentScope().catch(() => 1);
  const [identityGate, identityRow] = await Promise.all([
    viewer.roles.includes("COLLABORATOR") ? loadIdentityGate("collaborator") : null,
    viewer.roles.includes("COLLABORATOR")
      ? db.collaboratorIdentity.findUnique({ where: { userId: viewer.id }, select: { userId: true } })
      : null,
  ]);
  const identity = viewer.roles.includes("COLLABORATOR") && (identityGate?.open === true || identityRow !== null);
  // Link, người đã giới thiệu, hoa hồng chỉ hiện khi đã đăng ký chương trình (các trang đó cần bản đăng ký)
  const referrals =
    viewer.roles.includes("COLLABORATOR") &&
    (await db.collaborator.findUnique({ where: { userId: viewer.id }, select: { userId: true } })) !== null;
  // Kênh Tuyển hộ: hiện khi đang mở, hoặc khi đã có ứng viên giới thiệu qua kênh này (để còn theo dõi được)
  const headhunt =
    referrals &&
    ((await loadHeadhuntGate()).open ||
      (await db.referral.count({ where: { collaboratorId: viewer.id, kind: "HEADHUNT", revokedAt: null } })) > 0);
  // Theo dõi việc: hiện khi tính năng đang mở, hoặc khi người này còn tiêu chí đã lưu (để còn tắt email, xoá được)
  const jobAlert =
    referrals &&
    ((await loadJobAlertGate()).open ||
      (await db.collaboratorJobAlert.findUnique({
        where: { collaboratorId: viewer.id },
        select: { collaboratorId: true },
      })) !== null);
  // Kho ứng viên: hiện khi đang mở, hoặc khi người này còn ở trong kho (để còn rời kho được)
  const talentPool =
    viewer.roles.includes("CANDIDATE") &&
    ((await loadTalentPoolGate()).open ||
      (await db.talentPoolEntry.findUnique({ where: { userId: viewer.id }, select: { id: true } })) !== null);
  return (
    <AppShell
      area="app"
      user={{ name: viewer.name, email: viewer.email, imageUrl: viewer.imageUrl, isAdmin: Boolean(viewer.admin) }}
      permissions={[]}
      badges={{ cvCount }}
      // Quản trị viên xem được mọi khu
      roles={viewer.admin ? [...ACCOUNT_ROLES] : viewer.roles}
      activeRole={viewer.activeRole}
      announcements={announcements.map(({ id, title, level }) => ({ id, title, level }))}
      features={[
        ...(mcp.enabled ? ["mcp"] : []),
        ...(cvReview.enabled ? ["cvReview"] : []),
        "applications",
        ...(identity ? ["identity"] : []),
        ...(referrals ? ["referrals"] : []),
        ...(headhunt ? ["headhunt"] : []),
        ...(jobAlert ? ["jobAlert"] : []),
        ...(talentPool ? ["talentPool"] : []),
      ]}
    >
      <MaintenanceBanner />
      {children}
      {/* Màn hẹp: nằm trên thanh tab ở đáy */}
      <SystemInbox
        audience={viewer.admin || viewer.roles.includes("CANDIDATE") ? "CANDIDATE" : "ALL"}
        className="bottom-24"
      />
      <CookieBanner aboveTabs scope={cookieScope} />
    </AppShell>
  );
}
