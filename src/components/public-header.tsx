"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu01Icon } from "@hugeicons/core-free-icons";
import { Logo, LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/icon";
import { AUDIENCES, audienceOf, type Audience } from "@/lib/audience";
import { resumeHref } from "@/lib/resume-path";
import { cn } from "@/lib/utils";

/** Các khu có tab ở đầu trang (khu cộng tác viên chỉ có link ở chân trang và trang riêng). */
const SWITCH_AUDIENCES = AUDIENCES.filter((a) => a.inSwitch);

/** Nút chuyển khu: người xem chọn mình là ai, cả menu và nút chính đổi theo. Chỉ hiện từ 1024px. */
function AudienceSwitch({ current, className }: { current: Audience; className?: string }) {
  return (
    <nav aria-label="Bạn là" className={cn("rounded-4xl bg-muted p-1", className)}>
      <ul className="flex">
        {SWITCH_AUDIENCES.map((a) => (
          <li key={a.key} className="flex-1">
            <Link
              href={a.href}
              prefetch={false}
              aria-current={a.key === current ? "true" : undefined}
              className={cn(
                "block rounded-4xl px-3 py-1.5 text-center text-sm font-semibold whitespace-nowrap outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                a.key === current
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {a.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Đầu trang công khai: thanh nổi gồm logo, nút chuyển khu, menu của khu đang xem và nút chính của khu đó.
 * Dưới 1024px nút chuyển khu, menu của khu và nút tài khoản gom vào nút mở rộng (☰); trên thanh chỉ còn logo,
 * một nút chính và nút mở rộng.
 */
export function PublicHeader({
  siteName,
  loggedIn,
  postingEnabled,
  showFees,
  showMap,
}: {
  siteName: string;
  loggedIn: boolean;
  /** Cài đặt jobs.postingEnabled */
  postingEnabled: boolean;
  /** Cài đặt partner.showFees */
  showFees: boolean;
  /** Cài đặt map.showInNav */
  showMap: boolean;
}) {
  const pathname = usePathname();
  const audience = audienceOf(pathname);
  const onRolePicker = pathname.startsWith("/chon-vai-tro");
  const nav = (AUDIENCES.find((a) => a.key === audience) ?? AUDIENCES[0]!).nav.filter(
    (l) => (showFees || !l.needsFees) && (showMap || !l.needsMap),
  );
  const account = loggedIn ? { href: "/bat-dau", label: "Vào ứng dụng" } : { href: "/dang-nhap", label: "Đăng nhập" };
  // Link qua /tiep-tuc là route chuyển hướng, không phải trang: phải dùng thẻ <a>
  const cta =
    audience === "employer"
      ? postingEnabled
        ? { href: resumeHref("/app/tin-tuyen-dung/moi"), label: "Đăng tin miễn phí" }
        : null
      : audience === "recruiter"
        ? { href: resumeHref("/app/cong-tac-vien"), label: "Đăng ký trước" }
        : { href: resumeHref("/app/tao-cv"), label: "Tạo CV miễn phí" };

  return (
    <header className="sticky top-0 z-30 px-2 pt-2 md:px-4 md:pt-3">
      <div className="glass mx-auto flex h-14 max-w-page items-center gap-3 rounded-3xl px-3 md:h-16 md:px-4">
        <Link
          href="/"
          aria-label={`${siteName} - trang chủ`}
          className="flex shrink-0 items-center rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {/* Dưới 400px chỉ hiện biểu tượng để hàng đầu trang không tràn */}
          <LogoMark size={32} decorative className="min-[400px]:hidden" />
          <Logo height={28} className="max-[399px]:hidden" />
        </Link>
        {/* Trang chọn vai trò có ba thẻ riêng, nút chuyển khu ở đây dễ bị nhầm với chúng */}
        {onRolePicker ? null : <AudienceSwitch current={audience} className="hidden lg:block" />}
        <nav aria-label="Liên kết chính" className="mx-auto hidden items-center gap-0.5 text-sm font-medium xl:flex">
          {nav.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-4xl px-2.5 py-2 whitespace-nowrap text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  active && "bg-primary/10 text-foreground",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-1 xl:ml-0">
          <Button asChild size="lg" variant="ghost" className="hidden md:inline-flex">
            <Link href={account.href}>{account.label}</Link>
          </Button>
          {cta ? (
            <Button asChild size="lg" variant="brand" className="max-[359px]:hidden">
              <a href={cta.href}>{cta.label}</a>
            </Button>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-lg" className="xl:hidden" aria-label="Mở menu">
                <Icon icon={Menu01Icon} size={20} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {/* Dưới 1024px nút chuyển khu không còn trên thanh: nằm ở đây */}
              {onRolePicker ? null : <DropdownMenuLabel className="lg:hidden">Bạn là</DropdownMenuLabel>}
              {onRolePicker
                ? null
                : SWITCH_AUDIENCES.map((a) => (
                    <DropdownMenuItem key={a.key} asChild className="lg:hidden">
                      <Link
                        href={a.href}
                        prefetch={false}
                        aria-current={a.key === audience ? "true" : undefined}
                        className={cn(a.key === audience && "bg-primary/10 font-semibold")}
                      >
                        {a.label}
                      </Link>
                    </DropdownMenuItem>
                  ))}
              {onRolePicker ? null : <DropdownMenuSeparator className="lg:hidden" />}
              {nav.map((item) => (
                <DropdownMenuItem key={item.href} asChild>
                  <Link href={item.href} prefetch={false}>
                    {item.label}
                  </Link>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              {cta ? (
                <DropdownMenuItem asChild className="min-[360px]:hidden">
                  <a href={cta.href}>{cta.label}</a>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem asChild className="md:hidden">
                <Link href={account.href}>{account.label}</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
