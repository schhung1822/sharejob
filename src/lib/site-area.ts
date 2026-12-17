/**
 * Ba khu của website: trang công khai (khách, tìm việc, giới thiệu), khu thành viên `/app` (ứng viên, doanh nghiệp, cộng
 * tác viên) và khu quản trị `/admin`. Liên kết đi từ khu này sang khu kia mở ở tab mới để người dùng không mất chỗ đang làm
 * (xem `CrossAreaLinks` trong src/components/providers.tsx). Phần thuần (không DOM) để test được.
 */
import { safeResumePath } from "@/lib/resume-path";

export type SiteArea = "public" | "app" | "admin";

/** Các trang công khai nhưng là một phần của luồng vào khu thành viên (chọn vai trò, đồng ý lại, hoàn tất đăng ký): ở lại cùng tab. */
const ONBOARDING = [/^\/chon-vai-tro(\/|$)/, /^\/dang-ky(\/|$)/, /^\/dong-y-lai(\/|$)/, /^\/bat-dau(\/|$)/];

/** Đường dẫn không phải trang (tải tệp, webhook, kết nối AI): không tính là chuyển khu. */
const NOT_A_PAGE = /^\/(api|mcp)(\/|$)/;

const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

/** Khu của một đường dẫn. `/tiep-tuc?den=...` (link cần đăng nhập) tính theo trang đích `den`. */
export function siteAreaOf(pathname: string, search = ""): SiteArea {
  if (pathname === "/tiep-tuc") {
    const dest = safeResumePath(new URLSearchParams(search).get("den"));
    return dest ? siteAreaOf(dest.split("?")[0] ?? dest) : "public";
  }
  if (under(pathname, "/admin")) return "admin";
  if (under(pathname, "/app") || ONBOARDING.some((re) => re.test(pathname))) return "app";
  return "public";
}

/** Bấm liên kết `to` khi đang ở trang `fromPath` có phải đổi khu không (thì mở tab mới). */
export function opensInNewTab(fromPath: string, to: { pathname: string; search: string }): boolean {
  if (NOT_A_PAGE.test(to.pathname) || NOT_A_PAGE.test(fromPath)) return false;
  return siteAreaOf(fromPath) !== siteAreaOf(to.pathname, to.search);
}
