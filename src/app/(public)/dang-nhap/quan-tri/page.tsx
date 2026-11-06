import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoMark } from "@/components/brand/logo";
import { getAuthState } from "@/server/auth/session";
import { AdminPasswordForm } from "./password-form";

export const metadata = { title: "Đăng nhập quản trị", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminPasswordLoginPage() {
  const st = await getAuthState();
  if (st.state === "user") redirect("/admin");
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
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          Chưa có mật khẩu? Đăng nhập bằng Google hoặc link một lần, rồi đặt tại Admin › Tài khoản của tôi.{" "}
          <Link href="/dang-nhap" className="font-medium text-primary">
            Đăng nhập cách khác
          </Link>
        </p>
      </section>
    </div>
  );
}
