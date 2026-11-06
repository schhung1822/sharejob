import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { LogoMark } from "@/components/brand/logo";
import { getAuthState } from "@/server/auth/session";
import { loginLinkSignIn } from "@/server/auth/signup";

export const metadata = { title: "Đăng nhập bằng link một lần", robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * Trang dùng link đăng nhập một lần (tạo bằng `pnpm admin:login-link` trên máy chủ).
 * Cần bấm nút - không tự đăng nhập khi mở link, để công cụ xem trước link (Zalo, Slack...) không làm mất link.
 */
export default async function LoginLinkPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const st = await getAuthState();
  if (st.state === "user") redirect("/bat-dau");
  const { token = "" } = await searchParams;
  const valid = /^[A-Za-z0-9_-]{40,60}$/.test(token);
  return (
    <div className="flex justify-center px-4 pt-12 md:pt-20">
      <section className="glass flex w-full max-w-md flex-col gap-5 rounded-[2rem] p-8 text-center">
        <LogoMark size={48} className="mx-auto" />
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">Đăng nhập quản trị</h1>
          <p className="text-sm text-muted-foreground">
            {valid
              ? "Link này chỉ dùng được một lần và hết hạn sau 15 phút."
              : "Link không hợp lệ. Bạn tạo link mới trên máy chủ bằng lệnh bên dưới."}
          </p>
        </div>
        {valid ? (
          <form action={loginLinkSignIn}>
            <input type="hidden" name="token" value={token} />
            <Button type="submit" variant="brand" size="lg" className="h-12 w-full text-base">
              Đăng nhập
            </Button>
          </form>
        ) : null}
        <p className="rounded-2xl bg-muted p-3 text-left font-mono text-xs break-all">
          cd /opt/ai-cv && docker compose exec web pnpm -s admin:login-link
        </p>
        <p className="text-xs text-muted-foreground">
          Link hết hạn hoặc đã dùng sẽ đưa bạn về trang đăng nhập với thông báo lỗi.
        </p>
      </section>
    </div>
  );
}
