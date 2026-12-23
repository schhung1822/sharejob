import Link from "next/link";
import { Agreement01Icon, Briefcase01Icon, Money03Icon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader } from "@/components/page";
import {
  PAYOUT_STATE_LABELS,
  REFERRAL_MIN_COOKIE_VERSION,
  REFERRAL_MIN_DOC_VERSION,
  TIER_LABELS,
  type PayoutState,
  type Tier,
} from "@/lib/collaborator";
import { formatCurrency, formatNumber, toDateInputValue } from "@/lib/format";
import { agreedByLabel } from "@/lib/recruiting";
import { can } from "@/server/auth/rbac";
import { requireAdmin } from "@/server/auth/session";
import {
  adminCollaborators,
  adminPendingPlacements,
  adminPlacements,
  adminReferralPostings,
} from "@/server/collaborator/admin-data";
import { loadCollaboratorGate } from "@/server/collaborator/gate";
import { getSetting } from "@/server/settings";
import { countPendingWithdrawals, loadWithdrawalQueue } from "@/server/collaborator/payout-admin-data";
import { adminServiceRequests, countPendingRequests } from "@/server/recruiting/requests";
import { ToneBadge, type Tone } from "../_components/ui";
import {
  CloseReferralButton,
  CollectButton,
  ConfirmPlacementButton,
  LeftButton,
  OpenReferralButton,
  PayButton,
  ReviewButtons,
} from "./controls";
import { ApproveRequestButton, RejectRequestButton } from "./request-controls";
import { WithdrawalsView } from "./withdrawals-view";

export const metadata = { title: "Cộng tác viên" };
export const dynamic = "force-dynamic";

const TABS = [
  { id: "ctv", label: "Cộng tác viên" },
  { id: "yeu-cau", label: "Yêu cầu tuyển hộ" },
  { id: "tin", label: "Tin tuyển hộ" },
  { id: "chot", label: "Chờ chốt đi làm" },
  { id: "hoa-hong", label: "Hoa hồng" },
  { id: "rut-tien", label: "Rút tiền" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const STATUS: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: "Chờ duyệt", tone: "warning" },
  ACTIVE: { label: "Đang hoạt động", tone: "success" },
  SUSPENDED: { label: "Tạm khoá", tone: "danger" },
};

const PAYOUT_TONE: Record<PayoutState, Tone> = {
  none: "neutral",
  waiting: "warning",
  available: "success",
  paid: "neutral",
  cancelled: "danger",
};

export default async function AdminCollaboratorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const admin = await requireAdmin("referrals.view");
  const sp = await searchParams;
  const tab: TabId = TABS.find((t) => t.id === sp.tab)?.id ?? "ctv";
  const canManage = can(admin.admin.role, "referrals.manage");
  const canPay = can(admin.admin.role, "referrals.payout");
  const seesPii = can(admin.admin.role, "candidates.viewPii");
  const [gate, waiting, withdrawing] = await Promise.all([
    loadCollaboratorGate(),
    countPendingRequests(),
    countPendingWithdrawals(),
  ]);

  return (
    <>
      <PageHeader
        title="Cộng tác viên"
        description="Duyệt cộng tác viên, mở tuyển hộ, chốt đi làm, đối soát hoa hồng và chi tiền rút."
      />
      {gate.open ? null : (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          {gate.cfg.enabled
            ? `Chương trình chưa mở: cần công bố Điều khoản và Chính sách bảo mật từ bản ${REFERRAL_MIN_DOC_VERSION}, Chính sách cookie từ bản ${REFERRAL_MIN_COOKIE_VERSION} ở mục Chính sách.`
            : "Chương trình đang tắt. Bật ở Cài đặt, mục Cộng tác viên, sau khi đã công bố văn bản."}
        </p>
      )}
      <nav aria-label="Chọn phần quản lý" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            prefetch={false}
            key={t.id}
            href={`/admin/cong-tac-vien?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-4xl px-4 py-2 text-sm font-semibold ${tab === t.id ? "bg-foreground text-background" : "border bg-card"}`}
          >
            {t.label}
            {t.id === "yeu-cau" && waiting > 0 ? ` · ${formatNumber(waiting)}` : ""}
            {t.id === "rut-tien" && withdrawing > 0 ? ` · ${formatNumber(withdrawing)}` : ""}
          </Link>
        ))}
      </nav>
      {tab === "ctv" ? <Collaborators canManage={canManage} seesPii={seesPii} /> : null}
      {tab === "yeu-cau" ? <ServiceRequests canManage={canManage} /> : null}
      {tab === "tin" ? <Postings canManage={canManage} /> : null}
      {tab === "chot" ? <Pending canManage={canManage} seesPii={seesPii} /> : null}
      {tab === "hoa-hong" ? <Commissions canManage={canManage} canPay={canPay} seesPii={seesPii} /> : null}
      {tab === "rut-tien" ? <Withdrawals canPay={canPay} /> : null}
    </>
  );
}

