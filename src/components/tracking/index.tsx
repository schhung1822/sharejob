import { getPublicTrackingConfig } from "@/server/tracking/config";
import { Analytics } from "./analytics";
import { TrackingScripts } from "./tracking-scripts";

/** Gắn vào root layout: script quảng cáo/GTM theo đồng ý + thu thập first-party. */
export async function Tracking() {
  const config = await getPublicTrackingConfig().catch(() => null);
  if (!config) return null;
  return (
    <>
      <TrackingScripts config={config} />
      <Analytics enabled={config.firstParty} />
    </>
  );
}
