import Link from "next/link";
import { Briefcase01Icon, Money03Icon } from "@hugeicons/core-free-icons";
import { EmptyState, KpiCard, KpiGrid, PageHeader, PrimaryLink } from "@/components/page";
import { REFERRAL_KIND_LABELS, TIER_LABELS, dueDate, payoutState, walletTotals, type Tier } from "@/lib/collaborator";
import { formatDate, formatNumber } from "@/lib/format";
import { loadPlacements } from "@/server/collaborator/data";
import { getSetting } from "@/server/settings";
import { money, PayoutBadge, requireCollaborator } from "../_components/parts";

export const metadata = { title: "Hoa hồng" };
export const dynamic = "force-dynamic";

export default async function CommissionPage() {
  const { viewer } = await requireCollaborator();
  const [placements, cfg] = await Promise.all([loadPlacements(viewer.id), getSetting("collaborator")]);
  const now = new Date();
  const wallet = walletTotals(placements, now);
  return (
    <>
      <PageHeader
        title="Hoa hồng"
        description="Một khoản chỉ khả dụng khi đã qua mốc và doanh nghiệp đã trả phí của mốc đó."
        action={
          <PrimaryLink href="/app/cong-tac-vien/viec-lam" icon={Briefcase01Icon}>
            Giới thiệu thêm
          </PrimaryLink>
        }
      />
      <KpiGrid>
        <KpiCard label="Đang chờ" value={money(wallet.waiting)} hint="Chưa tới mốc hoặc chờ phí" tone="warning" />
        <KpiCard label="Khả dụng" value={money(wallet.available)} hint="Đủ điều kiện rút" tone="success" />
        <KpiCard label="Đã chi" value={money(wallet.paid)} hint="Trước thuế" />
        <KpiCard label="Lượt đi làm" value={formatNumber(placements.length)} />
      </KpiGrid>
      {!placements.length ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={Money03Icon}
            title="Chưa có khoản nào"
            description="Khi người bạn giới thiệu đi làm và được chốt, lịch hoa hồng hiện ở đây."
          />
        </section>
      ) : (
        <ul className="flex flex-col gap-3">
          {placements.map((p) => (
            <li key={p.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className="text-base font-semibold break-words">
                    {p.candidateName ?? "Người được giới thiệu"} · {p.postingTitle}
                  </h2>
                  <p className="text-sm text-muted-foreground wrap-anywhere">
                    {p.companyName} · Đi làm {formatDate(p.startDate)}
                    {p.leftAt ? ` · Nghỉ ${formatDate(p.leftAt)}` : ""}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {REFERRAL_KIND_LABELS[p.kind]} · Phí {money(p.feeVnd)} × {formatNumber(p.ratePct, 1)}% (hạng{" "}
                    {TIER_LABELS[p.tier as Tier] ?? p.tier})
                  </p>
                </div>
                <span className="font-mono text-xl font-semibold tabular">{money(p.commissionVnd)}</span>
              </div>
              <ol className="flex flex-col gap-2">
                {p.milestones
                  .filter((m) => m.payoutVnd > 0)
                  .map((m) => {
                    const { state, waitingFor } = payoutState(m, p.milestones, p.startDate, now);
                    const note =
                      state === "paid" && m.paidAt
                        ? `Đã chi ${formatDate(m.paidAt)}${m.taxVnd ? ` · đã khấu trừ thuế ${money(m.taxVnd)}` : ""}`
                        : waitingFor === "day"
                          ? `Chờ tới ngày ${formatDate(dueDate(p.startDate, m.day))}`
                          : waitingFor === "client"
                            ? "Chờ doanh nghiệp trả phí"
                            : state === "cancelled"
                              ? "Khoản này đã huỷ, không được chi"
                              : m.withdrawalId
                                ? "Đang nằm trong yêu cầu rút, chờ sharejob.vn chuyển khoản"
                                : "Đủ điều kiện, rút được ở mục Ví hoa hồng";
                    return (
                      <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2 text-sm">
                        <span className="flex min-w-0 flex-1 basis-48 flex-col">
                          <span className="font-medium">
                            {m.label} · {money(m.payoutVnd)}
                          </span>
                          <span className="text-xs text-muted-foreground">{note}</span>
                        </span>
                        <PayoutBadge state={state} />
                      </li>
                    );
                  })}
              </ol>
            </li>
          ))}
        </ul>
      )}
      <p className="px-1 text-sm text-muted-foreground">
        Khoản khả dụng rút ở mục{" "}
        <Link href="/app/cong-tac-vien/vi" className="font-medium text-primary underline underline-offset-4">
          Ví hoa hồng
        </Link>
        : sharejob.vn chuyển khoản ở ngân hàng rồi ghi nhận tại đây. Một lần chi từ{" "}
        {formatNumber(cfg.taxThresholdMillion, 1)} triệu đồng được khấu trừ {formatNumber(cfg.taxRatePct, 1)}% thuế thu
        nhập cá nhân.
      </p>
    </>
  );
}
