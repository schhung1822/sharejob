import { redirect } from "next/navigation";
import { ToneBadge, type Tone } from "@/app/admin/_components/ui";
import { Panel } from "@/components/page";
import { PAYOUT_STATE_LABELS, TIER_LABELS, type PayoutState } from "@/lib/collaborator";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { requireUser } from "@/server/auth/session";
import { getCollaborator, type loadRank } from "@/server/collaborator/data";

/** Màu cố định cho ba trạng thái tiền: đang chờ (vàng), khả dụng (xanh lá), đã chi (xám). */
export const PAYOUT_TONES: Record<PayoutState, Tone> = {
  none: "neutral",
  waiting: "warning",
  available: "success",
  paid: "neutral",
  cancelled: "danger",
};

export function PayoutBadge({ state }: { state: PayoutState }) {
  return <ToneBadge tone={PAYOUT_TONES[state]}>{PAYOUT_STATE_LABELS[state]}</ToneBadge>;
}

/** Các trang con chỉ dành cho người đã đăng ký chương trình. */
export async function requireCollaborator() {
  const viewer = await requireUser();
  const collaborator = await getCollaborator(viewer.id);
  if (!collaborator) redirect("/app/cong-tac-vien");
  return { viewer, collaborator };
}

export function RankPanel({ rank }: { rank: Awaited<ReturnType<typeof loadRank>> }) {
  const { gap, score, counts } = rank;
  const missing = gap
    ? [
        gap.points ? `${formatNumber(gap.points)} điểm` : "",
        gap.offers ? `${formatNumber(gap.offers)} người có đề nghị làm việc` : "",
        gap.onboards ? `${formatNumber(gap.onboards)} người đi làm` : "",
      ].filter(Boolean)
    : [];
  return (
    <Panel
      title={`Hạng ${TIER_LABELS[rank.tier]} · hoa hồng ${formatNumber(rank.ratePct, 1)}% phí dịch vụ`}
      description={`Tính trên kết quả ${formatNumber(rank.windowDays)} ngày gần nhất.`}
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          <strong className="font-mono text-2xl font-semibold tabular">{formatNumber(Math.round(score.total))}</strong>{" "}
          điểm xếp hạng
          {score.q !== 1 ? ` · hệ số chất lượng ${formatNumber(score.q, 2)}` : ""}
        </p>
        {rank.heldUntil ? (
          <p className="rounded-xl border border-warning/40 px-3 py-2.5 text-sm">
            Kết quả hiện tại ở hạng {TIER_LABELS[rank.earned]}. Bạn vẫn giữ hạng {TIER_LABELS[rank.tier]}{" "}
            {rank.heldUntil > new Date()
              ? `ít nhất tới ${formatDate(rank.heldUntil)}`
              : "tới khi người bạn giới thiệu qua hết thời gian bảo hành"}
            . Có thêm kết quả trước lúc đó để không xuống hạng.
          </p>
        ) : null}
        <p className="rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
          {gap
            ? `Còn ${missing.join(" và ")} để ${rank.heldUntil ? "kết quả đạt" : "lên"} hạng ${TIER_LABELS[gap.tier]}.`
            : "Bạn đang ở hạng cao nhất."}
        </p>
        <p className="text-sm text-muted-foreground">
          Thử tính: thêm 1 người đi làm thì bạn có{" "}
          <strong className="font-semibold text-foreground">
            {formatNumber(Math.round(rank.oneMore.score))} điểm, {rank.oneMore.tier === rank.tier ? "vẫn ở" : "lên"}{" "}
            hạng {TIER_LABELS[rank.oneMore.tier]}, hoa hồng {formatNumber(rank.oneMore.ratePct, 1)}%
          </strong>
          .
        </p>
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
          {(
            [
              ["Hồ sơ", counts.submitted],
              ["Hồ sơ đạt", counts.qualified],
              ["Phỏng vấn", counts.interviewed],
              ["Có đề nghị", counts.offered],
              ["Đi làm", counts.onboarded],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-xl border px-3 py-2">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-mono text-lg font-semibold tabular">{formatNumber(value)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Panel>
  );
}

/** Lời báo ở việc đang tìm người thay thế: phí chỉ gồm các đợt chưa tới mốc nên hoa hồng có thể thấp hơn số dự kiến. */
export const REPLACEMENT_NOTE = "Phí của người thay thế có thể thấp hơn nên hoa hồng có thể thấp hơn mức dự kiến.";

export const money = (v: number) => formatCurrency(v);
