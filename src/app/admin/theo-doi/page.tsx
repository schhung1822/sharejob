import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { getTrackingConfig, getTrackingStatus } from "@/server/tracking/config";
import {
  JOB_EVENTS_MIN_COOKIE_VERSION,
  JOB_EVENTS_MIN_PRIVACY_VERSION,
  TRACK_EVENTS,
  isGatedEvent,
  type TrackEventName,
} from "@/server/tracking/events";
import { loadJobEventsGate } from "@/server/tracking/gate";
import { TrackingForm } from "./tracking-form";

export const metadata = { title: "Theo dõi & chuyển đổi" };
export const dynamic = "force-dynamic";

export default async function TrackingSettingsPage() {
  const viewer = await requireAdmin("settings.manage");
  const [c, status, gate] = await Promise.all([getTrackingConfig(), getTrackingStatus(), loadJobEventsGate()]);
  return (
    <TrackingForm
      totpEnabled={viewer.admin.totpEnabled}
      canOpenLegal={can(viewer.admin.role, "legal.manage")}
      initial={{
        firstPartyEnabled: c.firstPartyEnabled,
        ga4Enabled: c.ga4Enabled,
        ga4Id: c.ga4Id,
        gtmEnabled: c.gtmEnabled,
        gtmId: c.gtmId,
        metaEnabled: c.metaEnabled,
        metaPixelId: c.metaPixelId,
        metaCapiEnabled: c.metaCapiEnabled,
        metaTestEventCode: c.metaTestEventCode,
        metaApiVersion: c.metaApiVersion,
        tiktokEnabled: c.tiktokEnabled,
        tiktokPixelId: c.tiktokPixelId,
        tiktokApiEnabled: c.tiktokApiEnabled,
        tiktokTestEventCode: c.tiktokTestEventCode,
        sendHashedIdentifiers: c.sendHashedIdentifiers,
      }}
      tokens={{ meta: c.metaCapiTokenHint, tiktok: c.tiktokAccessTokenHint }}
      status={status}
      events={Object.entries(TRACK_EVENTS).map(([name, d]) => ({
        name,
        label: d.label,
        meta: d.meta,
        tiktok: d.tiktok,
        conversion: d.conversion,
        gated: isGatedEvent(name as TrackEventName),
      }))}
      jobEvents={{
        open: gate.open,
        cookieVersion: gate.cookieVersion,
        privacyVersion: gate.privacyVersion,
        minCookie: JOB_EVENTS_MIN_COOKIE_VERSION,
        minPrivacy: JOB_EVENTS_MIN_PRIVACY_VERSION,
      }}
      appUrl={process.env.APP_URL ?? ""}
    />
  );
}
