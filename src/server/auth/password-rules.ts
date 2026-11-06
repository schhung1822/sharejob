/** Quy tắc mật khẩu quản trị - dùng chung cho server, dòng lệnh và kiểm thử (không phụ thuộc DB). */
export const PASSWORD_MIN = 10;

const COMMON = ["password", "matkhau", "123456", "qwerty", "admin", "abc123", "iloveyou", "111111"];

/** Trả về lý do mật khẩu yếu (tiếng Việt) hoặc null nếu đạt. */
export function passwordProblem(pw: string, email?: string): string | null {
  if (pw.length < PASSWORD_MIN) return `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự.`;
  if (pw.length > 200) return "Mật khẩu tối đa 200 ký tự.";
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(pw)).length;
  if (kinds < 3) return "Mật khẩu cần có ít nhất 3 trong 4 loại: chữ thường, chữ hoa, số, ký tự đặc biệt.";
  const lower = pw.toLowerCase();
  if (COMMON.some((w) => lower.includes(w))) return "Mật khẩu chứa cụm quá phổ biến, bạn chọn mật khẩu khác nhé.";
  const local = email?.split("@")[0]?.toLowerCase();
  if (local && local.length >= 3 && lower.includes(local)) return "Mật khẩu không được chứa tên email.";
  if (/^(.)\1+$/.test(pw)) return "Mật khẩu không được lặp một ký tự.";
  return null;
}