function Empty({ icon, title, description }: { icon: typeof UserMultipleIcon; title: string; description: string }) {
  return (
    <section className="rounded-2xl border bg-card">
      <EmptyState icon={icon} title={title} description={description} />
    </section>
  );
}

const LIST = "overflow-hidden rounded-2xl border bg-card";
const ROW = "flex flex-wrap items-center gap-3 border-b px-4 py-3.5 last:border-b-0 sm:px-5";

async function Collaborators({ canManage, seesPii }: { canManage: boolean; seesPii: boolean }) {
  const rows = await adminCollaborators(seesPii);
  if (!rows.length)
    return (
      <Empty
        icon={UserMultipleIcon}
        title="Chưa có ai đăng ký"
        description="Người có vai trò Cộng tác viên gửi đăng ký ở khu của họ."
      />
    );
  return (
    <ul className={LIST}>
      {rows.map((r) => (
        <li key={r.userId} className={ROW}>
          <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
            <p className="font-semibold break-words">{r.name}</p>
            <p className="text-sm text-muted-foreground wrap-anywhere">{r.email}</p>
            <p className="text-xs text-muted-foreground">
              Đăng ký {r.joinedAt} · {formatNumber(r.referrals)} hồ sơ giới thiệu · {formatNumber(r.placements)} lượt đi
              làm
            </p>
          </div>
          <ToneBadge tone={STATUS[r.status]!.tone}>{STATUS[r.status]!.label}</ToneBadge>
          {canManage ? <ReviewButtons userId={r.userId} name={r.name} status={r.status} /> : null}
        </li>
      ))}
    </ul>
  );
}

