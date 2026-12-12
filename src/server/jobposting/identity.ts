import "server-only";
import { createHash } from "node:crypto";

/**
 * Mã băm (SHA-256, hex) của cặp mã số thuế + tên pháp lý mà quản trị viên đã đối chiếu khi xác minh doanh nghiệp.
 * Ghi vào nhật ký kiểm toán thay cho giá trị gốc: sau này băm lại giá trị đang lưu ở `Employer` rồi so là biết
 * "đã xác minh đúng thông tin này hay chưa", còn nhật ký (được giữ sau khi xoá tài khoản) không mang mã số thuế hay tên.
 * Đặt riêng khỏi file "use server" vì mọi hàm export ở đó là endpoint công khai.
 */
export function employerIdentityHash(taxCode: string, legalName: string): string {
  return createHash("sha256").update(`${taxCode}\n${legalName}`).digest("hex");
}
