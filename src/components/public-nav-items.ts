import {
  BookOpen01Icon,
  Briefcase01Icon,
  InformationCircleIcon,
  MapsLocation01Icon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";

/**
 * Mục điều hướng của trang công khai - dùng ở cả đầu trang (client) và chân trang (server).
 * Để trong module thường, KHÔNG đặt trong file "use client": hằng số export từ file client chỉ là
 * tham chiếu khi đọc ở server, gọi `.map()` lên nó sẽ làm cả layout lỗi.
 */
export const PUBLIC_NAV = [
  { href: "/viec-lam", label: "Việc làm", icon: Briefcase01Icon, match: "/viec-lam" },
  { href: "/ban-do-viec-lam", label: "Bản đồ việc làm", icon: MapsLocation01Icon, match: "/ban-do-viec-lam" },
  { href: "/cv-ai", label: "Tạo CV bằng AI", icon: SparklesIcon, match: "/cv-ai" },
  { href: "/cam-nang", label: "Cẩm nang", icon: BookOpen01Icon, match: "/cam-nang" },
  { href: "/gioi-thieu", label: "Giới thiệu", icon: InformationCircleIcon, match: "/gioi-thieu" },
] as const;
