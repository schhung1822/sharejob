import {
  Activity01Icon,
  Agreement01Icon,
  AiBrain01Icon,
  Bookmark01Icon,
  Briefcase01Icon,
  Building03Icon,
  TaskDone01Icon,
  DashboardSquare01Icon,
  File01Icon,
  Files01Icon,
  FilterIcon,
  Home01Icon,
  InboxIcon,
  Key01Icon,
  LicenseIcon,
  ListViewIcon,
  Mail01Icon,
  Megaphone01Icon,
  Money03Icon,
  Menu01Icon,
  Notification01Icon,
  Radar01Icon,
  PaintBoardIcon,
  PlugSocketIcon,
  SecurityCheckIcon,
  SentIcon,
  Settings01Icon,
  CheckmarkBadge01Icon,
  ShieldUserIcon,
  SparklesIcon,
  Tag01Icon,
  UserIcon,
  UserCircleIcon,
  RefreshIcon,
  GoogleIcon,
  UserMultipleIcon,
  UserSearch01Icon,
  Layers01Icon,
  LayoutGridIcon,
  NoteEditIcon,
  Comment01Icon,
  ChartHistogramIcon,
  Globe02Icon,
  Link01Icon,
  AiNetworkIcon,
  BookOpen01Icon,
  DatabaseImportIcon,
  SquareLock02Icon,
  Settings02Icon,
  Activity03Icon,
  BookEditIcon,
  Target02Icon,
  ClipboardIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import type { Permission } from "@/server/auth/rbac";
import type { AccountRole } from "@/lib/account-role";

export type NavItem = {
  title: string;
  href: string;
  icon: IconSvgElement;
  permission?: Permission;
  /** khoá trang hướng dẫn (HelpArticle.routeKey) */
  helpKey?: string;
  exact?: boolean;
  badgeKey?: string;
  /** Chỉ hiện khi tính năng này đang bật (AppShell `features`) */
  feature?: "mcp" | "cvReview" | "applications" | "identity" | "referrals" | "headhunt" | "jobAlert" | "talentPool";
};

export type NavGroup = { label?: string; items: NavItem[] };

/** Bài hướng dẫn của ba trang chung nói về hồ sơ CV nên chỉ gắn cho khu ứng viên; khu khác dùng bài mặc định của khu. */
const accountGroup = (candidate: boolean): NavGroup => ({
  label: "Tài khoản",
  items: [
    {
      title: "Tài khoản của tôi",
      href: "/app/tai-khoan",
      icon: UserCircleIcon,
      helpKey: candidate ? "candidate.account" : undefined,
    },
    {
      title: "Thông báo",
      href: "/app/thong-bao",
      icon: Notification01Icon,
      helpKey: candidate ? "candidate.notifications" : undefined,
    },
    {
      title: "Quyền dữ liệu",
      href: "/app/quyen-du-lieu",
      icon: SecurityCheckIcon,
      helpKey: candidate ? "candidate.privacy" : undefined,
    },
  ],
});

export const CANDIDATE_NAV: NavGroup[] = [
  {
    label: "Ứng viên",
    items: [
      { title: "Trang chủ", href: "/app", icon: Home01Icon, exact: true, helpKey: "candidate.home" },
      { title: "Tạo CV", href: "/app/tao-cv", icon: SparklesIcon, helpKey: "candidate.create" },
      { title: "Thư viện mẫu CV", href: "/app/mau-cv", icon: LayoutGridIcon },
      { title: "CV của tôi", href: "/app/cv", icon: File01Icon, helpKey: "candidate.cvs", badgeKey: "cvCount" },
      { title: "Việc phù hợp", href: "/app/viec-phu-hop", icon: Target02Icon },
      { title: "Việc đã lưu", href: "/app/viec-da-luu", icon: Bookmark01Icon },
      { title: "Việc đã ứng tuyển", href: "/app/ung-tuyen", icon: SentIcon, feature: "applications" },
      { title: "Chấm CV", href: "/app/cham-cv", icon: TaskDone01Icon, feature: "cvReview" },
      { title: "Hồ sơ", href: "/app/ho-so", icon: UserIcon, helpKey: "candidate.profile" },
      { title: "Kho ứng viên", href: "/app/kho-ung-vien", icon: UserSearch01Icon, feature: "talentPool" },
      {
        title: "Kết nối AI",
        href: "/app/ket-noi-ai",
        icon: AiNetworkIcon,
        helpKey: "candidate.mcp",
        feature: "mcp",
      },
    ],
  },
  accountGroup(true),
];

export const EMPLOYER_NAV: NavGroup[] = [
  {
    label: "Doanh nghiệp",
    items: [
      { title: "Tổng quan", href: "/app/doanh-nghiep", icon: Home01Icon, exact: true, helpKey: "employer.home" },
      { title: "Tin tuyển dụng", href: "/app/tin-tuyen-dung", icon: Briefcase01Icon, helpKey: "employer.postings" },
      { title: "Hồ sơ ứng tuyển", href: "/app/doanh-nghiep/ho-so", icon: InboxIcon },
      {
        title: "Trang công ty",
        href: "/app/doanh-nghiep/trang-cong-ty",
        icon: Building03Icon,
        helpKey: "employer.page",
      },
      { title: "Thống kê", href: "/app/doanh-nghiep/thong-ke", icon: Activity01Icon },
      { title: "Xác minh doanh nghiệp", href: "/app/doanh-nghiep/xac-minh", icon: ShieldUserIcon },
    ],
  },
  accountGroup(false),
];

export const COLLABORATOR_NAV: NavGroup[] = [
  {
    label: "Cộng tác viên",
    items: [
      { title: "Tổng quan", href: "/app/cong-tac-vien", icon: Home01Icon, exact: true, helpKey: "collaborator.home" },
      // Tiêu chí theo dõi dùng chung cho hai kênh; hiện khi tính năng đang mở, hoặc người này còn tiêu chí đã lưu
      { title: "Theo dõi việc", href: "/app/cong-tac-vien/theo-doi", icon: Radar01Icon, feature: "jobAlert" },
    ],
  },
  // Hai cách làm tách riêng (mời đúng người · chia sẻ link), dùng chung hạng, hoa hồng và ví
  {
    label: "Tuyển hộ",
    items: [
      {
        title: "Việc tuyển hộ",
        href: "/app/cong-tac-vien/tuyen-ho",
        icon: Target02Icon,
        feature: "headhunt",
        helpKey: "collaborator.headhunt",
      },
      {
        title: "Ứng viên của tôi",
        href: "/app/cong-tac-vien/ung-vien",
        icon: UserMultipleIcon,
        feature: "headhunt",
        helpKey: "collaborator.headhunt",
      },
    ],
  },
  {
    label: "Chia sẻ link",
    items: [
      { title: "Việc để chia sẻ", href: "/app/cong-tac-vien/viec-lam", icon: Briefcase01Icon },
      { title: "Link và hiệu quả", href: "/app/cong-tac-vien/link", icon: Link01Icon, feature: "referrals" },
      { title: "Ứng viên từ link", href: "/app/cong-tac-vien/gioi-thieu", icon: SentIcon, feature: "referrals" },
    ],
  },
  {
    label: "Thu nhập",
    items: [
      { title: "Hoa hồng", href: "/app/cong-tac-vien/hoa-hong", icon: Money03Icon, feature: "referrals" },
      {
        title: "Ví hoa hồng",
        href: "/app/cong-tac-vien/vi",
        icon: Wallet01Icon,
        feature: "referrals",
        helpKey: "collaborator.wallet",
      },
      // Chỉ hiện khi bước nhập CCCD đang mở (hoặc người dùng đã nhập, để còn xoá được)
      { title: "Xác minh danh tính", href: "/app/cong-tac-vien/danh-tinh", icon: ShieldUserIcon, feature: "identity" },
    ],
  },
  accountGroup(false),
];

/** Menu của từng khu người dùng */
export const ROLE_NAV: Record<AccountRole, NavGroup[]> = {
  CANDIDATE: CANDIDATE_NAV,
  EMPLOYER: EMPLOYER_NAV,
  COLLABORATOR: COLLABORATOR_NAV,
};

/** Menu khi tài khoản chưa chọn vai trò nào: chỉ còn các trang chung */
export const NO_ROLE_NAV: NavGroup[] = [accountGroup(false)];

/** Tab đáy trên điện thoại: 4 mục đầu tiên đang mở cho người dùng + "Menu" */
export const ROLE_TABS: Record<AccountRole, { title: string; href: string; icon: IconSvgElement; exact?: boolean }[]> =
  {
    CANDIDATE: [
      { title: "Trang chủ", href: "/app", icon: Home01Icon, exact: true },
      { title: "Tạo CV", href: "/app/tao-cv", icon: SparklesIcon },
      { title: "CV của tôi", href: "/app/cv", icon: File01Icon },
      { title: "Hồ sơ", href: "/app/ho-so", icon: UserIcon },
    ],
    EMPLOYER: [
      { title: "Tổng quan", href: "/app/doanh-nghiep", icon: Home01Icon, exact: true },
      { title: "Tin đăng", href: "/app/tin-tuyen-dung", icon: Briefcase01Icon },
      { title: "Thông báo", href: "/app/thong-bao", icon: Notification01Icon },
      { title: "Tài khoản", href: "/app/tai-khoan", icon: UserCircleIcon },
    ],
    COLLABORATOR: [
      { title: "Tổng quan", href: "/app/cong-tac-vien", icon: Home01Icon, exact: true },
      { title: "Tuyển hộ", href: "/app/cong-tac-vien/tuyen-ho", icon: Target02Icon },
      { title: "Ứng viên", href: "/app/cong-tac-vien/ung-vien", icon: UserMultipleIcon },
      { title: "Chia sẻ", href: "/app/cong-tac-vien/viec-lam", icon: Link01Icon },
      // Thế chỗ hai tab Tuyển hộ khi kênh đó (hoặc cả chương trình) chưa mở
      { title: "Ví", href: "/app/cong-tac-vien/vi", icon: Wallet01Icon },
      { title: "Hoa hồng", href: "/app/cong-tac-vien/hoa-hong", icon: Money03Icon },
      { title: "Thông báo", href: "/app/thong-bao", icon: Notification01Icon },
      { title: "Tài khoản", href: "/app/tai-khoan", icon: UserCircleIcon },
    ],
  };

export const ADMIN_NAV: NavGroup[] = [
  {
    items: [
      {
        title: "Tổng quan",
        href: "/admin",
        icon: DashboardSquare01Icon,
        exact: true,
        permission: "dashboard.view",
        helpKey: "admin.dashboard",
      },
    ],
  },
  {
    label: "Phân tích",
    items: [
      {
        title: "Phân tích truy cập",
        href: "/admin/phan-tich",
        icon: ChartHistogramIcon,
        permission: "dashboard.view",
        helpKey: "admin.analytics",
      },
      {
        title: "Nguồn đăng ký",
        href: "/admin/phan-tich/nguon",
        icon: Globe02Icon,
        permission: "dashboard.view",
        helpKey: "admin.sources",
      },
    ],
  },
  {
    label: "Người dùng",
    items: [
      {
        title: "Người dùng",
        href: "/admin/nguoi-dung",
        icon: UserMultipleIcon,
        permission: "candidates.view",
        helpKey: "admin.candidates",
      },
      { title: "CV & JD", href: "/admin/cv", icon: Files01Icon, permission: "cv.view", helpKey: "admin.cvs" },
      {
        title: "Khảo sát",
        href: "/admin/khao-sat",
        icon: ClipboardIcon,
        permission: "surveys.view",
        helpKey: "admin.surveys",
      },
      {
        title: "Yêu cầu dữ liệu",
        href: "/admin/yeu-cau-du-lieu",
        icon: ShieldUserIcon,
        permission: "dsr.manage",
        helpKey: "admin.dsr",
        badgeKey: "dsrOpen",
      },
      {
        title: "Phản hồi nội dung",
        href: "/admin/phan-hoi",
        icon: Comment01Icon,
        permission: "feedback.manage",
        helpKey: "admin.feedback",
        badgeKey: "newFeedback",
      },
    ],
  },
  {
    label: "Tuyển dụng",
    items: [
      {
        title: "Tin tuyển dụng",
        href: "/admin/tin-tuyen-dung",
        icon: Briefcase01Icon,
        permission: "jobs.view",
        badgeKey: "pendingJobs",
      },
      {
        title: "Xác minh doanh nghiệp",
        href: "/admin/doanh-nghiep",
        icon: CheckmarkBadge01Icon,
        permission: "jobs.view",
        badgeKey: "pendingEmployers",
      },
      {
        title: "Trang công ty",
        href: "/admin/trang-cong-ty",
        icon: Building03Icon,
        permission: "jobs.view",
        badgeKey: "pendingCompanyPages",
      },
      {
        title: "Cộng tác viên",
        href: "/admin/cong-tac-vien",
        icon: UserMultipleIcon,
        permission: "referrals.view",
        badgeKey: "pendingReviews",
      },
      {
        title: "Kho ứng viên",
        href: "/admin/kho-ung-vien",
        icon: UserSearch01Icon,
        permission: "talentpool.view",
      },
      {
        title: "Đơn đặt tuyển dụng",
        href: "/admin/dat-don",
        icon: InboxIcon,
        permission: "jobs.view",
        badgeKey: "newOrders",
      },
    ],
  },
  {
    label: "Gửi tin",
    items: [
      {
        title: "Chiến dịch",
        href: "/admin/chien-dich",
        icon: SentIcon,
        permission: "campaigns.send",
        helpKey: "admin.campaigns",
      },
      {
        title: "Phân khúc",
        href: "/admin/phan-khuc",
        icon: FilterIcon,
        permission: "campaigns.send",
        helpKey: "admin.segments",
      },
      {
        title: "Mẫu tin",
        href: "/admin/mau-tin",
        icon: Mail01Icon,
        permission: "messaging.config",
        helpKey: "admin.templates",
      },
      {
        title: "Kênh gửi",
        href: "/admin/kenh-gui",
        icon: PlugSocketIcon,
        permission: "messaging.config",
        helpKey: "admin.channels",
      },
    ],
  },
  {
    label: "Nội dung",
    items: [
      {
        title: "Nhà cung cấp AI",
        href: "/admin/ai",
        icon: AiBrain01Icon,
        permission: "ai.config",
        helpKey: "admin.ai",
      },
      {
        title: "Prompt AI",
        href: "/admin/ai/prompt",
        icon: NoteEditIcon,
        permission: "ai.config",
        helpKey: "admin.prompts",
      },
      {
        title: "Nhật ký AI",
        href: "/admin/ai/nhat-ky",
        icon: Activity01Icon,
        permission: "ai.config",
        helpKey: "admin.ailogs",
      },
      {
        title: "Mẫu CV",
        href: "/admin/mau-cv",
        icon: PaintBoardIcon,
        permission: "templates.manage",
        helpKey: "admin.cvtemplates",
      },
      {
        title: "Danh mục",
        href: "/admin/danh-muc",
        icon: Layers01Icon,
        permission: "catalog.manage",
        helpKey: "admin.catalog",
        badgeKey: "pendingCatalog",
      },
      {
        title: "Thẻ người dùng",
        href: "/admin/the",
        icon: Tag01Icon,
        permission: "candidates.edit",
        helpKey: "admin.tags",
      },
      {
        title: "Thông báo & hướng dẫn",
        href: "/admin/noi-dung",
        icon: Megaphone01Icon,
        permission: "content.manage",
        helpKey: "admin.content",
      },
      {
        title: "Cẩm nang",
        href: "/admin/cam-nang",
        icon: BookEditIcon,
        permission: "content.manage",
        helpKey: "admin.handbook",
      },
      {
        title: "Đối tác",
        href: "/admin/doi-tac",
        icon: Agreement01Icon,
        permission: "content.manage",
        helpKey: "admin.partners",
      },
    ],
  },
  {
    label: "MCP & tri thức",
    items: [
      {
        title: "Kho tri thức",
        href: "/admin/tri-thuc",
        icon: BookOpen01Icon,
        permission: "knowledge.manage",
        helpKey: "admin.knowledge",
      },
      {
        title: "Nhập liệu bằng AI",
        href: "/admin/tri-thuc/nhap-lieu",
        icon: DatabaseImportIcon,
        permission: "knowledge.manage",
        helpKey: "admin.knowledgeIngest",
        badgeKey: "knowledgeDrafts",
      },
      {
        title: "Khoá MCP",
        href: "/admin/mcp",
        icon: SquareLock02Icon,
        permission: "mcp.view",
        helpKey: "admin.mcpKeys",
      },
      {
        title: "Nhật ký MCP",
        href: "/admin/mcp/nhat-ky",
        icon: Activity03Icon,
        permission: "mcp.view",
        helpKey: "admin.mcpLogs",
      },
      {
        title: "Cài đặt MCP",
        href: "/admin/mcp/cai-dat",
        icon: Settings02Icon,
        permission: "mcp.manage",
        helpKey: "admin.mcpSettings",
      },
    ],
  },
  {
    label: "Hệ thống",
    items: [
      {
        title: "Chính sách",
        href: "/admin/chinh-sach",
        icon: LicenseIcon,
        permission: "legal.manage",
        helpKey: "admin.legal",
      },
      {
        title: "Quản trị viên",
        href: "/admin/quan-tri-vien",
        icon: Key01Icon,
        permission: "admins.manage",
        helpKey: "admin.admins",
      },
      {
        title: "Nhật ký kiểm toán",
        href: "/admin/nhat-ky",
        icon: ListViewIcon,
        permission: "audit.view",
        helpKey: "admin.audit",
      },
      {
        title: "Theo dõi & chuyển đổi",
        href: "/admin/theo-doi",
        icon: Link01Icon,
        permission: "settings.manage",
        helpKey: "admin.tracking",
      },
      {
        title: "Cài đặt",
        href: "/admin/cai-dat",
        icon: Settings01Icon,
        permission: "settings.manage",
        helpKey: "admin.settings",
      },
      {
        title: "Đăng nhập Google",
        href: "/admin/dang-nhap-google",
        icon: GoogleIcon,
        permission: "settings.manage",
        helpKey: "admin.googleAuth",
      },
      {
        title: "Cập nhật hệ thống",
        href: "/admin/cap-nhat",
        icon: RefreshIcon,
        permission: "system.update",
        helpKey: "admin.update",
      },
    ],
  },
];

export const ADMIN_TABS = [
  { title: "Tổng quan", href: "/admin", icon: DashboardSquare01Icon, exact: true },
  { title: "Người dùng", href: "/admin/nguoi-dung", icon: UserMultipleIcon },
  { title: "Chiến dịch", href: "/admin/chien-dich", icon: SentIcon },
  { title: "AI", href: "/admin/ai", icon: AiBrain01Icon },
  // Cho vai trò không có đủ các mục trên: thanh lấy 4 mục đầu mà vai trò được xem
  { title: "Tin tuyển", href: "/admin/tin-tuyen-dung", icon: Briefcase01Icon },
  { title: "Cộng tác viên", href: "/admin/cong-tac-vien", icon: UserMultipleIcon },
  { title: "Cẩm nang", href: "/admin/cam-nang", icon: BookEditIcon },
];

export const MENU_ICON = Menu01Icon;
