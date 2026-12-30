/** Hằng số dùng chung cho admin (không đặt trong file "use server"). */
export const TAG_COLORS = ["neutral", "red", "orange", "amber", "emerald", "teal", "blue", "violet", "pink"] as const;
export type TagColor = (typeof TAG_COLORS)[number];

export const TAG_COLOR_CLASSES: Record<TagColor, string> = {
  neutral: "bg-muted text-foreground/80",
  red: "bg-red-500/12 text-red-700 dark:text-red-300",
  orange: "bg-orange-500/12 text-orange-700 dark:text-orange-300",
  amber: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  emerald: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  teal: "bg-teal-500/12 text-teal-700 dark:text-teal-300",
  blue: "bg-blue-500/12 text-blue-700 dark:text-blue-300",
  violet: "bg-violet-500/12 text-violet-700 dark:text-violet-300",
  pink: "bg-pink-500/12 text-pink-700 dark:text-pink-300",
};

export const TAG_COLOR_LABELS: Record<TagColor, string> = {
  neutral: "Xám",
  red: "Đỏ",
  orange: "Cam",
  amber: "Vàng",
  emerald: "Xanh lá",
  teal: "Xanh ngọc",
  blue: "Xanh dương",
  violet: "Tím",
  pink: "Hồng",
};

export const FEEDBACK_STATUSES = ["open", "reviewing", "resolved", "dismissed"] as const;
export const FEEDBACK_LABELS: Record<(typeof FEEDBACK_STATUSES)[number], string> = {
  open: "Mới",
  reviewing: "Đang xem xét",
  resolved: "Đã xử lý",
  dismissed: "Bỏ qua",
};

export const CV_STATUS_LABELS: Record<string, string> = {
  PENDING: "Chờ xử lý",
  ANALYZING: "Đang phân tích",
  WAITING_TEMPLATE: "Chờ chọn mẫu",
  BUILDING: "Đang tạo",
  READY: "Hoàn tất",
  FAILED: "Lỗi",
};

export const CONSENT_LABELS: Record<string, string> = {
  TERMS: "Điều khoản dịch vụ",
  PRIVACY: "Chính sách bảo mật",
  AGE_16: "Xác nhận đủ 16 tuổi",
  AGE_18: "Xác nhận đủ 18 tuổi (cộng tác viên)",
  SURVEY_RESPONSE: "Lưu câu trả lời khảo sát",
  MARKETING_EMAIL: "Nhận email giới thiệu",
  MARKETING_ZNS: "Nhận tin Zalo (ZNS)",
  PHONE_VERIFICATION: "Xác minh số điện thoại",
  MARKETING_PERSONALIZED: "Tin theo nhu cầu tìm việc",
  JOB_POSTING_PUBLIC: "Hiển thị công khai tin tuyển dụng",
  COMPANY_PAGE_PUBLIC: "Hiển thị công khai trang giới thiệu công ty",
  PARTNER_STATS: "Được tính vào số liệu gửi đối tác",
  APPLICATION_SHARE: "Chia sẻ CV khi ứng tuyển",
  APPLICATION_RECEIVER: "Cam kết xử lý hồ sơ ứng viên",
  EMPLOYER_COMMITMENT: "Cam kết khi xác minh doanh nghiệp",
  HOUSEHOLD_ID: "Lưu số CCCD của chủ hộ kinh doanh",
  COLLABORATOR_ID: "Lưu họ tên và số CCCD của cộng tác viên",
  COLLABORATOR_PAYEE: "Lưu tài khoản ngân hàng nhận hoa hồng",
  COLLABORATOR_JOB_ALERT: "Nhận email báo việc mới (cộng tác viên)",
  TALENT_POOL: "Tham gia kho ứng viên",
};
