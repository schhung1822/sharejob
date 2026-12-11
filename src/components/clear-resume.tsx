"use client";

import * as React from "react";
import { RESUME_COOKIE } from "@/lib/resume-path";

/** Đã tới đích thì quên đi, để lần đăng nhập sau vào trang chủ như bình thường. */
export function ClearResume() {
  React.useEffect(() => {
    document.cookie = `${RESUME_COOKIE}=; path=/; max-age=0; samesite=lax`;
  }, []);
  return null;
}
