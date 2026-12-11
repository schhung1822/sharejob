import Link from "next/link";
import {
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  UserGroupIcon,
  UserIcon,
  UserMultipleIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

const CARDS = [
  {
    icon: UserIcon,
    who: "Người tìm việc",
    tag: "Miễn phí",
    title: "Tìm việc và làm CV khớp từng tin",
    lines: [
      "Lọc việc theo tỉnh/thành, ngành nghề, mức lương",
      "Tạo CV bằng AI từ kinh nghiệm thật của bạn",
      "AI không nhận dữ liệu cá nhân của bạn",
    ],
    href: "/viec-lam",
    cta: "Tìm việc ngay",
    dark: false,
  },
  {
    icon: UserGroupIcon,
    who: "Doanh nghiệp",
    tag: "Đăng tin 0 đồng",
    title: "Đăng tin, nhận hồ sơ trực tiếp",
    lines: ["Đăng tin tuyển dụng miễn phí", "Tin được kiểm tra trước khi hiển thị", "Ứng viên gửi CV thẳng cho bạn"],
    href: "/nha-tuyen-dung",
    cta: "Vào khu doanh nghiệp",
    dark: true,
  },
  {
    icon: UserMultipleIcon,
    who: "Cộng tác viên",
    tag: "Sắp ra mắt",
    title: "Giới thiệu người phù hợp, nhận hoa hồng",
    lines: [
      "Hạng càng cao, hoa hồng càng lớn",
      "Ứng viên đồng ý trước, hồ sơ mới được gửi",
      "Không thu phí của người tìm việc",
    ],
    href: "/cong-tac-vien",
    cta: "Xem chương trình",
    dark: false,
  },
] as const;

/** Ba bên của nền tảng, mỗi thẻ dẫn vào khu riêng. */
export function AudienceCards() {
  return (
    <ul className="reveal-grid grid gap-3 lg:grid-cols-3">
      {CARDS.map((c) => (
        <li
          key={c.who}
          className={cn(
            "flex flex-col gap-4 rounded-3xl border p-6 md:p-7",
            c.dark ? "bg-market border-transparent text-white" : "bg-card",
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <span
              className={cn(
                "flex size-12 items-center justify-center rounded-2xl",
                c.dark ? "bg-white/15 text-white" : "bg-primary/10 text-primary",
              )}
            >
              <Icon icon={c.icon} size={22} />
            </span>
            <span
              className={cn(
                "rounded-4xl px-3 py-1 text-xs font-semibold",
                c.dark ? "bg-white/15 text-white" : "bg-muted text-foreground",
              )}
            >
              {c.tag}
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <p
              className={cn(
                "text-xs font-semibold tracking-wide uppercase",
                c.dark ? "text-(--market-accent)" : "text-primary",
              )}
            >
              {c.who}
            </p>
            <h3 className="text-xl leading-snug font-semibold text-balance">{c.title}</h3>
          </div>
          <ul className="flex flex-col gap-2.5 text-[15px]">
            {c.lines.map((l) => (
              <li key={l} className="flex gap-2.5">
                <Icon
                  icon={CheckmarkCircle02Icon}
                  size={18}
                  className={cn("mt-0.5 shrink-0", c.dark ? "text-(--market-accent)" : "text-success-foreground")}
                />
                <span className={c.dark ? "text-white/90" : "text-muted-foreground"}>{l}</span>
              </li>
            ))}
          </ul>
          <Button
            asChild
            size="lg"
            variant={c.dark ? "default" : "outline"}
            className={cn(
              "mt-auto w-fit",
              c.dark && "bg-white text-(--market-from) hover:bg-white/90 focus-visible:ring-white/60",
            )}
          >
            <Link href={c.href} prefetch={false}>
              {c.cta} <Icon icon={ArrowRight01Icon} />
            </Link>
          </Button>
        </li>
      ))}
    </ul>
  );
}
