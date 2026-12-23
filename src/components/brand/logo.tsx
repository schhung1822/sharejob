import Image from "next/image";
import { cn } from "@/lib/utils";

/** Tỉ lệ rộng/cao của public/brand/sharejob-logo.png (714x132). */
const LOGO_RATIO = 714 / 132;
/** Tỉ lệ của bản không có đuôi ".vn": public/brand/sharejob-logo-short.png (575x132). */
const SHORT_RATIO = 575 / 132;

/**
 * Logo sharejob.vn. Ảnh trong public/brand/ được sinh từ file gốc ở public/logo/ bằng
 * `node scripts/build-brand-assets.mjs` (cắt viền trống, đủ nét cho màn hình 3x) - đổi logo thì chạy lại script đó.
 */
export function Logo({
  className,
  height = 28,
  white = false,
  short = false,
}: {
  className?: string;
  height?: number;
  /** Bản tô trắng, dùng trên nền tối */
  white?: boolean;
  /** Bản "sharejob" không có đuôi ".vn" - thanh bên của khu thành viên và khu quản trị (không có bản trắng) */
  short?: boolean;
}) {
  const src = short
    ? "/brand/sharejob-logo-short.png"
    : white
      ? "/brand/sharejob-logo-white.png"
      : "/brand/sharejob-logo.png";
  return (
    <Image
      src={src}
      alt={short ? "sharejob" : "sharejob.vn"}
      width={Math.round(height * (short ? SHORT_RATIO : LOGO_RATIO))}
      height={height}
      priority
      className={cn("shrink-0 select-none", className)}
    />
  );
}

/** Biểu tượng vuông - dùng khi sidebar thu gọn, đầu trang mobile, trang đăng nhập. */
export function LogoMark({
  className,
  size = 32,
  decorative = false,
}: {
  className?: string;
  size?: number;
  /** true khi đứng cạnh chữ logo hoặc trong link đã có nhãn - không đọc lại tên cho trình đọc màn hình */
  decorative?: boolean;
}) {
  return (
    <Image
      src="/brand/sharejob-mark.png"
      alt={decorative ? "" : "sharejob.vn"}
      width={size}
      height={size}
      className={cn("shrink-0 select-none", className)}
    />
  );
}
