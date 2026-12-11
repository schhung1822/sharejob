import { Icon, type IconType } from "@/components/icon";
import { cn } from "@/lib/utils";

/*
 * Lớp trang trí của ba trang đầu khu. Chỉ để nhìn (aria-hidden), chạy bằng CSS trong globals.css
 * và đứng yên khi người dùng chọn giảm chuyển động.
 */

/** `style` cho phần tử `.rise` / `.pop`: số thứ tự quyết định lúc nó hiện ra. */
export const order = (i: number) => ({ "--i": i }) as React.CSSProperties;

/** Thanh mảnh trên cùng báo đã đọc tới đâu. */
export function ScrollProgress() {
  return <div aria-hidden className="scroll-progress" />;
}

/** Nhãn nổi lơ lửng quanh hình minh hoạ. */
export function FloatingChip({
  icon,
  children,
  className,
}: {
  icon: IconType;
  children: React.ReactNode;
  /** Vị trí, ví dụ "-left-4 top-10" */
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("float-slow pointer-events-none absolute z-10", className)}>
      <p className="flex items-center gap-2 rounded-4xl border bg-card py-2 pr-4 pl-2 text-[13px] font-semibold whitespace-nowrap text-card-foreground shadow-card-hover">
        <span className="bg-brand-gradient flex size-7 items-center justify-center rounded-full text-white">
          <Icon icon={icon} size={15} />
        </span>
        {children}
      </p>
    </div>
  );
}
