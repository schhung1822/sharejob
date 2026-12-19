"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Thanh ứng tuyển dính đáy cho màn hẹp. Chỉ hiện khi nút ứng tuyển ở đầu tin (`watchId`) đã trôi khỏi màn hình,
 * để không có hai nút chính cùng lúc.
 */
export function StickyApply({ watchId, children }: { watchId: string; children: React.ReactNode }) {
  const [show, setShow] = React.useState(false);
  React.useEffect(() => {
    const target = document.getElementById(watchId);
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => setShow(!entry.isIntersecting));
    observer.observe(target);
    return () => observer.disconnect();
  }, [watchId]);
  return (
    <div
      // Trung tâm thông báo (nút góc phải) đọc thuộc tính này để nhích lên trên thanh
      data-sticky-apply={show ? "" : undefined}
      className={cn(
        "glass sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex items-center gap-3 rounded-4xl p-2 pl-4 lg:hidden",
        !show && "invisible",
      )}
    >
      {children}
    </div>
  );
}
