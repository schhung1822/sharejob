import { requireAdmin } from "@/server/auth/session";
import { getTrackingConfig, getTrackingStatus } from "@/server/tracking/config";
import { TRACK_EVENTS } from "@/server/tracking/events";
import { TrackingForm } from "./tracking-form";

export const metadata = { title: "Theo dõi & chuyển đổi" };
export const dynamic = "force-dynamic";

export default async function TrackingSettingsPage() {
  const viewer = await requireAdmin("settings.manage");
  const [c, status] = await Promise.all([getTrackingConfig(), getTrackingStatus()]);
  return (
    <TrackingForm
      totpEnabled={viewer.admin.totpEnabled}
      initial={{
        firstPartyEnabled: c.firstPartyEnabled,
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
      }))}
      appUrl={process.env.APP_URL ?? ""}
    />
  );
}
