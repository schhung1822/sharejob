import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogoMark } from "@/components/brand/logo";
import { devLoginEnabled } from "@/auth";
import { devSignIn, googleSignIn } from "@/server/auth/signup";
import { getAuthState } from "@/server/auth/session";
import { loadGoogleConfig } from "@/server/auth/google-config";
import { getSetting } from "@/server/settings";
import { hasDatabase } from "@/lib/runtime";

export const metadata = { title: "Đăng nhập" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  locked: "Tài khoản của bạn đang bị khoá. Liên hệ hỗ trợ để biết thêm.",
  OAuthAccountNotLinked: "Email này đã liên kết với cách đăng nhập khác.",
  AccessDenied: "Bạn đã huỷ đăng nhập hoặc không có quyền truy cập.",
  Configuration: "Đăng nhập Google chưa được cấu hình. Liên hệ quản trị viên.",
  CredentialsSignin: "Link đăng nhập không hợp lệ, đã dùng hoặc đã hết hạn. Bạn tạo link mới trên máy chủ nhé.",
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.5 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8z"
      />
      <path
        fill="#34A853"
        d="M12 23c3 0 5.5-1 7.2-2.7l-3.5-2.7c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.2v2.8A11 11 0 0 0 12 23z"
      />
      <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.2a11 11 0 0 0 0 9.8z" />
      <path
        fill="#EA4335"
        d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.1-3.1A11 11 0 0 0 2.2 7.1l3.6 2.8C6.7 7.3 9.1 5.4 12 5.4z"
      />
    </svg>
  );
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const st = await getAuthState();
  if (st.state === "user") redirect("/bat-dau");
  if (st.state === "pending") redirect("/dang-ky/hoan-tat");
  // Chế độ xem giao diện (chưa có cơ sở dữ liệu): chưa đăng nhập được
  if (!hasDatabase()) {
    return (
      <div className="flex justify-center px-4 pt-12 md:pt-20">
        <section className="glass flex w-full max-w-md flex-col gap-6 rounded-[2rem] p-8" aria-labelledby="login-title">
          <div className="flex flex-col items-center gap-3 text-center">
            <LogoMark size={48} />
            <h1 id="login-title" className="text-2xl font-semibold tracking-tight">
              Chưa mở đăng nhập
            </h1>
            <p className="text-sm text-muted-foreground">
              Bạn đang xem bản giao diện thử nghiệm. Đăng nhập, tạo CV và trang quản trị sẽ hoạt động khi hệ thống kết
              nối cơ sở dữ liệu.
            </p>
          </div>
          <Button asChild size="lg" className="h-12 w-full text-base">
            <Link href="/viec-lam">Xem việc làm</Link>
          </Button>
        </section>
      </div>
    );
  }
  const { error } = await searchParams;
  const [google, site] = await Promise.all([loadGoogleConfig(), getSetting("site")]);
  const googleReady = Boolean(google);
  return (
    <div className="flex justify-center px-4 pt-12 md:pt-20">
      <section className="glass flex w-full max-w-md flex-col gap-6 rounded-[2rem] p-8" aria-labelledby="login-title">
        <div className="flex flex-col items-center gap-3 text-center">
          <LogoMark size={48} />
          <h1 id="login-title" className="text-2xl font-semibold tracking-tight">
            Đăng nhập {site.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            Dùng tài khoản Google cho cả ba khu: ứng viên, doanh nghiệp và cộng tác viên.
          </p>
        </div>
        {error ? (
          <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {ERRORS[error] ?? "Đăng nhập không thành công. Bạn thử lại nhé."}
          </p>
        ) : null}
        <form action={googleSignIn}>
          <Button
            type="submit"
            variant="outline"
            size="lg"
            className="h-12 w-full gap-3 bg-card text-base"
            disabled={!googleReady}
          >
            <GoogleMark /> Tiếp tục với Google
          </Button>
          {!googleReady ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Đăng nhập Google chưa được cấu hình. Quản trị viên vào Admin › Đăng nhập Google để thiết lập.
            </p>
          ) : null}
        </form>
        {devLoginEnabled ? (
          <form action={devSignIn} className="flex flex-col gap-3 rounded-2xl border border-dashed p-4">
            <p className="text-xs font-semibold text-muted-foreground">Đăng nhập thử (chỉ môi trường phát triển)</p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dev-email">Email</Label>
              <Input id="dev-email" name="email" type="email" required placeholder="ban@example.com" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dev-name">Tên hiển thị</Label>
              <Input id="dev-name" name="name" placeholder="Nguyễn Văn A" />
            </div>
            <Button type="submit" variant="secondary" size="lg">
              Đăng nhập thử
            </Button>
          </form>
        ) : null}
        <Button asChild variant="ghost" size="lg" className="w-full">
          <Link href="/dang-nhap/quan-tri">Quản trị viên: đăng nhập bằng email và mật khẩu</Link>
        </Button>
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          Lần đầu đăng nhập, bạn sẽ đọc và đồng ý{" "}
          <Link href="/dieu-khoan" className="font-medium text-primary">
            Điều khoản dịch vụ
          </Link>{" "}
          và{" "}
          <Link href="/bao-mat" className="font-medium text-primary">
            Chính sách bảo mật
          </Link>{" "}
          trước khi tài khoản được tạo.
        </p>
      </section>
    </div>
  );
}
