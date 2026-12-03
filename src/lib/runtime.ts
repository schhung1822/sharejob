import "server-only";

/**
 * Hệ thống đã được cấu hình cơ sở dữ liệu chưa (có biến DATABASE_URL)?
 *
 * Khi CHƯA có (vd bản xem thử giao diện trên Vercel), các trang công khai vẫn chạy ở "chế độ xem giao diện":
 * cài đặt dùng giá trị mặc định, tỉnh/thành và ngành lấy từ bộ seed, mọi người xem đều là khách chưa đăng nhập.
 * Đăng nhập, tạo CV, trang ứng viên và trang quản trị cần cơ sở dữ liệu nên không hoạt động ở chế độ này.
 *
 * Chỉ xét việc CÓ biến môi trường hay không - không bắt lỗi kết nối. Đã cấu hình mà cơ sở dữ liệu trục trặc thì
 * trang vẫn báo lỗi như bình thường, không lặng lẽ chuyển sang dữ liệu mặc định.
 */
export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}
