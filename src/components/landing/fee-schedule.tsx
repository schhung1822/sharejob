import { Badge } from "@/components/ui/badge";
import {
  exampleAmounts,
  type ScheduleExample,
  type SchedulePlan,
  scheduleDays,
  type ScheduleRow,
} from "@/lib/fee-schedule";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const money = (millions: number) => `${formatNumber(millions, 2)} triệu`;
const dayLabel = (day: number) => (day === 0 ? "Ngày đi làm" : `Ngày ${day}`);

/**
 * Điều kiện riêng của mốc khi khác tên cột, vd "đủ 30 ngày công". "Ngày 60 (hết bảo hành)" thì không nhắc lại: số ngày
 * bảo hành đã ghi dưới tên gói.
 */
function extraOf(row: ScheduleRow): string | null {
  return row.when.startsWith(dayLabel(row.day)) ? null : row.when.toLowerCase();
}

const KINDS = [
  { key: "collect", label: "Doanh nghiệp trả", empty: "Không thu ở mốc này" },
  { key: "payout", label: "Cộng tác viên nhận", empty: "Không chi ở mốc này" },
] as const;

function Amount({
  kind,
  pct,
  amount,
  extra,
}: {
  kind: "collect" | "payout";
  pct: number;
  amount?: number;
  extra?: string | null;
}) {
  const green = kind === "collect";
  return (
    <div className={cn("rounded-lg px-2 py-1.5 md:px-3", green ? "bg-primary/10" : "bg-brand-blue/10")}>
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span
          className={cn(
            "tabular text-base font-bold md:text-lg",
            green ? "text-primary" : "text-brand-blue-foreground",
          )}
        >
          {formatNumber(pct, 1)}%
        </span>
        {amount !== undefined ? <span className="tabular text-xs font-semibold">{money(amount)}</span> : null}
        {extra ? <span className="text-xs text-foreground/75">{extra}</span> : null}
      </span>
      {/* Vạch dài theo phần trăm để so các mốc bằng mắt */}
      <span aria-hidden className="mt-1 block h-1 overflow-hidden rounded-full bg-foreground/8">
        <span
          className={cn("block h-full rounded-full", green ? "bg-primary" : "bg-brand-blue")}
          style={{ width: `${pct}%` }}
        />
      </span>
    </div>
  );
}

function PlanText({ plan }: { plan: SchedulePlan }) {
  return (
    <>
      <span className="block text-[15px] leading-snug font-bold text-pretty">{plan.name}</span>
      <span className="mt-0.5 block text-xs font-normal text-pretty text-muted-foreground">{plan.guarantee}</span>
    </>
  );
}

/**
 * Bảng mốc thu phí và mốc chi hoa hồng, dùng chung cho /nha-tuyen-dung và /cong-tac-vien (dữ liệu từ
 * `buildFeeSchedule`): MỘT bảng, mỗi cột là một mốc ngày, mỗi gói hai hàng thu và chi. Có `example` thì gói chuyên
 * viên, quản lý hiện thêm số tiền cụ thể ở từng mốc. Màn hẹp: tên gói thành một hàng riêng phía trên hai hàng số.
 */
export function FeeSchedule({ plans, example }: { plans: readonly SchedulePlan[]; example?: ScheduleExample }) {
  const days = scheduleDays(plans);
  const pro = plans.find((p) => p.id === "pro");
  const amounts = example && pro ? exampleAmounts(pro, example) : null;
  return (
    <div className="flex flex-col gap-4">
      {example && amounts ? (
        <p className="text-[15px] text-pretty">
          <Badge className="mr-2 bg-warning/20 text-warning-foreground">Ví dụ</Badge>
          Số tiền ở gói {pro!.name.toLowerCase()} tính theo phí{" "}
          <strong className="tabular">{formatNumber(example.feeMillion)} triệu</strong>
          {example.salaryMillion ? (
            <>
              {" "}
              (lương khoảng <strong className="tabular">{formatNumber(example.salaryMillion)} triệu</strong>/tháng)
            </>
          ) : null}
          . Hạng {example.rankName} nhận {formatNumber(example.ratePct, 1)}% phí, tức{" "}
          <strong className="tabular">{money(amounts.commission)}</strong> hoa hồng.
        </p>
      ) : null}

      <div className="reveal overflow-x-auto rounded-2xl border bg-card shadow-card">
        <table
          className="w-full table-fixed border-collapse text-left"
          // Admin đặt bảo hành lạ có thể sinh thêm mốc: khi đó bảng cuộn ngang trong khung, không ép chữ
          style={days.length > 3 ? { minWidth: `${days.length * 7 + 10}rem` } : undefined}
        >
          <caption className="sr-only">
            Mốc doanh nghiệp trả phí và mốc cộng tác viên nhận hoa hồng của từng gói, theo ngày kể từ khi ứng viên đi
            làm
          </caption>
          <thead>
            <tr className="bg-market text-white">
              <th scope="col" className="hidden w-[27%] px-5 py-2.5 text-sm font-semibold md:table-cell">
                Gói tuyển
              </th>
              <th scope="col" className="w-[25%] px-3 py-2.5 text-sm font-semibold md:w-[16%]">
                Khoản
              </th>
              {days.map((d) => (
                <th key={d} scope="col" className="px-3 py-2.5 text-sm font-bold md:px-4 md:text-base">
                  {dayLabel(d)}
                </th>
              ))}
            </tr>
          </thead>
          {plans.map((plan) => (
            <tbody key={plan.id} className="border-t first-of-type:border-t-0">
              <tr className="md:hidden">
                <th scope="colgroup" colSpan={days.length + 1} className="px-3 pt-3">
                  <PlanText plan={plan} />
                </th>
              </tr>
              {KINDS.map((kind, k) => (
                <tr key={kind.key}>
                  {k === 0 ? (
                    <th scope="rowgroup" rowSpan={KINDS.length} className="hidden px-5 py-2 align-middle md:table-cell">
                      <PlanText plan={plan} />
                    </th>
                  ) : null}
                  <th
                    scope="row"
                    className={cn("px-3 text-[13px] leading-tight font-medium", k === 0 ? "pt-2" : "pt-1 pb-2")}
                  >
                    {kind.label}
                  </th>
                  {days.map((d) => {
                    const i = plan.rows.findIndex((r) => r.day === d);
                    const row = plan.rows[i];
                    const pct = row ? (kind.key === "collect" ? row.collectPct : row.payoutPct) : 0;
                    return (
                      <td key={d} className={cn("px-1", k === 0 ? "pt-2" : "pt-1 pb-2")}>
                        {row && pct > 0 ? (
                          <Amount
                            kind={kind.key}
                            pct={pct}
                            amount={plan.id === "pro" ? amounts?.rows[i]?.[kind.key] : undefined}
                            extra={kind.key === "collect" ? extraOf(row) : null}
                          />
                        ) : (
                          <span className="block px-2 text-muted-foreground md:px-3">
                            <span aria-hidden>-</span>
                            <span className="sr-only">{kind.empty}</span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>

      <p className="text-sm text-pretty text-muted-foreground">
        Phần trăm tính trên tổng phí dịch vụ (doanh nghiệp trả) và tổng hoa hồng (cộng tác viên nhận). Gói có bảo hành:
        phần hoa hồng cuối chi khi ứng viên còn đang làm và doanh nghiệp đã trả đủ phí; ứng viên nghỉ trong bảo hành thì
        các mốc còn lại không phát sinh. {plans.flatMap((p) => (p.footnote ? [`${p.footnote} `] : []))}
        Số trước thuế, mức dự kiến, dịch vụ chưa mở.
      </p>
    </div>
  );
}
