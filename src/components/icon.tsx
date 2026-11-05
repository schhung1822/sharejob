import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { cn } from "@/lib/utils";

export type IconType = IconSvgElement;

/** Hugeicons nét 2px - icon duy nhất được dùng trong dự án. */
export function Icon({
  icon,
  size = 16,
  className,
  ...rest
}: { icon: IconSvgElement; size?: number; className?: string } & Omit<
  React.ComponentProps<typeof HugeiconsIcon>,
  "icon" | "size" | "strokeWidth"
>) {
  return <HugeiconsIcon icon={icon} size={size} strokeWidth={2} className={cn("shrink-0", className)} {...rest} />;
}
