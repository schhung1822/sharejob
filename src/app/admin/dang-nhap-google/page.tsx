import { requireAdmin } from "@/server/auth/session";
import { googleConfigSummary } from "@/server/auth/google-config";
import { GoogleAuthClient } from "./google-auth-client";

export const metadata = { title: "Đăng nhập Google" };
export const dynamic = "force-dynamic";

export default async function GoogleAuthPage() {
  const viewer = await requireAdmin("settings.manage");
  const summary = await googleConfigSummary();
  const base = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  return (
    <GoogleAuthClient
      summary={summary}
      appUrl={base}
      redirectUri={`${base}/api/auth/callback/google`}
      has2fa={Boolean(viewer.admin.totpEnabled)}
    />
  );
}
