"use client";

import * as React from "react";
import Link from "next/link";

/**
 * Link điều hướng trong menu: chỉ khi rê chuột / chạm / focus mới tải trước TOÀN BỘ trang đích,
 * nên lúc bấm trang hiện ra gần như ngay. Không tự tải trước cả chục mục menu mỗi lần mở trang
 * (mỗi lần tải trước là một lượt máy chủ kiểm tra đăng nhập + truy vấn DB - VPS dùng chung sẽ chậm).
 * Trang đã tải được giữ trong bộ nhớ 30 giây (next.config staleTimes) - quay lại tức thì.
 */
export function NavLink({ onMouseEnter, onTouchStart, onFocus, ...props }: React.ComponentProps<typeof Link>) {
  const [warm, setWarm] = React.useState(false);
  return (
    <Link
      {...props}
      prefetch={warm}
      onMouseEnter={(e) => {
        setWarm(true);
        onMouseEnter?.(e);
      }}
      onTouchStart={(e) => {
        setWarm(true);
        onTouchStart?.(e);
      }}
      onFocus={(e) => {
        setWarm(true);
        onFocus?.(e);
      }}
    />
  );
}
