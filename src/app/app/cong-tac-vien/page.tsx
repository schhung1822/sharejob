import { Suspense } from "react";
import { File01Icon, Money03Icon, SentIcon, ChampionIcon, Briefcase01Icon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { ClearResume } from "@/components/clear-resume";
import { Icon } from "@/components/icon";
import { PageHeader, Panel, PrimaryLink } from "@/components/page";
import { SurveyReminder } from "@/components/survey/survey-reminder";
import { requireUser } from "@/server/auth/session";

export const metadata = { title: "Tổng quan cộng tác viên" };

/** Các phần của chương trình chưa xây. Không nêu mức hoa hồng hay hoa hồng mạng lưới ở đây. */
const COMING = [
  { icon: File01Icon, title: "Chợ việc theo chuyên ngành", text: "Chọn việc hợp với người quen của bạn." },
  { icon: SentIcon, title: "Gửi hồ sơ ứng viên", text: "Chỉ gửi khi ứng viên đã đồng ý." },
  { icon: Money03Icon, title: "Ví hoa hồng", text: "Theo dõi khoản đang chờ và đã nhận." },
  { icon: ChampionIcon, title: "Hạng cộng tác viên", text: "Hạng tính theo kết quả giới thiệu." },
];

export default async function CollaboratorHome() {
  const viewer = await requireUser();
  return (
    <>
      <ClearResume />
      <PageHeader
        title="Tổng quan cộng tác viên"
        description="Bạn đã đăng ký trước. Chương trình đang được xây."
        action={
          <PrimaryLink href="/app/cong-tac-vien/viec-lam" icon={Briefcase01Icon}>
            Xem việc đang tuyển
          </PrimaryLink>
        }
      />
      <Suspense fallback={null}>
        <SurveyReminder userId={viewer.id} role="COLLABORATOR" hasRole={viewer.roles.includes("COLLABORATOR")} />
      </Suspense>
      <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
        Hiện chưa nhận hồ sơ giới thiệu và chưa tính hoa hồng.
      </p>
      <Panel title="Các phần đang xây">
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {COMING.map((c) => (
            <li key={c.title} className="flex items-start gap-3 rounded-2xl border p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Icon icon={c.icon} size={20} />
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {c.title} <ToneBadge>Sắp ra mắt</ToneBadge>
                </p>
                <p className="text-sm text-muted-foreground">{c.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
