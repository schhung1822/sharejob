import type { AdminRole } from "@prisma/client";

export const PERMISSIONS = [
  "dashboard.view",
  "candidates.view",
  "candidates.viewPii",
  "candidates.edit",
  "candidates.delete",
  "candidates.export",
  "cv.view",
  "feedback.manage",
  "dsr.manage",
  "campaigns.send",
  "messaging.config",
  "ai.config",
  "templates.manage",
  "catalog.manage",
  "legal.manage",
  "content.manage",
  "admins.manage",
  "settings.manage",
  "audit.view",
  "system.update",
  "knowledge.manage",
  "knowledge.publishCompany",
  "mcp.view",
  "mcp.manage",
  "jobs.view",
  "jobs.moderate",
  /** Xem và xử lý CV của tin sharejob.vn nhận hồ sơ thay doanh nghiệp chưa có tài khoản (mỗi lần xem ghi nhật ký) */
  "applications.handle",
  "surveys.view",
  "surveys.manage",
  /** Cộng tác viên: xem; duyệt, mở tuyển hộ, chốt đi làm; ghi nhận tiền (cần mã 2FA khi chi) */
  "referrals.view",
  "referrals.manage",
  "referrals.payout",
  /** Xem số CCCD (hộ kinh doanh, cộng tác viên) và xử lý hồ sơ hộ kinh doanh: chỉ chủ sở hữu, mỗi lần xem ghi nhật ký và cần mã 2FA */
  "identity.view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL = new Set<Permission>(PERMISSIONS);

export const ROLE_PERMISSIONS: Record<AdminRole, Set<Permission>> = {
  OWNER: ALL,
  ADMIN: new Set(
    PERMISSIONS.filter(
      (p) => p !== "admins.manage" && p !== "legal.manage" && p !== "system.update" && p !== "identity.view",
    ),
  ),
  SUPPORT: new Set<Permission>([
    "dashboard.view",
    "candidates.view",
    "candidates.viewPii",
    "candidates.edit",
    "cv.view",
    "feedback.manage",
    "dsr.manage",
    "catalog.manage",
    "knowledge.manage",
    "mcp.view",
    "jobs.view",
    "jobs.moderate",
    "surveys.view",
    "referrals.view",
    "referrals.manage",
  ]),
  VIEWER: new Set<Permission>([
    "dashboard.view",
    "candidates.view",
    "cv.view",
    "jobs.view",
    "surveys.view",
    "referrals.view",
  ]),
};

export const ROLE_LABELS: Record<AdminRole, string> = {
  OWNER: "Chủ sở hữu",
  ADMIN: "Quản trị",
  SUPPORT: "Hỗ trợ",
  VIEWER: "Chỉ xem",
};

export function can(role: AdminRole | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].has(permission);
}

/** Các thao tác bắt buộc nhập mã 2FA (xác thực lại). */
export const SENSITIVE_ACTIONS = [
  "candidates.delete",
  "candidates.export",
  "campaigns.send",
  "ai.config",
  "messaging.config",
  "admins.manage",
  "system.update",
  "identity.view",
  "referrals.payout",
] as const;
