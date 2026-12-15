/**
 * "Đăng nhập xong thì quay lại đúng việc đang làm". Link công khai đi qua /tiep-tuc để nhớ đích đến;
 * chỉ nhận đúng các đích dưới đây nên không thể dùng để đưa người dùng sang trang lạ.
 */
export const RESUME_COOKIE = "aicv_next";
export const RESUME_MAX_AGE = 15 * 60;

const ALLOWED = [
  /^\/app\/tin-tuyen-dung\/moi$/,
  /^\/app\/tao-cv(\?viec=[a-z0-9-]{1,140})?$/,
  /^\/app\/cham-cv$/,
  /^\/app\/ung-tuyen\/[a-z0-9-]{1,140}$/,
  // Link trong email giao dịch về hồ sơ ứng tuyển (notify.ts): hộp thư của một tin và trang Việc đã ứng tuyển
  /^\/app\/tin-tuyen-dung\/[a-z0-9]{10,40}\/ho-so$/,
  /^\/app\/ung-tuyen$/,
  // Nút đăng ký ở hai trang giới thiệu doanh nghiệp và cộng tác viên
  /^\/app\/(doanh-nghiep|cong-tac-vien)$/,
  // Link trong email báo kết quả xác minh doanh nghiệp (src/server/employer/notify.ts)
  /^\/app\/doanh-nghiep\/xac-minh\/[a-z0-9]{10,40}$/,
];

export function safeResumePath(path: string | null | undefined): string | null {
  return path && ALLOWED.some((re) => re.test(path)) ? path : null;
}

/** Link tới trang cần đăng nhập mà không làm mất đích đến. Dùng thẻ <a>, không prefetch. */
export const resumeHref = (path: string) => `/tiep-tuc?den=${encodeURIComponent(path)}`;
