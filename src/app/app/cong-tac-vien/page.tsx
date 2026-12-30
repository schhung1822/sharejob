import { Suspense } from "react";
import Link from "next/link";
import {
  Briefcase01Icon,
  ChampionIcon,
  File01Icon,
  InformationCircleIcon,
  Money03Icon,
  SentIcon,
} from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { ClearResume } from "@/components/clear-resume";
import { Icon } from "@/components/icon";
import { EmptyState, KpiCard, KpiGrid, PageHeader, Panel, PrimaryLink } from "@/components/page";
import { ALERT_NEW_DAYS, isNewJob } from "@/lib/job-alert";
import { Button } from "@/components/ui/button";
import { SurveyReminder } from "@/components/survey/survey-reminder";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requireUser, type Viewer } from "@/server/auth/session";
import { getCollaborator, loadRank, loadWallet } from "@/server/collaborator/data";
import { loadCollaboratorGate } from "@/server/collaborator/gate";
import { trackCounts } from "@/server/collaborator/headhunt-data";
import { loadHeadhuntGate } from "@/server/collaborator/headhunt-gate";
import { ALERT_PATH, listAlertJobs, loadJobAlert, loadJobAlertGate } from "@/server/collaborator/job-alert";
import { JoinForm } from "./_components/client";
import { money, RankPanel } from "./_components/parts";

export const metadata = { title: "Tổng quan cộng tác viên" };
export const dynamic = "force-dynamic";

/** Các phần của chương trình khi chưa mở. Không nêu mức hoa hồng hay hoa hồng mạng lưới ở đây. */
const COMING = [
  { icon: File01Icon, title: "Chợ việc theo chuyên ngành", text: "Chọn việc hợp với người quen của bạn." },
  { icon: SentIcon, title: "Giới thiệu ứng viên", text: "Chỉ ghi nhận khi ứng viên đã đồng ý." },
  { icon: Money03Icon, title: "Ví hoa hồng", text: "Theo dõi khoản đang chờ và đã nhận." },
  { icon: ChampionIcon, title: "Hạng cộng tác viên", text: "Hạng tính theo kết quả giới thiệu." },
];

export default async function CollaboratorHome() {
  const viewer = await requireUser();
  const [gate, collaborator] = await Promise.all([loadCollaboratorGate(), getCollaborator(viewer.id)]);
  const reminder = (
    <Suspense fallback={null}>
      <SurveyReminder userId={viewer.id} role="COLLABORATOR" hasRole={viewer.roles.includes("COLLABORATOR")} />
    </Suspense>
  );

  if (collaborator?.status === "ACTIVE") return <Dashboard viewer={viewer} reminder={reminder} open={gate.open} />;
  if (!collaborator && !gate.open) return <ComingSoon reminder={reminder} />;

  return (
    <>
      <ClearResume />
      <PageHeader
        title="Tổng quan cộng tác viên"
        description="Giới thiệu người bạn biết vào việc đang tuyển, nhận hoa hồng khi họ đi làm."
      />
      {reminder}
      {collaborator ? (
        <section className="max-w-2xl rounded-2xl border bg-card">
          <EmptyState
            icon={InformationCircleIcon}
            title={collaborator.status === "PENDING" ? "Đang chờ duyệt" : "Tài khoản cộng tác viên đang tạm khoá"}
            description={
              collaborator.status === "PENDING"
                ? "Quản trị viên xem đăng ký của bạn. Duyệt xong bạn chọn được việc và tạo link."
                : "Bạn liên hệ sharejob.vn để biết lý do. Khoản hoa hồng đã chốt vẫn xem được ở mục Hoa hồng và Ví hoa hồng."
            }
          />
        </section>
      ) : viewer.roles.includes("COLLABORATOR") ? (
        <Panel title="Đăng ký tham gia" description="Đọc quy tắc, đặt tên hiển thị rồi gửi đăng ký.">
          <JoinForm defaultName={viewer.name ?? ""} />
        </Panel>
      ) : (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Tài khoản này không có vai trò Cộng tác viên nên không đăng ký chương trình được.
        </p>
      )}
    </>
  );
}

