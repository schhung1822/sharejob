import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { CookieBanner } from "@/components/cookie-banner";
import { MaintenanceBanner } from "@/components/maintenance-banner";
import { getSetting } from "@/server/settings";
import { getAuthState } from "@/server/auth/session";
import { LEGAL_META } from "@/server/legal";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [company, site, st] = await Promise.all([getSetting("company"), getSetting("site"), getAuthState()]);
  const loggedIn = st.state === "user";
  return (
    <div className="app-bg flex min-h-svh flex-col">
      <header className="sticky top-0 z-30 px-3 pt-3">
        <div className="glass mx-auto flex h-16 max-w-6xl items-center gap-3 rounded-3xl px-4">
          <Link href="/" aria-label={`${site.name} - trang chủ`} className="flex items-center gap-2">
            <Logo height={26} />
          </Link>
          <nav aria-label="Liên kết chính" className="ml-auto hidden items-center gap-1 text-sm font-medium md:flex">
            <Link
              href="/#cach-hoat-dong"
              className="rounded-full px-3 py-2 text-muted-foreground hover:text-foreground"
            >
              Cách hoạt động
            </Link>
            <Link
              href="/#quyen-rieng-tu"
              className="rounded-full px-3 py-2 text-muted-foreground hover:text-foreground"
            >
              Quyền riêng tư
            </Link>
            <Link href="/bao-mat" className="rounded-full px-3 py-2 text-muted-foreground hover:text-foreground">
              Chính sách
            </Link>
          </nav>
          <Button asChild variant="brand" size="lg" className="ml-auto md:ml-2">
            <Link href={loggedIn ? "/bat-dau" : "/dang-nhap"}>{loggedIn ? "Vào ứng dụng" : "Đăng nhập"}</Link>
          </Button>
        </div>
      </header>
      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-3 pt-3 empty:hidden">
          <MaintenanceBanner />
        </div>
        {children}
      </main>
      <footer className="mt-16 border-t bg-card/60">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="flex flex-col gap-3 text-sm text-muted-foreground">
            <Logo height={24} />
            <p className="max-w-sm">{site.tagline}</p>
            <p>
              {company.name} · MST {company.taxCode}
              <br />
              {company.address}
              <br />
              {company.email} · {company.phone}
            </p>
          </div>
          <div className="flex flex-col gap-2 text-sm">
            <p className="font-semibold">Chính sách</p>
            {Object.entries(LEGAL_META).map(([k, v]) => (
              <Link key={k} href={v.path} className="text-muted-foreground hover:text-foreground">
                {v.title}
              </Link>
            ))}
          </div>
          <div className="flex flex-col gap-2 text-sm">
            <p className="font-semibold">Dữ liệu của bạn</p>
            <Link href="/app/quyen-du-lieu" className="text-muted-foreground hover:text-foreground">
              Quyền dữ liệu của tôi
            </Link>
            <Link href="/cookie#cai-dat" className="text-muted-foreground hover:text-foreground">
              Cài đặt cookie
            </Link>
            <a href={`mailto:${company.dpoEmail}`} className="text-muted-foreground hover:text-foreground">
              Liên hệ bảo vệ dữ liệu: {company.dpoEmail}
            </a>
          </div>
        </div>
        <p className="border-t px-5 py-4 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} {company.name} · AI-CV by noti.vn
        </p>
      </footer>
      <CookieBanner />
    </div>
  );
}
