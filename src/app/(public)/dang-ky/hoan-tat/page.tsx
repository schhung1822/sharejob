import { redirect } from "next/navigation";
import { getAuthState } from "@/server/auth/session";
import { getPublishedDoc } from "@/server/legal";
import { getSetting } from "@/server/settings";
import { loadSignupPartnerOffer } from "@/server/partners/consent";
import { ErrorState } from "@/components/page";
import { SignupForm } from "./signup-form";

export const metadata = { title: "Hoàn tất đăng ký" };
export const dynamic = "force-dynamic";

export default async function CompleteSignupPage() {
  const st = await getAuthState();
  if (st.state === "anonymous") redirect("/dang-nhap");
  if (st.state === "user") redirect("/bat-dau");
  if (st.state === "locked") redirect("/dang-nhap?error=locked");
  const [terms, privacy, features, partner] = await Promise.all([
    getPublishedDoc("TERMS"),
    getPublishedDoc("PRIVACY"),
    getSetting("features"),
    loadSignupPartnerOffer(),
  ]);
  return (
    <div className="flex justify-center px-4 pt-10 md:pt-16">
      <section
        className="glass flex w-full max-w-lg flex-col gap-5 rounded-[2rem] p-6 md:p-8"
        aria-labelledby="signup-title"
      >
        <div className="flex flex-col gap-1.5">
          <h1 id="signup-title" className="text-2xl font-semibold tracking-tight">
            Hoàn tất đăng ký
          </h1>
          <p className="text-sm text-muted-foreground">
            Bạn đang đăng ký bằng <strong className="text-foreground">{st.email}</strong>. Tài khoản chỉ được tạo sau
            khi bạn đồng ý.
          </p>
        </div>
        {!features.allowSignup ? (
          <ErrorState
            title="Tạm dừng nhận đăng ký"
            description="Hệ thống đang tạm dừng nhận tài khoản mới. Bạn quay lại sau nhé."
          />
        ) : !terms || !privacy ? (
          <ErrorState
            title="Chưa thể đăng ký"
            description="Hệ thống chưa công bố điều khoản. Bạn quay lại sau ít phút nhé."
          />
        ) : (
          <SignupForm
            termsVersion={terms.version}
            privacyVersion={privacy.version}
            partner={partner ? { text: partner.text, hash: partner.hash } : null}
          />
        )}
      </section>
    </div>
  );
}
