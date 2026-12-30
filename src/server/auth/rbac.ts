import type { AdminRole } from "@prisma/client";

/**
 * Quyền quản trị, xếp theo nhóm công việc. Đây là nguồn duy nhất: thêm quyền mới thì thêm vào đúng nhóm kèm nhãn tiếng
 * Việt, trang Admin › Quản trị viên tự hiện trong bảng quyền.
 */
export const PERMISSION_GROUPS = [
  {
    label: "Chung",
    items: [{ id: "dashboard.view", label: "Xem tổng quan và phân tích truy cập" }],
  },
  {
    label: "Người dùng",
    items: [
      { id: "candidates.view", label: "Xem danh sách và chi tiết người dùng" },
      { id: "candidates.viewPii", label: "Xem đủ email, số điện thoại, hồ sơ (không có thì bị che)" },
      { id: "candidates.edit", label: "Gắn thẻ, khoá tài khoản, mở hoặc đổi vai trò" },
      { id: "candidates.delete", label: "Xoá người dùng" },
      { id: "candidates.export", label: "Xuất danh sách ra CSV" },
      { id: "cv.view", label: "Xem CV và JD đã tạo" },
      { id: "surveys.view", label: "Xem kết quả khảo sát" },
      { id: "surveys.manage", label: "Sửa câu hỏi khảo sát" },
      { id: "feedback.manage", label: "Xử lý phản hồi nội dung" },
      { id: "dsr.manage", label: "Xử lý yêu cầu quyền dữ liệu" },
      // Số CCCD (hộ kinh doanh, cộng tác viên): chỉ chủ sở hữu, mỗi lần xem ghi nhật ký và cần mã 2FA
      { id: "identity.view", label: "Xem số CCCD để đối chiếu" },
    ],
  },
  {
    label: "Tuyển dụng",
    items: [
      { id: "jobs.view", label: "Xem tin, doanh nghiệp, đơn đặt tuyển dụng" },
      { id: "jobs.moderate", label: "Duyệt tin và xác minh doanh nghiệp" },
      // CV của tin sharejob.vn nhận hồ sơ thay doanh nghiệp chưa có tài khoản (mỗi lần xem ghi nhật ký)
      { id: "applications.handle", label: "Xem CV của tin sharejob.vn nhận hồ sơ thay" },
      // Kho ứng viên: hồ sơ của người đã đồng ý để sharejob.vn giới thiệu việc (mỗi lần mở ghi nhật ký, có hạn mức ngày)
      { id: "talentpool.view", label: "Xem kho ứng viên và mở hồ sơ" },
    ],
  },
  {
    label: "Cộng tác viên và hoa hồng",
    items: [
      { id: "referrals.view", label: "Xem cộng tác viên và hoa hồng" },
      { id: "referrals.manage", label: "Duyệt cộng tác viên, duyệt hồ sơ, chốt đi làm" },
      { id: "referrals.payout", label: "Ghi đã thu phí, chi hoa hồng, xem tài khoản nhận tiền" },
    ],
  },
  {
    label: "Nội dung và gửi tin",
    items: [
      { id: "content.manage", label: "Thông báo, hướng dẫn, cẩm nang" },
      { id: "templates.manage", label: "Mẫu CV" },
      { id: "catalog.manage", label: "Danh mục trường, lĩnh vực, kỹ năng" },
      { id: "knowledge.manage", label: "Kho tri thức" },
      { id: "knowledge.publishCompany", label: "Xuất bản thông tin về công ty" },
      { id: "campaigns.send", label: "Tạo phân khúc và gửi chiến dịch" },
    ],
  },
  {
    label: "Hệ thống",
    items: [
      { id: "messaging.config", label: "Kênh gửi và mẫu tin" },
      { id: "ai.config", label: "Nhà cung cấp AI và prompt" },
      { id: "mcp.view", label: "Xem khoá và nhật ký MCP, tạm khoá" },
      { id: "mcp.manage", label: "Thu hồi khoá, cài đặt MCP" },
      { id: "settings.manage", label: "Cài đặt chung" },
      { id: "audit.view", label: "Xem nhật ký kiểm toán" },
      { id: "legal.manage", label: "Soạn và công bố chính sách" },
      { id: "admins.manage", label: "Mời, đổi vai trò, gỡ quản trị viên" },
      { id: "system.update", label: "Cập nhật hệ thống" },
    ],
  },
] as const;

