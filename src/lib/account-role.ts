/**
 * Vai trò tài khoản: mỗi vai trò có một khu quản trị riêng. Người dùng tự đăng ký được MỘT vai trò (chọn lúc đầu).
 * Muốn mở thêm vai trò khác hoặc đổi vai trò thì liên hệ sharejob.vn: quản trị viên hoặc "mở thêm" một vai trò cụ thể
 * (`User.grantedRoles`, người dùng tự xác nhận ở trang chọn vai trò), hoặc gỡ vai trò cũ để người dùng chọn lại.
 * Quản trị viên vào được cả ba khu mà không cần vai trò.
 * Module thường (không "use client") vì dùng ở cả máy chủ lẫn thanh điều hướng.
 */
/**
 * Bản Điều khoản dịch vụ và Chính sách bảo mật tối thiểu (đã công bố) để nhận đăng ký cộng tác viên: bản này có mục 2.4
 * (điều kiện đủ 18 tuổi, đăng ký trước chưa phát sinh quyền nhận hoa hồng). Thấp hơn thì chặn, tránh ghi nhận xác nhận
 * tuổi với văn bản chưa nói gì về việc đó.
 */
export const COLLABORATOR_MIN_DOC_VERSION = "1.5.0";
export const COLLABORATOR_DOCS_OUTDATED_MESSAGE =
  "Hiện chưa nhận đăng ký cộng tác viên được vì Điều khoản dịch vụ và Chính sách bảo mật đang được cập nhật. Bạn quay lại sau nhé.";

export const ACCOUNT_ROLES = ["CANDIDATE", "EMPLOYER", "COLLABORATOR"] as const;
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

export const ROLE_INFO: Record<
  AccountRole,
  {
    label: string;
    /** Dùng trên URL của trang chọn vai trò */
    slug: string;
    /** Trang đầu của khu */
    home: string;
    areaLabel: string;
    summary: string;
    /** Việc làm được trong khu này ở bản hiện tại - không liệt kê thứ chưa có */
    features: readonly string[];
  }
> = {
  CANDIDATE: {
    label: "Ứng viên",
    slug: "ung-vien",
    home: "/app",
    areaLabel: "Khu ứng viên",
    summary: "Bạn đang tìm việc hoặc muốn chuẩn bị hồ sơ.",
    features: ["Tạo CV theo mô tả công việc", "Lưu hồ sơ một lần, dùng cho mọi CV"],
  },
  EMPLOYER: {
    label: "Doanh nghiệp",
    slug: "doanh-nghiep",
    home: "/app/doanh-nghiep",
    areaLabel: "Khu doanh nghiệp",
    summary: "Bạn đang cần tuyển người cho công ty.",
    features: ["Đăng tin tuyển dụng", "Theo dõi tin đang chờ duyệt và đang hiển thị"],
  },
  COLLABORATOR: {
    label: "Cộng tác viên",
    slug: "cong-tac-vien",
    home: "/app/cong-tac-vien",
    areaLabel: "Khu cộng tác viên",
    summary: "Bạn muốn giới thiệu ứng viên. Chương trình đang được chuẩn bị, chưa có ngày mở.",
    features: ["Đăng ký trước chương trình", "Xem và chia sẻ việc đang tuyển"],
  },
};

/** Câu giới thiệu vai trò ở trang chọn vai trò: chương trình cộng tác viên đã mở thì không còn là "đăng ký trước". */
export function roleCopy(
  role: AccountRole,
  open: { collaborator: boolean },
): { summary: string; features: readonly string[] } {
  if (role === "COLLABORATOR" && open.collaborator)
    return {
      summary: "Bạn muốn giới thiệu ứng viên cho các việc đang tuyển hộ.",
      features: ["Gửi đăng ký, được duyệt rồi mới bắt đầu", "Tạo link giới thiệu và theo dõi hoa hồng"],
    };
  return ROLE_INFO[role];
}

export const ROLE_RESET_METHODS = ["EMAIL", "PHONE", "OTHER"] as const;
export type RoleResetMethod = (typeof ROLE_RESET_METHODS)[number];

