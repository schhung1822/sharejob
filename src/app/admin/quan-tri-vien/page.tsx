import { db } from "@/lib/db";
import { decryptOptional } from "@/lib/crypto";
import { requireAdmin } from "@/server/auth/session";
import { ROLE_LABELS, ROLE_PERMISSIONS } from "@/server/auth/rbac";
import { formatDate, formatRelative } from "@/lib/format";
import { inviteExpired } from "@/server/auth/login";
import { AdminsManager } from "./admins-client";

export const metadata = { title: "Quản trị viên" };
export const dynamic = "force-dynamic";

const PERM_LABELS: Record<string, string> = {
  "dashboard.view": "Xem tổng quan",
  "candidates.view": "Xem ứng viên",
  "candidates.viewPii": "Xem đầy đủ thông tin cá nhân",
  "candidates.edit": "Gắn thẻ, khoá tài khoản",
  "candidates.delete": "Xoá ứng viên",
  "candidates.export": "Xuất dữ liệu",
  "cv.view": "Xem CV & JD",
  "feedback.manage": "Xử lý phản hồi",
  "dsr.manage": "Xử lý yêu cầu dữ liệu",
  "campaigns.send": "Gửi chiến dịch",
  "messaging.config": "Cấu hình gửi tin",
  "ai.config": "Cấu hình AI",
  "templates.manage": "Quản lý mẫu CV",
  "catalog.manage": "Quản lý danh mục",
  "legal.manage": "Quản lý chính sách",
  "content.manage": "Thông báo & hướng dẫn",
  "admins.manage": "Quản lý quản trị viên",
  "settings.manage": "Cài đặt hệ thống",
  "audit.view": "Xem nhật ký kiểm toán",
  "system.update": "Cập nhật hệ thống",
  "knowledge.manage": "Quản lý kho tri thức",
  "knowledge.publishCompany": "Xuất bản thông tin về công ty",
  "mcp.view": "Xem khoá & nhật ký MCP, tạm khoá key",
  "mcp.manage": "Quản lý MCP (thu hồi key, hạn mức, cài đặt)",
};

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
      roles={(["OWNER", "ADMIN", "SUPPORT", "VIEWER"] as const).map((r) => ({
        id: r,
        label: ROLE_LABELS[r],
        perms: Array.from(ROLE_PERMISSIONS[r]).map((p) => PERM_LABELS[p] ?? p),
      }))}
    />
  );
}
