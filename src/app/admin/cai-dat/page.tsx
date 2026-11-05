import { requireAdmin } from "@/server/auth/session";
import { getAllSettings } from "@/server/settings";
import { queueStats } from "@/server/queue";
import { PageHeader } from "@/components/page";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Cài đặt" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireAdmin("settings.manage");
  const [settings, queue] = await Promise.all([
    getAllSettings(),
    queueStats().catch(() => ({ mode: "unknown" as const })),
  ]);
  return (
    <>
      <PageHeader
        title="Cài đặt"
        description="Thông tin website, pháp nhân, gửi tin, lưu trữ dữ liệu và AI. Mọi thay đổi được ghi nhật ký."
      />
      <SettingsForm initial={JSON.parse(JSON.stringify(settings))} queue={JSON.parse(JSON.stringify(queue))} />
    </>
  );
}
