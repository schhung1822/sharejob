import Link from "next/link";
import { Logo, LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { CookieBanner } from "@/components/cookie-banner";
import { MaintenanceBanner } from "@/components/maintenance-banner";
import { PublicFooter } from "@/components/public-footer";
import { PublicNav } from "@/components/public-nav";
import { getSetting } from "@/server/settings";
import { getAuthState } from "@/server/auth/session";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [company, site, st] = await Promise.all([getSetting("company"), getSetting("site"), getAuthState()]);
  const loggedIn = st.state === "user";
  return (
    <div className="app-bg flex min-h-svh flex-col">
      <header className="glass-bar sticky top-0 z-30">
        <div className="flex h-16 items-center gap-2 px-4 md:px-6">
          <Link href="/" aria-label={`${site.name} - trang chủ`} className="mr-2 flex items-center gap-2">
            {/* Dưới 400px chỉ hiện biểu tượng để hàng đầu trang không tràn */}
            <LogoMark size={32} decorative className="min-[400px]:hidden" />
            <Logo height={32} className="max-[399px]:hidden" />
          </Link>
          <div className="ml-auto flex items-center gap-1 md:ml-2 md:flex-1 md:justify-between">
            <PublicNav />
            <Button asChild size="lg" className="order-first md:order-none">
              <Link href={loggedIn ? "/bat-dau" : "/dang-nhap"}>{loggedIn ? "Vào ứng dụng" : "Đăng nhập"}</Link>
            </Button>
          </div>
        </div>
      </header>
      <main className="flex-1">
        <div className="mx-auto max-w-page px-3 pt-3 empty:hidden md:px-4">
          <MaintenanceBanner />
        </div>
        {children}
      </main>
      <PublicFooter site={site} company={company} loggedIn={loggedIn} />
      <CookieBanner />
    </div>
  );
}
