-- Vai trò được hỗ trợ mở thêm cho tài khoản đã có vai trò, chờ người dùng tự xác nhận
ALTER TABLE "User" ADD COLUMN     "grantedRoles" "AccountRole"[] DEFAULT ARRAY[]::"AccountRole"[];
