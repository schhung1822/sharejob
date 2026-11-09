import { requireAdmin } from "@/server/auth/session";
import { currentVersion, describeVersion, githubConfig } from "@/server/system/version";
import { updaterConfigured } from "@/server/system/updater";
import { UpdateClient } from "./update-client";

export const metadata = { title: "Cập nhật hệ thống" };
export const dynamic = "force-dynamic";

export default async function UpdatePage() {
  const viewer = await requireAdmin("system.update");
  const gh = githubConfig();
  const current = currentVersion();
  return (
    <UpdateClient
      current={current}
      currentLabel={describeVersion(current)}
      github={
        gh
          ? {
              repo: gh.repo,
              branch: gh.branch,
              username: gh.username,
              tokenHint: `${gh.token.slice(0, 4)}••••${gh.token.slice(-4)}`,
            }
          : null
      }
      updaterReady={updaterConfigured()}
      has2fa={Boolean(viewer.admin.totpEnabled)}
      deployMode={process.env.DEPLOY_MODE ?? null}
      domain={process.env.DOMAIN ?? null}
    />
  );
}
