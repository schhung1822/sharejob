/**
 * Phiên bản phiên (sessionVersion) lưu trong JWT. Thuần, không phụ thuộc server để test được.
 * CHỈ ghi lúc đăng nhập; lúc làm mới token giữ nguyên giá trị cũ - kể cả khi tài khoản vừa được mở khoá -
 * để phiên đã bị thu hồi không "sống lại". getAuthState() so với User.sessionVersion trong DB.
 */
export function tokenSessionVersion(input: {
  isSignIn: boolean;
  current: unknown;
  dbVersion: number | null | undefined;
}): number | undefined {
  if (input.isSignIn) return input.dbVersion ?? 0;
  return typeof input.current === "number" ? input.current : undefined;
}
