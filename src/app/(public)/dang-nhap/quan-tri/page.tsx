import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoMark } from "@/components/brand/logo";
import { getAuthState } from "@/server/auth/session";
import { loadGoogleConfig } from "@/server/auth/google-config";
import { googleSignIn } from "@/server/auth/signup";
import { Button } from "@/components/ui/button";
import { hasDatabase } from "@/lib/runtime";
import { AdminPasswordForm } from "./password-form";

export const metadata = { title: "Đăng nhập quản trị", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminPasswordLoginPage() {
  // Chế độ xem giao diện (chưa có cơ sở dữ liệu): trang đăng nhập chung có lời giải thích
  if (!hasDatabase()) redirect("/dang-nhap");
  const st = await getAuthState();
  if (st.state === "user") redirect("/admin");
  if (st.state === "pending") redirect("/dang-ky/hoan-tat");
  const googleReady = Boolean(await loadGoogleConfig());
  return (
    <div className="flex justify-center px-4 pt-12 md:pt-20">
      <section
        className="glass flex w-full max-w-md flex-col gap-6 rounded-[2rem] p-8"
        aria-labelledby="admin-login-title"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <LogoMark size={48} />
          <h1 id="admin-login-title" className="text-2xl font-semibold tracking-tight">
            Đăng nhập quản trị
          </h1>
          <p className="text-sm text-muted-foreground">Dùng email và mật khẩu quản trị của bạn.</p>
        </div>
        <AdminPasswordForm />
        {googleReady ? (
          <>
            <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
              <span className="h-px flex-1 bg-border" /> hoặc <span className="h-px flex-1 bg-border" />
            </div>
            <form action={googleSignIn}>
              <Button type="submit" variant="outline" size="lg" className="h-12 w-full bg-card text-base">
                Đăng nhập bằng Google
              </Button>
            </form>
          </>
        ) : null}
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          Chưa có mật khẩu? Trên máy chủ chạy{" "}
          <code className="font-mono">docker compose exec web pnpm -s admin:set-password</code>, hoặc đăng nhập bằng
          link một lần rồi đặt tại Admin › Tài khoản của tôi.{" "}
          <Link href="/dang-nhap" className="font-medium text-primary">
            Trang đăng nhập ứng viên
          </Link>
        </p>
      </section>
    </div>
  );
}
