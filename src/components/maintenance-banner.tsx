import { Alert02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { getSetting } from "@/server/settings";

/** Thông báo bảo trì - nội dung đặt tại Admin › Cài đặt › Tính năng. Không hiển thị khi để trống. */
export async function MaintenanceBanner() {
  const features = await getSetting("features").catch(() => null);
  const message = features?.maintenanceMessage?.trim();
  if (!message) return null;
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning-foreground"
    >
      <Icon icon={Alert02Icon} size={18} className="mt-0.5" />
      <p>{message}</p>
    </div>
  );
}