/** Cách quản trị viên chắc yêu cầu đổi / mở thêm vai trò đến từ chủ tài khoản. Chỉ ghi lựa chọn, không có ô chữ tự do. */
export const ROLE_RESET_METHOD_LABELS: Record<RoleResetMethod, string> = {
  EMAIL: "Yêu cầu gửi từ email của tài khoản",
  PHONE: "Đã gọi lại số điện thoại của chủ tài khoản",
  OTHER: "Cách khác đủ tin cậy",
};

/** Câu dùng chung ở mọi nơi nhắc quy tắc: tự đăng ký một vai trò, thêm hoặc đổi thì liên hệ hỗ trợ. */
export const ROLE_SUPPORT_HINT = "Muốn mở thêm hoặc đổi vai trò, bạn liên hệ sharejob.vn để được hỗ trợ.";

/** Báo lỗi khi tài khoản đã có vai trò khác mà vẫn xin thêm vai trò chưa được mở. */
export function roleLockedMessage(current: readonly AccountRole[]): string {
  const names = current.map((r) => ROLE_INFO[r].label.toLowerCase()).join(", ");
  return `Tài khoản của bạn đang là ${names}. ${ROLE_SUPPORT_HINT}`;
}

/** Vai trò đã được hỗ trợ mở thêm mà người dùng chưa xác nhận (bỏ vai trò đã có, giữ thứ tự chuẩn). */
export function pendingGrants(roles: readonly AccountRole[], granted: readonly AccountRole[]): AccountRole[] {
  return ACCOUNT_ROLES.filter((r) => granted.includes(r) && !roles.includes(r));
}

/** Vai trò quản trị viên còn mở thêm được cho tài khoản: chưa có và chưa được mở. */
export function grantableRoles(roles: readonly AccountRole[], granted: readonly AccountRole[]): AccountRole[] {
  return ACCOUNT_ROLES.filter((r) => !roles.includes(r) && !granted.includes(r));
}

export function isAccountRole(v: unknown): v is AccountRole {
  return typeof v === "string" && (ACCOUNT_ROLES as readonly string[]).includes(v);
}

export function roleFromSlug(slug: string | null | undefined): AccountRole | null {
  return ACCOUNT_ROLES.find((r) => ROLE_INFO[r].slug === slug) ?? null;
}

/** Khu của từng đường dẫn trong /app. `null` = trang chung cho mọi vai trò. Đường dẫn khác thuộc khu ứng viên. */
const PREFIXES: ReadonlyArray<readonly [string, AccountRole | null]> = [
  ["/app/doanh-nghiep", "EMPLOYER"],
  ["/app/tin-tuyen-dung", "EMPLOYER"],
  ["/app/cong-tac-vien", "COLLABORATOR"],
  ["/app/tai-khoan", null],
  ["/app/thong-bao", null],
  ["/app/quyen-du-lieu", null],
  ["/app/xac-minh-sdt", null],
];

export function roleForPath(path: string): AccountRole | null {
  const p = path.split(/[?#]/)[0];
  if (p !== "/app" && !p.startsWith("/app/")) return null;
  const hit = PREFIXES.find(([prefix]) => p === prefix || p.startsWith(`${prefix}/`));
  return hit ? hit[1] : "CANDIDATE";
}

export const chooseRoleHref = (role: AccountRole) => `/chon-vai-tro?vai-tro=${ROLE_INFO[role].slug}`;

/** Trang đầu của người dùng theo khu dùng gần nhất. `null` = chưa chọn vai trò nào. */
export function preferredHome(roles: readonly AccountRole[], active: AccountRole | null): string | null {
  const role = active && roles.includes(active) ? active : roles[0];
  return role ? ROLE_INFO[role].home : null;
}

/** Nơi tới sau khi chọn vai trò: quay lại việc đang dở nếu nó thuộc đúng khu đó. */
export function destinationForRole(
  role: AccountRole,
  opts: { resume: string | null; isNewRole: boolean; hasProfile: boolean },
): string {
  if (opts.resume && roleForPath(opts.resume) === role) return opts.resume;
  if (role === "CANDIDATE" && opts.isNewRole && !opts.hasProfile) return "/app/ho-so?lan-dau=1";
  return ROLE_INFO[role].home;
}
