import { hasDatabase } from "@/lib/runtime";
import { getPublicTrackingConfig } from "@/server/tracking/config";
import { Analytics } from "./analytics";
import { TrackingScripts } from "./tracking-scripts";

/** Gắn vào root layout: script quảng cáo/GTM theo đồng ý + thu thập first-party. */
export async function Tracking() {
  // Cấu hình và sự kiện đo lường đều lưu trong cơ sở dữ liệu - chưa có thì không gắn gì
  if (!hasDatabase()) return null;
  const config = await getPublicTrackingConfig().catch(() => null);
  if (!config) return null;
  return (
    <>
      <TrackingScripts config={config} />
      <Analytics enabled={config.firstParty} />
    </>
  );
}
