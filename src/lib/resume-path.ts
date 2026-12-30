/**
 * "Đăng nhập xong thì quay lại đúng việc đang làm". Link công khai đi qua /tiep-tuc để nhớ đích đến;
 * chỉ nhận đúng các đích dưới đây nên không thể dùng để đưa người dùng sang trang lạ.
 */
export const RESUME_COOKIE = "aicv_next";
export const RESUME_MAX_AGE = 15 * 60;

const ALLOWED = [
  /^\/app\/tin-tuyen-dung\/moi$/,
  // Link trong email nhắc tin sắp hết hạn (src/server/jobposting/notify.ts): danh sách tin có nút Gia hạn
  /^\/app\/tin-tuyen-dung$/,
  /^\/app\/tao-cv(\?viec=[a-z0-9-]{1,140})?$/,
  /^\/app\/cham-cv$/,
  /^\/app\/ung-tuyen\/[a-z0-9-]{1,140}$/,
  // Link trong email giao dịch về hồ sơ ứng tuyển (notify.ts): hộp thư của một tin và trang Việc đã ứng tuyển
  /^\/app\/tin-tuyen-dung\/[a-z0-9]{10,40}\/ho-so$/,
  /^\/app\/ung-tuyen$/,
  // Nút Lưu việc của khách: đăng nhập xong về danh sách việc đã lưu
  /^\/app\/viec-da-luu$/,
  // Khách bấm Lưu việc ở một tin: đăng nhập xong quay lại đúng tin đó
  /^\/viec-lam\/[a-z0-9-]{1,140}$/,
  // Nút đăng ký ở hai trang giới thiệu doanh nghiệp và cộng tác viên
  /^\/app\/(doanh-nghiep|cong-tac-vien)$/,
  // Link trong email tuyển hộ (src/server/recruiting/notify.ts)
  /^\/app\/tin-tuyen-dung\/[a-z0-9]{10,40}\/tuyen-ho$/,
  /^\/app\/doanh-nghiep\/xac-minh$/,
  // Link trong email báo kết quả xác minh doanh nghiệp (src/server/employer/notify.ts)
  /^\/app\/doanh-nghiep\/xac-minh\/[a-z0-9]{10,40}$/,
  // Link trong email báo kết quả duyệt trang giới thiệu công ty (src/server/company/notify.ts)
  /^\/app\/doanh-nghiep\/trang-cong-ty\/[a-z0-9]{10,40}$/,
  // Link trong email báo cộng tác viên (src/server/collaborator/notify.ts, job-alert.ts): việc đang tuyển, hoa hồng, ví,
  // theo dõi việc
  /^\/app\/cong-tac-vien\/(viec-lam|hoa-hong|vi|tuyen-ho|ung-vien|theo-doi)$/,
];

export function safeResumePath(path: string | null | undefined): string | null {
  return path && ALLOWED.some((re) => re.test(path)) ? path : null;
}

/** Link tới trang cần đăng nhập mà không làm mất đích đến. Dùng thẻ <a>, không prefetch. */
export const resumeHref = (path: string) => `/tiep-tuc?den=${encodeURIComponent(path)}`;