async function ServiceRequests({ canManage }: { canManage: boolean }) {
  const rows = await adminServiceRequests();
  if (!rows.length)
    return (
      <Empty
        icon={Agreement01Icon}
        title="Không có đề nghị nào đang chờ"
        description="Khi doanh nghiệp bấm Đăng ký tuyển hộ ở tin của họ, đề nghị hiện ở đây."
      />
    );
  return (
    <ul className={LIST}>
      {rows.map((r) => (
        <li key={r.postingId} className={ROW}>
          <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
            <Link
              prefetch={false}
              href={`/viec-lam/${r.slug}`}
              className="font-semibold break-words underline-offset-4 hover:underline"
            >
              {r.title}
            </Link>
            <p className="text-sm text-muted-foreground wrap-anywhere">{r.company}</p>
            <p className="text-xs text-muted-foreground">
              {r.planName} · {r.agreedFeeVnd > 0 ? `Đã đồng ý ${formatCurrency(r.agreedFeeVnd)}` : "Chưa có mức phí"}
              {r.quotedFeeVnd ? ` · Đã báo lại ${formatCurrency(r.quotedFeeVnd)}` : ""} · Gửi {r.requestedAt}
            </p>
          </div>
          {r.status === "CONFIRM" ? (
            <ToneBadge>Chờ doanh nghiệp đồng ý</ToneBadge>
          ) : (
            <ToneBadge tone="warning">Chờ duyệt</ToneBadge>
          )}
          {r.ready ? null : <ToneBadge tone="danger">Tin chưa đủ điều kiện</ToneBadge>}
          {canManage ? (
            <div className="flex flex-wrap gap-2">
              {r.ready ? (
                <ApproveRequestButton
                  postingId={r.postingId}
                  title={r.title}
                  feeMillion={r.feeMillion}
                  agreedMillion={r.agreedFeeVnd / 1_000_000}
                  company={r.company}
                  quotedMillion={r.quotedFeeVnd ? r.quotedFeeVnd / 1_000_000 : null}
                />
              ) : null}
              <RejectRequestButton postingId={r.postingId} title={`${r.title} · ${r.company}`} />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

async function Postings({ canManage }: { canManage: boolean }) {
  const rows = await adminReferralPostings();
  if (!rows.length)
    return (
      <Empty
        icon={Briefcase01Icon}
        title="Chưa có tin nào mở được"
        description="Cần tin đang hiển thị, có nhận hồ sơ và doanh nghiệp đã xác minh."
      />
    );
  return (
    <ul className={LIST}>
      {rows.map((r) => (
        <li key={r.postingId} className={ROW}>
          <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
            <Link
              prefetch={false}
              href={`/viec-lam/${r.slug}`}
              className="font-semibold break-words underline-offset-4 hover:underline"
            >
              {r.title}
            </Link>
            <p className="text-sm text-muted-foreground wrap-anywhere">{r.company}</p>
            {r.open ? (
              <p className="text-xs text-muted-foreground">
                {r.open.planLabel} · Phí {formatCurrency(r.open.feeVnd)} · Đồng ý qua {agreedByLabel(r.open.agreedBy)} ·
                Mở {r.open.openedAt}
              </p>
            ) : null}
          </div>
          {r.open ? <ToneBadge tone="success">Đang tuyển hộ</ToneBadge> : <ToneBadge>Chưa mở</ToneBadge>}
          {r.open && !r.published ? <ToneBadge tone="warning">Tin không còn hiển thị</ToneBadge> : null}
          {!canManage ? null : r.open ? (
            <CloseReferralButton postingId={r.postingId} title={r.title} />
          ) : (
            <OpenReferralButton postingId={r.postingId} title={r.title} plans={r.plans} />
          )}
        </li>
      ))}
    </ul>
  );
}

async function Pending({ canManage, seesPii }: { canManage: boolean; seesPii: boolean }) {
  const rows = await adminPendingPlacements(seesPii);
  const today = toDateInputValue(new Date());
  if (!rows.length)
    return (
      <Empty
        icon={Agreement01Icon}
        title="Không có hồ sơ nào chờ chốt"
        description="Khi doanh nghiệp đánh dấu Đã nhận việc cho hồ sơ được giới thiệu, hồ sơ hiện ở đây."
      />
    );
  return (
    <ul className={LIST}>
      {rows.map((r) => (
        <li key={r.referralId} className={ROW}>
          <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
            <p className="font-semibold break-words">{r.candidate}</p>
            <p className="text-sm text-muted-foreground wrap-anywhere">
              {r.postingTitle} · {r.company}
            </p>
            <p className="text-xs text-muted-foreground">
              Giới thiệu bởi {r.collaborator} · Nộp {r.appliedAt} · Đánh dấu nhận việc {r.hiredAt}
            </p>
          </div>
          {canManage ? (
            <ConfirmPlacementButton
              referralId={r.referralId}
              candidate={r.candidate}
              feeMillion={r.feeMillion}
              today={today}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

async function Commissions({ canManage, canPay, seesPii }: { canManage: boolean; canPay: boolean; seesPii: boolean }) {
  const [rows, payout] = await Promise.all([adminPlacements(seesPii), getSetting("payout")]);
  const today = toDateInputValue(new Date());
  if (!rows.length)
    return (
      <Empty
        icon={Money03Icon}
        title="Chưa có lượt đi làm"
        description="Chốt đi làm ở mục Chờ chốt đi làm để lập lịch thu chi."
      />
    );
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((p) => (
        <li key={p.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
              <h2 className="text-base font-semibold break-words">
                {p.candidate} · {p.postingTitle}
              </h2>
              <p className="text-sm text-muted-foreground wrap-anywhere">
                {p.company} · Đi làm {p.startDate}
                {p.leftAt ? ` · Nghỉ ${p.leftAt}` : ""}
              </p>
              <p className="text-sm text-muted-foreground">
                Phí {formatCurrency(p.feeVnd)} · {p.collaborator} · hạng {TIER_LABELS[p.tier as Tier] ?? p.tier} nhận{" "}
                {formatNumber(p.ratePct, 1)}% = {formatCurrency(p.commissionVnd)}
              </p>
            </div>
            {canManage && !p.leftAt ? <LeftButton placementId={p.id} candidate={p.candidate} today={today} /> : null}
          </div>
          <ol className="flex flex-col gap-2">
            {p.milestones.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2 text-sm">
                <span className="flex min-w-0 flex-1 basis-56 flex-col">
                  <span className="font-medium">{m.label}</span>
                  <span className="text-xs text-muted-foreground">
                    Thu {formatCurrency(m.collectVnd)}
                    {m.collectedAt ? ` (đã thu ${m.collectedAt})` : ""} · Chi {formatCurrency(m.payoutVnd)}
                    {m.paidAt ? ` (đã chi ${m.paidAt}, thuế ${formatCurrency(m.taxVnd)})` : ""}
                  </span>
                </span>
                <ToneBadge tone={PAYOUT_TONE[m.state]}>
                  {m.state === "waiting" && m.waitingFor === "client"
                    ? "Chờ doanh nghiệp trả"
                    : PAYOUT_STATE_LABELS[m.state]}
                </ToneBadge>
                {canPay && !m.cancelled && !m.collectedAt && m.collectVnd > 0 ? (
                  <CollectButton
                    milestoneId={m.id}
                    label={m.label}
                    amount={m.collectVnd}
                    who={`${p.candidate} · ${p.company}`}
                  />
                ) : null}
                {m.inWithdrawal ? (
                  <Link
                    prefetch={false}
                    href="/admin/cong-tac-vien?tab=rut-tien"
                    className="text-sm font-medium text-primary underline underline-offset-4"
                  >
                    Trong yêu cầu rút
                  </Link>
                ) : m.state === "available" && payout.enabled ? (
                  // Rút tiền đang bật: chỉ chi theo yêu cầu rút của cộng tác viên (máy chủ cũng từ chối nút "Đã chi")
                  <span className="text-sm text-muted-foreground">Chờ cộng tác viên rút</span>
                ) : canPay && m.state === "available" ? (
                  <PayButton
                    milestoneId={m.id}
                    label={m.label}
                    gross={m.payoutVnd}
                    tax={m.taxVnd}
                    payee={p.collaborator}
                    who={`${p.candidate} · ${p.company}`}
                  />
                ) : null}
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ul>
  );
}

async function Withdrawals({ canPay }: { canPay: boolean }) {
  return <WithdrawalsView data={await loadWithdrawalQueue(canPay)} canPay={canPay} />;
}
