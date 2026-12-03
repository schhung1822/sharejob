import * as React from "react";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { Icon, type IconType } from "@/components/icon";
import { cn } from "@/lib/utils";

/**
 * <select> gốc của trình duyệt, tạo kiểu theo design system. Dùng trong form GET (tìm việc) vì gửi được
 * không cần JavaScript và mở bộ chọn hệ thống trên điện thoại - danh sách 34 tỉnh/thành dễ chọn hơn.
 */
export function NativeSelect({
  icon,
  className,
  selectClassName,
  children,
  ...props
}: React.ComponentProps<"select"> & { icon?: IconType; selectClassName?: string }) {
  return (
    <span className={cn("relative flex min-w-0 items-center", className)}>
      {icon ? <Icon icon={icon} className="pointer-events-none absolute left-3 text-muted-foreground" /> : null}
      <select
        className={cn(
          "h-10 w-full min-w-0 appearance-none truncate rounded-4xl border border-input bg-input/30 pr-9 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 md:text-sm",
          icon ? "pl-9" : "pl-3.5",
          selectClassName,
        )}
        {...props}
      >
        {children}
      </select>
      <Icon icon={ArrowDown01Icon} className="pointer-events-none absolute right-3 text-muted-foreground" />
    </span>
  );
}
