import Link from "next/link";
import { Agreement01Icon, Briefcase01Icon, Money03Icon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader } from "@/components/page";
import {
  PAYOUT_STATE_LABELS,
  REFERRAL_KIND_LABELS,
  REFERRAL_MIN_COOKIE_VERSION,
  REFERRAL_MIN_DOC_VERSION,
  TIER_LABELS,
  type PayoutState,
  type Tier,
  PROGRAM_STATUS,
} from "@/lib/collaborator";
import { filterChip } from "@/lib/filter-chip";
import { formatCurrency, formatNumber, toDateInputValue } from "@/lib/format";
import { PAYOUT_IDENTITY_WARNING, payoutBlockedByIdentity } from "@/lib/payout";
import { HEADHUNT_MIN_COOKIE_VERSION, HEADHUNT_MIN_PRIVACY_VERSION, HEADHUNT_MIN_TERMS_VERSION } from "@/lib/headhunt";
import { parseRichText } from "@/lib/rich-text";
import { RichBlocks } from "@/components/jobs/rich-blocks";
import { agreedByLabel } from "@/lib/recruiting";
import { can } from "@/server/auth/rbac";
import { requireAdmin } from "@/server/auth/session";
import {
  adminCollaborators,
  adminPendingPlacements,
  adminPlacements,
  adminReferralPostings,
  MEMBER_LIST_MAX,
} from "@/server/collaborator/admin-data";
import { canDraftBrief } from "@/server/jobposting/brief-availability";
import { loadCollaboratorGate } from "@/server/collaborator/gate";
import {
  adminReviewQueue,
  invitableCollaborators,
  pendingReviewCount,
  REVIEW_QUEUE_MAX,
} from "@/server/collaborator/headhunt-admin-data";
import { loadHeadhuntGate } from "@/server/collaborator/headhunt-gate";
import { getSetting } from "@/server/settings";
import { countPendingWithdrawals, loadWithdrawalQueue } from "@/server/collaborator/payout-admin-data";
import { adminServiceRequests, countPendingRequests } from "@/server/recruiting/requests";
import { ListFilter, ListFilterItem } from "../_components/list-filter";
import { ToneBadge, type Tone } from "../_components/ui";
import {
  CloseReferralButton,
  DismissReplacementButton,
  CollectButton,
  ConfirmPlacementButton,
  LeftButton,
  OpenReferralButton,
  PayButton,
  ReviewButtons,
} from "./controls";
import {
  EraseInviteButton,
  InviteCollaboratorButton,
  JobChannelsButton,
  ReviewReferralButtons,
} from "./headhunt-controls";
import { ApproveRequestButton, RejectRequestButton } from "./request-controls";
import { WithdrawalsView } from "./withdrawals-view";

export const metadata = { title: "Cộng tác viên" };
export const dynamic = "force-dynamic";