export type Permission = (typeof PERMISSION_GROUPS)[number]["items"][number]["id"];

export const PERMISSIONS: readonly Permission[] = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.id));

/** Chỉ chủ sở hữu: quyết định pháp lý, người có quyền, máy chủ và số CCCD. */
const OWNER_ONLY: readonly Permission[] = ["admins.manage", "legal.manage", "system.update", "identity.view"];

/**
 * Chia theo công việc, mỗi tài khoản một vai trò. Hai ranh giới cần giữ khi sửa:
 * - Người chốt "đã đi làm" (`referrals.manage`) không phải người chi tiền (`referrals.payout`); chỉ chủ sở hữu có cả hai.
 * - Quyền xem đủ thông tin cá nhân chỉ cấp cho vai trò phải liên hệ hoặc đối chiếu với người dùng.
 */
export const ROLE_PERMISSIONS: Record<AdminRole, ReadonlySet<Permission>> = {
  OWNER: new Set(PERMISSIONS),
  ADMIN: new Set(PERMISSIONS.filter((p) => !OWNER_ONLY.includes(p) && p !== "referrals.payout")),
  RECRUITER: new Set<Permission>([
    "dashboard.view",
    "candidates.viewPii",
    "jobs.view",
    "jobs.moderate",
    "applications.handle",
    "talentpool.view",
    "referrals.view",
    "referrals.manage",
  ]),
  FINANCE: new Set<Permission>(["dashboard.view", "referrals.view", "referrals.payout"]),
  SUPPORT: new Set<Permission>([
    "dashboard.view",
    "candidates.view",
    "candidates.viewPii",
    "candidates.edit",
    "cv.view",
    "surveys.view",
    "feedback.manage",
    "dsr.manage",
    "jobs.view",
    "referrals.view",
    "mcp.view",
  ]),
  CONTENT: new Set<Permission>([
    "dashboard.view",
    "surveys.view",
    "content.manage",
    "templates.manage",
    "catalog.manage",
    "knowledge.manage",
    "campaigns.send",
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

/** Thứ tự hiển thị ở mọi nơi (bảng quyền, ô chọn vai trò). */
export const ADMIN_ROLES = [
  "OWNER",
  "ADMIN",
  "RECRUITER",
  "FINANCE",
  "SUPPORT",
  "CONTENT",
  "VIEWER",
] as const satisfies readonly AdminRole[];

export const ROLE_LABELS: Record<AdminRole, string> = {
  OWNER: "Chủ sở hữu",
  ADMIN: "Quản lý vận hành",
  RECRUITER: "Tuyển dụng",
  FINANCE: "Kế toán",
  SUPPORT: "Chăm sóc người dùng",
  CONTENT: "Nội dung",
  VIEWER: "Chỉ xem",
};

export const ROLE_DESCRIPTIONS: Record<AdminRole, string> = {
  OWNER: "Toàn quyền. Người duy nhất phân quyền, công bố chính sách, xem số CCCD và cập nhật hệ thống.",
  ADMIN: "Điều hành hằng ngày và cài đặt hệ thống. Không chi tiền, không phân quyền.",
  RECRUITER: "Duyệt tin, xác minh doanh nghiệp, duyệt cộng tác viên và chốt đi làm. Không chi tiền.",
  FINANCE: "Ghi đã thu phí, xử lý yêu cầu rút tiền và chi hoa hồng. Không chốt đi làm.",
  SUPPORT: "Hỗ trợ người dùng: tài khoản, vai trò, phản hồi, yêu cầu dữ liệu. Không xoá, không xuất dữ liệu.",
  CONTENT: "Cẩm nang, thông báo, mẫu CV, danh mục và chiến dịch gửi tin. Không xem danh sách người dùng.",
  VIEWER: "Theo dõi số liệu và danh sách, thông tin liên hệ bị che. Không sửa được gì.",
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
] as const satisfies readonly Permission[];
