import Image from "next/image";
import { cn } from "@/lib/utils";

/** Logo đầy đủ noti.vn - bản tối đổi chữ sang màu sáng. */
export function Logo({ className, height = 28 }: { className?: string; height?: number }) {
  const width = Math.round((height * 2000) / 590);
  return (
    <span className={cn("inline-flex items-center", className)}>
      <Image src="/brand/logo.png" alt="noti.vn" width={width} height={height} className="dark:hidden" priority />
      <Image
        src="/brand/logo-dark.png"
        alt="noti.vn"
        width={width}
        height={height}
        className="hidden dark:block"
        priority
      />
    </span>
  );
}

/** Biểu tượng N - dùng khi sidebar thu gọn, favicon, avatar hệ thống. */
export function LogoMark({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <Image src="/brand/icon.png" alt="noti.vn" width={size} height={size} className={cn("rounded-lg", className)} />
  );
}
