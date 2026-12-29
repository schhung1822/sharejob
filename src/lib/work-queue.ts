import type { Permission } from "@/server/auth/rbac";

/**
 * Các hàng việc đang chờ người quản trị. Một danh sách dùng chung cho hộp "Việc cần xử lý" ở Tổng quan và con số trên
 * menu, để hai nơi không lệch nhau. Thêm hàng chờ mới: thêm một dòng ở đây và cách đếm ở `server/admin/work-queue.ts`.
 * `permission` là quyền XỬ LÝ (không chỉ xem); `badge` trùng `badgeKey` của mục menu trong `config/nav.ts`.
 * Thứ tự là thứ tự ưu tiên hiện ở Tổng quan.
 */
export const WORK_QUEUES = [
  {
    id: "dsr",
    label: "Yêu cầu dữ liệu đang mở",
    href: "/admin/yeu-cau-du-lieu",
    permission: "dsr.manage",
    badge: "dsrOpen",
  },
  {
    id: "jobs",
    label: "Tin tuyển dụng chờ duyệt",
    href: "/admin/tin-tuyen-dung",
    permission: "jobs.moderate",
    badge: "pendingJobs",
  },
  {
    id: "employers",
    label: "Doanh nghiệp chờ xác minh",
    href: "/admin/doanh-nghiep",
    permission: "jobs.moderate",
    badge: "pendingEmployers",
  },
  {
    id: "companyPages",
    label: "Trang công ty chờ duyệt",
    href: "/admin/trang-cong-ty",
    permission: "jobs.moderate",
    badge: "pendingCompanyPages",
  },
  {
    id: "orders",
    label: "Đơn đặt tuyển dụng mới",
    href: "/admin/dat-don",
    permission: "jobs.moderate",
    badge: "newOrders",
  },
  {
    id: "serviceRequests",
    label: "Đề nghị tuyển hộ chờ duyệt",
    href: "/admin/cong-tac-vien?tab=yeu-cau",
    permission: "referrals.manage",
    badge: "pendingReviews",
  },
  {
    id: "headhunt",
    label: "Hồ sơ tuyển hộ chờ duyệt",
    href: "/admin/cong-tac-vien?tab=duyet-ho-so",
    permission: "referrals.manage",
    badge: "pendingReviews",
  },
  {
    id: "collaborators",
    label: "Cộng tác viên chờ duyệt",
    href: "/admin/cong-tac-vien?tab=ctv",
    permission: "referrals.manage",
    badge: "pendingReviews",
  },
  {
    id: "placements",
    label: "Hồ sơ chờ chốt đi làm",
    href: "/admin/cong-tac-vien?tab=chot",
    permission: "referrals.manage",
    badge: "pendingReviews",
  },
  {
    id: "withdrawals",
    label: "Yêu cầu rút tiền chờ chi",
    href: "/admin/cong-tac-vien?tab=rut-tien",
    permission: "referrals.payout",
    badge: "pendingReviews",
  },
  {
    id: "catalog",
    label: "Mục danh mục chờ duyệt",
    href: "/admin/danh-muc?tab=cho-duyet",
    permission: "catalog.manage",
    badge: "pendingCatalog",
  },
  {
    id: "knowledge",
    label: "Bản nháp tri thức chờ duyệt",
    href: "/admin/tri-thuc/nhap-lieu?trang_thai=cho-duyet",
    permission: "knowledge.manage",
    badge: "knowledgeDrafts",
  },
  {
    id: "feedback",
    label: "Phản hồi nội dung mới",
    href: "/admin/phan-hoi?status=open",
    permission: "feedback.manage",
    badge: "newFeedback",
  },
] as const satisfies ReadonlyArray<{
  id: string;
  label: string;
  href: string;
  permission: Permission;
  badge: string;
}>;

export type WorkQueueId = (typeof WORK_QUEUES)[number]["id"];
export type WorkQueue = (typeof WORK_QUEUES)[number] & { count: number };

/** Con số trên menu: cộng các hàng chờ cùng dẫn về một mục. */
export function queueBadges(queues: ReadonlyArray<{ badge: string; count: number }>): Record<string, number> {
  const badges: Record<string, number> = {};
  for (const q of queues) badges[q.badge] = (badges[q.badge] ?? 0) + q.count;
  return badges;
}
