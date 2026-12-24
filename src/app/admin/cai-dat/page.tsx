import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { getAllSettings } from "@/server/settings";
import { queueStats } from "@/server/queue";
import { PageHeader } from "@/components/page";
import { PHONE_VERIFY_MIN_DOC_VERSION } from "@/lib/phone-verify";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { getPublishedDoc } from "@/server/legal";
import { loadTemplate } from "@/server/messaging/send";
import { isFilled } from "@/lib/setting-filled";
import { IDENTITY_MIN_DOC_VERSION } from "@/lib/identity-id";
import { identityCompanyName, loadIdentityGate } from "@/server/identity/gate";
import { loadPhoneAccountGate, phoneDeploymentChecksSkipped } from "@/server/verification/account";
import { otpTemplateProblem } from "@/server/verification/template-check";
import { getTrackingConfig } from "@/server/tracking/config";
import { activeTrackingIds, maskTrackingId } from "@/lib/tracking-ids";
import { SettingsForm, type TrackingSummary } from "./settings-form";

export const metadata = { title: "Cài đặt" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const viewer = await requireAdmin("settings.manage");
  const canOpenLegal = can(viewer.admin.role, "legal.manage");
  const [
    settings,
    queue,
    phoneTemplate,
    privacy,
    phoneGate,
    terms,
    householdGate,
    collaboratorGate,
    identityCompany,
    trackingConfig,
  ] = await Promise.all([
    getAllSettings(),
    queueStats().catch(() => ({ mode: "unknown" as const })),
    loadTemplate({ key: "phone_otp" }),
    getPublishedDoc("PRIVACY"),
    loadPhoneAccountGate(),
    getPublishedDoc("TERMS"),
    loadIdentityGate("household"),
    loadIdentityGate("collaborator"),
    identityCompanyName(),
    getTrackingConfig(),
  ]);
  const activeIds = activeTrackingIds(trackingConfig);
  const platform = (name: string, enabled: boolean, raw: string, running: string | null): TrackingSummary[number] => ({
    name,
    state: running ? "running" : enabled ? "invalid" : "off",
    id: raw ? maskTrackingId(raw) : null,
  });
  const tracking: TrackingSummary = [
    platform("Google Analytics 4", trackingConfig.ga4Enabled, trackingConfig.ga4Id, activeIds.ga4Id),
    platform("Google Tag Manager", trackingConfig.gtmEnabled, trackingConfig.gtmId, activeIds.gtmId),
    platform("Meta Pixel", trackingConfig.metaEnabled, trackingConfig.metaPixelId, activeIds.metaPixelId),
    platform("TikTok Pixel", trackingConfig.tiktokEnabled, trackingConfig.tiktokPixelId, activeIds.tiktokPixelId),
  ];
  const phoneTemplateProblem = otpTemplateProblem(phoneTemplate, "ZNS");
  return (
    <>
      <PageHeader
        title="Cài đặt"
        description="Thông tin website, pháp nhân, gửi tin, lưu trữ dữ liệu và AI. Mọi thay đổi được ghi nhật ký."
      />
      <SettingsForm
        tracking={tracking}
        initial={JSON.parse(JSON.stringify(settings))}
        queue={JSON.parse(JSON.stringify(queue))}
        phoneChecks={{
          canOpenLegal,
          // Cùng phép kiểm tra với lúc gửi mã thật (deliverOtp): null = gửi được
          template: { id: phoneTemplate?.id ?? null, problem: phoneTemplateProblem },
          privacyVersion: privacy?.version ?? null,
          privacyOk: Boolean(privacy && isDocVersionAtLeast(privacy.version, PHONE_VERIFY_MIN_DOC_VERSION)),
          open: phoneGate.open,
          companyOk: isFilled(settings.company.name),
          devFallback:
            phoneDeploymentChecksSkipped() && (phoneTemplateProblem !== null || !isFilled(settings.company.name)),
        }}
        identityChecks={{
          canOpenLegal,
          privacyVersion: privacy?.version ?? null,
          privacyOk: Boolean(privacy && isDocVersionAtLeast(privacy.version, IDENTITY_MIN_DOC_VERSION)),
          termsVersion: terms?.version ?? null,
          termsOk: Boolean(terms && isDocVersionAtLeast(terms.version, IDENTITY_MIN_DOC_VERSION)),
          companyOk: isFilled(settings.company.name),
          devFallback: phoneDeploymentChecksSkipped() && !isFilled(settings.company.name) && identityCompany !== null,
          householdOpen: householdGate.open,
          collaboratorOpen: collaboratorGate.open,
        }}
      />
    </>
  );
}
