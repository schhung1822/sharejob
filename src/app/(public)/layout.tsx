import { AnimatedContent } from "@/components/animated-content";
import { CookieBanner } from "@/components/cookie-banner";
import { MaintenanceBanner } from "@/components/maintenance-banner";
import { PublicFooter } from "@/components/public-footer";
import { PublicHeader } from "@/components/public-header";
import { SystemInbox } from "@/components/system-inbox";
import { getSetting } from "@/server/settings";
import { loadConsentScope } from "@/server/tracking/gate";
import { getAuthState } from "@/server/auth/session";
import { SavedJobsProvider } from "@/components/jobs/saved-jobs";
import { loadSavedJobsState } from "@/server/savedjob/state";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [company, site, jobs, partner, map, st] = await Promise.all([
    getSetting("company"),
    getSetting("site"),
    getSetting("jobs"),
    getSetting("partner"),
    getSetting("map"),
    getAuthState(),
  ]);
  const loggedIn = st.state === "user";
  const saved = await loadSavedJobsState(st);
  // Phạm vi mà hộp cookie được ghi nhận: phụ thuộc văn bản đang công bố (xem loadConsentScope)
  const cookieScope = await loadConsentScope().catch(() => 1);
  const content = (
    <div className="app-bg flex min-h-svh flex-col">
      <PublicHeader
        siteName={site.name}
        loggedIn={loggedIn}
        postingEnabled={jobs.postingEnabled}
        showFees={partner.showFees}
        showMap={map.showInNav}
      />
      {/* overflow-x-clip: khối trượt ngang không làm trang bị kéo qua lại */}
      <main className="flex-1 overflow-x-clip">
        <div className="relative z-10 mx-auto max-w-page px-3 pt-3 empty:hidden md:px-4">
          <MaintenanceBanner />
        </div>
        {children}
      </main>
      <PublicFooter
        site={site}
        company={company}
        loggedIn={loggedIn}
        postingEnabled={jobs.postingEnabled}
        showFees={partner.showFees}
        showMap={map.showInNav}
      />
      <SystemInbox audience="ALL" />
      <CookieBanner scope={cookieScope} />
      <AnimatedContent />
    </div>
  );
  // Nút Lưu việc chỉ hiện khi có provider (xem saved-jobs.tsx)
  return saved.enabled ? (
    <SavedJobsProvider initialIds={saved.ids} signedIn={saved.signedIn}>
      {content}
    </SavedJobsProvider>
  ) : (
    content
  );
}