const TABS = [
  { id: "ctv", label: "Cộng tác viên" },
  { id: "duyet-ho-so", label: "Duyệt hồ sơ" },
  { id: "yeu-cau", label: "Yêu cầu tuyển hộ" },
  { id: "tin", label: "Tin tuyển hộ" },
  { id: "chot", label: "Chờ chốt đi làm" },
  { id: "hoa-hong", label: "Hoa hồng" },
  { id: "rut-tien", label: "Rút tiền" },
] as const;
type TabId = (typeof TABS)[number]["id"];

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
  const canManage = can(admin.admin.role, "referrals.manage");
  const canPay = can(admin.admin.role, "referrals.payout");
  // Kế toán chỉ lo phần tiền nên mở thẳng mục Rút tiền
  const tab: TabId = TABS.find((t) => t.id === sp.tab)?.id ?? (canPay && !canManage ? "rut-tien" : "ctv");
  const seesPii = can(admin.admin.role, "candidates.viewPii");
  const [gate, headhunt, reviewing, waiting, withdrawing, payoutCfg, identityCfg] = await Promise.all([
    loadCollaboratorGate(),
    loadHeadhuntGate(),
    pendingReviewCount(),
    countPendingRequests(),
    countPendingWithdrawals(),
    getSetting("payout"),
    getSetting("identity"),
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
      {gate.open && !headhunt.open ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          {headhunt.cfg.enabled
            ? `Kênh Tuyển hộ chưa mở: cần công bố Điều khoản từ bản ${HEADHUNT_MIN_TERMS_VERSION}, Chính sách bảo mật từ bản ${HEADHUNT_MIN_PRIVACY_VERSION} và Chính sách cookie từ bản ${HEADHUNT_MIN_COOKIE_VERSION}.`
            : "Kênh Tuyển hộ (mời riêng từng ứng viên) đang tắt, cộng tác viên chỉ chia sẻ link. Bật ở Cài đặt, mục Phân phối tuyển hộ."}
        </p>
      ) : null}
      {payoutBlockedByIdentity(payoutCfg, identityCfg) ? (
        <p role="alert" className="rounded-2xl border border-warning/60 bg-warning/10 px-4 py-3 text-sm">
          {PAYOUT_IDENTITY_WARNING}
        </p>
      ) : null}
      <nav aria-label="Chọn phần quản lý" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            prefetch={false}
            key={t.id}
            href={`/admin/cong-tac-vien?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={filterChip(tab === t.id)}
          >
            {t.label}
            {t.id === "duyet-ho-so" && reviewing > 0 ? ` · ${formatNumber(reviewing)}` : ""}
            {t.id === "yeu-cau" && waiting > 0 ? ` · ${formatNumber(waiting)}` : ""}
            {t.id === "rut-tien" && withdrawing > 0 ? ` · ${formatNumber(withdrawing)}` : ""}
          </Link>
        ))}
      </nav>
      {tab === "ctv" ? <Collaborators canManage={canManage} seesPii={seesPii} /> : null}
      {tab === "duyet-ho-so" ? <Reviews canManage={canManage} seesPii={seesPii} /> : null}
      {tab === "yeu-cau" ? <ServiceRequests canManage={canManage} /> : null}
      {tab === "tin" ? <Postings canManage={canManage} headhuntOpen={headhunt.open} /> : null}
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
// Lọc hết thì khung danh sách rỗng được ẩn luôn
const FILTERED_LIST = `${LIST} empty:hidden`;
const PEOPLE_SEARCH = "Tìm theo tên người, công ty hoặc tên tin";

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
  const text = (r: (typeof rows)[number]) => `${r.name} ${r.email}`;
  return (
    <ListFilter label="Tìm cộng tác viên theo tên hoặc email" texts={rows.map(text)} limit={MEMBER_LIST_MAX}>
      <ul className={FILTERED_LIST}>
        {rows.map((r, i) => (
          <ListFilterItem key={r.userId} index={i}>
            <li className={ROW}>
              <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                <p className="font-semibold break-words">{r.name}</p>
                <p className="text-sm text-muted-foreground wrap-anywhere">{r.email}</p>
                <p className="text-xs text-muted-foreground">
                  Đăng ký {r.joinedAt} · {formatNumber(r.referrals)} hồ sơ giới thiệu · {formatNumber(r.placements)}{" "}
                  lượt đi làm
                </p>
              </div>
              <ToneBadge tone={PROGRAM_STATUS[r.status].tone}>{PROGRAM_STATUS[r.status].label}</ToneBadge>
              {canManage ? <ReviewButtons userId={r.userId} name={r.name} status={r.status} /> : null}
            </li>
          </ListFilterItem>
        ))}
      </ul>
    </ListFilter>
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
  const text = (r: (typeof rows)[number]) => `${r.title} ${r.company}`;
  return (
    <ListFilter label="Tìm theo tên công ty hoặc tên tin" texts={rows.map(text)} oldestFirst>
      <ul className={FILTERED_LIST}>
        {rows.map((r, i) => (
          <ListFilterItem key={r.postingId} index={i}>
            <li className={ROW}>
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
                  {r.planName} ·{" "}
                  {r.agreedFeeVnd > 0 ? `Đã đồng ý ${formatCurrency(r.agreedFeeVnd)}` : "Chưa có mức phí"}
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
          </ListFilterItem>
        ))}
      </ul>
    </ListFilter>
  );
}

/** Hàng chờ duyệt hồ sơ tuyển hộ. Không có CV ở đây: ứng viên chỉ đồng ý cho đọc nhận xét và câu trả lời sàng lọc. */
async function Reviews({ canManage, seesPii }: { canManage: boolean; seesPii: boolean }) {
  const canRead = canManage && seesPii;
  const { items, reasons, slaHours } = await adminReviewQueue(canRead);
  const erase = canManage ? (
    <div className="flex justify-end">
      <EraseInviteButton />
    </div>
  ) : null;
  if (!items.length)
    return (
      <>
        {erase}
        <Empty
          icon={Agreement01Icon}
          title="Không có hồ sơ nào chờ duyệt"
          description="Hồ sơ do cộng tác viên hạng cần duyệt mời sẽ hiện ở đây trước khi tới nhà tuyển dụng."
        />
      </>
    );
  const text = (r: (typeof items)[number]) => `${r.candidate} ${r.postingTitle} ${r.company} ${r.collaborator}`;
  return (
    <ListFilter label={PEOPLE_SEARCH} texts={items.map(text)} limit={REVIEW_QUEUE_MAX} oldestFirst>
      {erase}
      <p className="px-1 text-sm text-muted-foreground">
        Đọc nhận xét và câu trả lời sàng lọc, so với yêu cầu của tin. Mục tiêu trả lời trong {formatNumber(slaHours)}{" "}
        giờ. CV không mở được ở bước này.
      </p>
      <ul className="flex flex-col gap-3 empty:hidden">
        {items.map((r, i) => (
          <ListFilterItem key={r.referralId} index={i}>
            <li className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                  <h2 className="text-base font-semibold break-words">{r.candidate}</h2>
                  <p className="text-sm text-muted-foreground wrap-anywhere">
                    <Link
                      prefetch={false}
                      href={`/viec-lam/${r.slug}`}
                      className="font-medium text-foreground underline-offset-4 hover:underline"
                    >
                      {r.postingTitle}
                    </Link>{" "}
                    · {r.company}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {r.collaborator} · hạng {r.tier} · Nộp {r.submittedAt}
                  </p>
                </div>
                {r.late ? <ToneBadge tone="danger">Quá {formatNumber(slaHours)} giờ</ToneBadge> : null}
              </div>
              {r.canRead ? null : (
                <p role="note" className="text-sm text-muted-foreground">
                  Nhận xét và câu trả lời sàng lọc chỉ hiện cho người duyệt hồ sơ.
                </p>
              )}
              <div className={r.canRead ? "grid gap-3 lg:grid-cols-2" : "hidden"}>
                <section className="flex min-w-0 flex-col gap-3 text-sm">
                  <h3 className="font-semibold">Nhận xét của cộng tác viên</h3>
                  <p className="rounded-xl bg-muted/60 px-3 py-2.5 leading-relaxed break-words whitespace-pre-line">
                    {r.pitch || "Không có nhận xét."}
                  </p>
                  {r.screening.length ? (
                    <dl className="flex flex-col gap-2 rounded-xl border px-3 py-2.5">
                      {r.screening.map((s, i) => (
                        <div key={i}>
                          <dt className="font-medium break-words">{s.question}</dt>
                          <dd className="break-words whitespace-pre-line text-muted-foreground">{s.answer}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="text-muted-foreground">Tin này không có câu hỏi sàng lọc.</p>
                  )}
                </section>
                <details className="min-w-0 rounded-xl border px-3 py-2.5 text-sm">
                  <summary className="cursor-pointer font-semibold">Yêu cầu của tin</summary>
                  <div className="pt-2">
                    <RichBlocks blocks={parseRichText(r.requirements)} />
                  </div>
                </details>
              </div>
              {canRead ? (
                <ReviewReferralButtons referralId={r.referralId} name={r.candidate} reasons={reasons} />
              ) : null}
            </li>
          </ListFilterItem>
        ))}
      </ul>
    </ListFilter>
  );
}

async function Postings({ canManage, headhuntOpen }: { canManage: boolean; headhuntOpen: boolean }) {
  const [rows, collaborators, canDraft] = await Promise.all([
    adminReferralPostings(),
    canManage && headhuntOpen ? invitableCollaborators() : [],
    canManage ? canDraftBrief() : false,
  ]);
  if (!rows.length)
    return (
      <Empty
        icon={Briefcase01Icon}
        title="Chưa có tin nào mở được"
        description="Cần tin đang hiển thị, có nhận hồ sơ và doanh nghiệp đã xác minh."
      />
    );
  const text = (r: (typeof rows)[number]) => `${r.title} ${r.company}`;
  return (
    <ListFilter label="Tìm theo tên công ty hoặc tên tin" texts={rows.map(text)}>
      <ul className={FILTERED_LIST}>
        {rows.map((r, i) => (
          <ListFilterItem key={r.postingId} index={i}>
            <li className={ROW}>
              <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                <Link
                  prefetch={false}
                  href={`/viec-lam/${r.slug}`}
                  className="font-semibold break-words underline-offset-4 hover:underline"
                >
                  {r.title}
                </Link>
                <p className="text-sm text-muted-foreground wrap-anywhere">{r.company}</p>
                {r.replacements.length ? (
                  <p className="text-xs text-muted-foreground">
                    Chờ {formatNumber(r.replacements.length)} người thay thế:{" "}
                    {r.replacements.map((w) => `nghỉ ${w.leftAt}, phí còn ${formatCurrency(w.feeVnd)}`).join(" · ")}.{" "}
                    {r.open
                      ? "Cộng tác viên đang thấy tin này ở đầu danh sách."
                      : r.published
                        ? "Bạn mở lại tuyển hộ để cộng tác viên tìm người mới."
                        : "Doanh nghiệp cần gia hạn hoặc đăng lại tin trước khi mở lại tuyển hộ."}
                  </p>
                ) : null}
                {r.open ? (
                  <p className="text-xs text-muted-foreground">
                    {r.open.planLabel} · Phí {formatCurrency(r.open.feeVnd)} · {agreedByLabel(r.open.agreedBy)} · Mở{" "}
                    {r.open.openedAt}
                  </p>
                ) : null}
                {r.open ? (
                  <p className="text-xs text-muted-foreground">
                    {r.open.headhunt
                      ? `Tuyển hộ: ${formatNumber(r.open.claims)} người nhận, ${formatNumber(r.open.invites)} lời mời, ${formatNumber(r.open.headhuntReferrals)} hồ sơ`
                      : "Không mở kênh Tuyển hộ"}{" "}
                    ·{" "}
                    {r.open.affiliate
                      ? `Chia sẻ link: ${formatNumber(r.open.linkReferrals)} hồ sơ`
                      : "Không mở kênh Chia sẻ link"}{" "}
                    · {formatNumber(r.open.qualified)} hồ sơ đạt
                  </p>
                ) : null}
              </div>
              {r.replacements.length ? <ToneBadge tone="danger">Cần người thay thế</ToneBadge> : null}
              {r.open ? <ToneBadge tone="success">Đang nhận giới thiệu</ToneBadge> : <ToneBadge>Chưa mở</ToneBadge>}
              {(r.open || r.replacements.length > 0) && !r.published ? (
                <ToneBadge tone="warning">Tin không còn hiển thị</ToneBadge>
              ) : null}
              {r.open && r.open.slow > 0 ? (
                <ToneBadge tone={r.open.slow === 2 ? "danger" : "warning"}>
                  {r.open.slow === 2 ? "Chưa có hồ sơ đạt, nên mời đích danh" : "Chậm có hồ sơ đạt"}
                </ToneBadge>
              ) : null}
              {!canManage ? null : r.open ? (
                <div className="flex flex-wrap gap-2">
                  <JobChannelsButton
                    postingId={r.postingId}
                    title={r.title}
                    headhunt={r.open.headhunt}
                    affiliate={r.open.affiliate}
                    brief={r.open.brief}
                    briefAi={r.open.briefAi}
                    canDraft={canDraft && r.published}
                  />
                  {r.open.headhunt && collaborators.length ? (
                    <InviteCollaboratorButton postingId={r.postingId} title={r.title} options={collaborators} />
                  ) : null}
                  <CloseReferralButton postingId={r.postingId} title={r.title} />
                </div>
              ) : r.published ? (
                <OpenReferralButton postingId={r.postingId} title={r.title} plans={r.plans} />
              ) : null}
              {canManage
                ? r.replacements.map((w) => (
                    <DismissReplacementButton
                      key={w.placementId}
                      placementId={w.placementId}
                      title={r.title}
                      leftAt={w.leftAt}
                    />
                  ))
                : null}
            </li>
          </ListFilterItem>
        ))}
      </ul>
    </ListFilter>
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
  const text = (r: (typeof rows)[number]) => `${r.candidate} ${r.postingTitle} ${r.company} ${r.collaborator}`;
  return (
    <ListFilter label={PEOPLE_SEARCH} texts={rows.map(text)} oldestFirst>
      <ul className={FILTERED_LIST}>
        {rows.map((r, i) => (
          <ListFilterItem key={r.referralId} index={i}>
            <li className={ROW}>
              <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                <p className="font-semibold break-words">{r.candidate}</p>
                <p className="text-sm text-muted-foreground wrap-anywhere">
                  {r.postingTitle} · {r.company}
                </p>
                <p className="text-xs text-muted-foreground">
                  {REFERRAL_KIND_LABELS[r.kind]} · Giới thiệu bởi {r.collaborator} · Nộp {r.appliedAt} · Đánh dấu nhận
                  việc {r.hiredAt}
                </p>
                {r.replacements.length ? (
                  <p className="text-xs font-medium text-warning-foreground">
                    Tin này đang chờ người thay thế. Hỏi doanh nghiệp người này thay ai hay là tuyển thêm rồi mới chốt.
                  </p>
                ) : null}
              </div>
              {canManage ? (
                <ConfirmPlacementButton
                  referralId={r.referralId}
                  candidate={r.candidate}
                  feeMillion={r.feeMillion}
                  replacements={r.replacements}
                  today={today}
                />
              ) : null}
            </li>
          </ListFilterItem>
        ))}
      </ul>
    </ListFilter>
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
  const text = (p: (typeof rows)[number]) => `${p.candidate} ${p.postingTitle} ${p.company} ${p.collaborator}`;
  return (
    <ListFilter label={PEOPLE_SEARCH} texts={rows.map(text)}>
      <ul className="flex flex-col gap-3 empty:hidden">
        {rows.map((p, i) => (
          <ListFilterItem key={p.id} index={i}>
            <li className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                  <h2 className="text-base font-semibold break-words">
                    {p.candidate} · {p.postingTitle}
                  </h2>
                  <p className="text-sm text-muted-foreground wrap-anywhere">
                    {p.company} · Đi làm {p.startDate}
                    {p.leftAt ? ` · Nghỉ ${p.leftAt}` : ""}
                    {p.replacement ? " · Đang chờ người thay thế" : ""}
                    {p.isReplacement ? " · Thay người đã nghỉ" : ""}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {REFERRAL_KIND_LABELS[p.kind]} · Phí {formatCurrency(p.feeVnd)} · {p.collaborator} · hạng{" "}
                    {TIER_LABELS[p.tier as Tier] ?? p.tier} nhận {formatNumber(p.ratePct, 1)}% ={" "}
                    {formatCurrency(p.commissionVnd)}
                  </p>
                </div>
                {canManage && !p.leftAt ? (
                  <LeftButton placementId={p.id} candidate={p.candidate} guaranteed={p.guaranteed} today={today} />
                ) : null}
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
                        {m.cancelled && m.collectedAt ? " · Đã huỷ, doanh nghiệp trả sớm: cần trừ hoặc hoàn" : ""}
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
          </ListFilterItem>
        ))}
      </ul>
    </ListFilter>
  );
}

async function Withdrawals({ canPay }: { canPay: boolean }) {
  return <WithdrawalsView data={await loadWithdrawalQueue(canPay)} canPay={canPay} />;
}