async function Dashboard({ viewer, reminder, open }: { viewer: Viewer; reminder: React.ReactNode; open: boolean }) {
  const [rank, wallet, headhunt, counts] = await Promise.all([
    loadRank(viewer.id),
    loadWallet(viewer.id),
    loadHeadhuntGate(),
    trackCounts(viewer.id),
  ]);
  const showHeadhunt = headhunt.open || counts.headhunt.total > 0;
  // Theo dõi việc: nhắc đặt tiêu chí, hoặc báo số việc mới khớp tiêu chí đã đặt
  const alertGate = open ? await loadJobAlertGate() : null;
  const alert = alertGate?.open ? await loadJobAlert(viewer.id, alertGate) : null;
  const now = new Date();
  const freshJobs =
    alert && alertGate?.open
      ? (await listAlertJobs(viewer.id, alert.criteria, alertGate, now)).filter((j) => isNewJob(j, now)).length
      : 0;
  return (
    <>
      <ClearResume />
      <PageHeader
        title="Tổng quan cộng tác viên"
        description="Hạng, kết quả giới thiệu và hoa hồng của bạn."
        action={
          <PrimaryLink
            href={headhunt.open ? "/app/cong-tac-vien/tuyen-ho" : "/app/cong-tac-vien/viec-lam"}
            icon={Briefcase01Icon}
          >
            Chọn việc để giới thiệu
          </PrimaryLink>
        }
      />
      {reminder}
      {open ? null : (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Chương trình đang tạm đóng: chưa tạo link và chưa ghi nhận giới thiệu mới. Kết quả đã có vẫn giữ nguyên.
        </p>
      )}
      <KpiGrid>
        <KpiCard label="Đã giới thiệu" value={formatNumber(rank.counts.submitted)} hint={`${rank.windowDays} ngày`} />
        <KpiCard label="Đang chờ" value={money(wallet.waiting)} hint="Chưa tới mốc hoặc chờ phí" tone="warning" />
        <KpiCard
          label="Khả dụng"
          value={money(wallet.available)}
          hint={
            <Link href="/app/cong-tac-vien/vi" className="font-medium underline underline-offset-4">
              Rút ở Ví hoa hồng
            </Link>
          }
          tone="success"
        />
        <KpiCard label="Đã chi" value={money(wallet.paid)} hint="Trước thuế" />
      </KpiGrid>
      {alertGate?.open ? (
        <p
          role="note"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border bg-card px-4 py-3 text-sm"
        >
          <span className="min-w-0 flex-1 basis-60">
            {alert
              ? freshJobs
                ? `Có ${formatNumber(freshJobs)} việc mở trong ${formatNumber(ALERT_NEW_DAYS)} ngày gần đây khớp tiêu chí theo dõi của bạn.`
                : "Chưa có việc mới khớp tiêu chí theo dõi của bạn."
              : "Đặt tiêu chí theo dõi (ngành, nơi làm việc, hoa hồng, lương) để thấy ngay việc hợp với người bạn biết."}
          </span>
          <Link
            href={ALERT_PATH}
            className="inline-flex min-h-10 items-center font-medium text-primary underline underline-offset-4"
          >
            {alert ? "Xem việc khớp tiêu chí" : "Đặt tiêu chí theo dõi"}
          </Link>
        </p>
      ) : null}
      <div className={cn("grid items-stretch gap-4", showHeadhunt && "lg:grid-cols-2")}>
        {showHeadhunt ? (
          <TrackCard
            title="Tuyển hộ"
            text="Bạn mời đúng một người, viết nhận xét, theo dõi họ qua từng vòng."
            stats={[
              ["Lời mời đang chờ", counts.headhunt.invites],
              ["Đang xử lý", counts.headhunt.running],
              ["Đang phỏng vấn", counts.headhunt.interviewing],
              ["Đã đi làm", counts.headhunt.placed],
            ]}
            links={[
              { href: "/app/cong-tac-vien/tuyen-ho", label: "Chọn việc tuyển hộ" },
              { href: "/app/cong-tac-vien/ung-vien", label: "Xem ứng viên của tôi" },
            ]}
          />
        ) : null}
        <TrackCard
          title="Chia sẻ link"
          text="Bạn đăng link lên từng kênh, ai thấy hợp thì tự nộp. Tính cho link được bấm sau cùng."
          stats={[
            ["Lượt bấm", counts.affiliate.clicks],
            ["Hồ sơ", counts.affiliate.total],
            ["Đang phỏng vấn", counts.affiliate.interviewing],
            ["Đã đi làm", counts.affiliate.placed],
          ]}
          links={[
            { href: "/app/cong-tac-vien/viec-lam", label: "Chọn việc để chia sẻ" },
            { href: "/app/cong-tac-vien/link", label: "Xem link và hiệu quả" },
          ]}
        />
      </div>
      <RankPanel rank={rank} />
      <Panel title="Hoa hồng được tính thế nào">
        <ol className="flex flex-col gap-2 text-sm">
          {[
            "Hai cách làm cùng một tỉ lệ hoa hồng, cùng cộng vào hạng và cùng về một ví.",
            "Ứng viên luôn tự nộp hồ sơ và tự chọn có ghi nhận bạn hay không.",
            "Người bạn giới thiệu đi làm thì hoa hồng được lập theo mốc; chỉ chi sau khi doanh nghiệp đã trả phí.",
            "Khoản đã khả dụng thì thêm tài khoản nhận tiền và gửi yêu cầu rút ở mục Ví hoa hồng.",
          ].map((text, i) => (
            <li key={text} className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-xs font-semibold text-primary">
                {i + 1}
              </span>
              <span className="min-w-0 pt-0.5">{text}</span>
            </li>
          ))}
        </ol>
      </Panel>
    </>
  );
}

function TrackCard({
  title,
  text,
  stats,
  links,
}: {
  title: string;
  text: string;
  stats: [string, number][];
  links: { href: string; label: string }[];
}) {
  return (
    <Panel title={title} description={text}>
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-xl border px-3 py-2">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-mono text-lg font-semibold tabular">{formatNumber(value)}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          {links.map((l) => (
            <Button key={l.href} asChild variant="outline" size="lg">
              <Link href={l.href}>{l.label}</Link>
            </Button>
          ))}
        </div>
      </div>
    </Panel>
  );
}

function ComingSoon({ reminder }: { reminder: React.ReactNode }) {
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
      {reminder}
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
