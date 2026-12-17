import { Badge } from "@/components/ui/badge";
import { formatNumber } from "@/lib/format";
import { exampleAmounts, MAX_DAY, type ScheduleExample, type SchedulePlan } from "@/lib/fee-schedule";
import { cn } from "@/lib/utils";

const money = (millions: number) => `${formatNumber(millions, 2)} triệu`;

/**
 * Bảng mốc thu phí và mốc chi hoa hồng, dùng chung cho /nha-tuyen-dung và /cong-tac-vien (dữ liệu từ
 * `buildFeeSchedule`). Có `example` thì gói chuyên viên, quản lý hiện thêm số tiền cụ thể ở từng mốc.
 */
export function FeeSchedule({ plans, example }: { plans: readonly SchedulePlan[]; example?: ScheduleExample }) {
  return (
    <div className="flex flex-col gap-4">
      <ul className="reveal-grid grid gap-3 md:grid-cols-2">
        {plans.map((plan) => {
          const amounts = example && plan.id === "pro" ? exampleAmounts(plan, example) : null;
          return (
            <li key={plan.id} className="glow-card lift flex flex-col gap-4 rounded-3xl border bg-card p-5 md:p-6">
              <div className="flex flex-col gap-1">
                <h3 className="text-lg font-semibold">{plan.name}</h3>
                <p className="text-sm text-muted-foreground">{plan.guarantee}</p>
              </div>

              {example && amounts ? (
                <p className="rounded-2xl bg-primary/8 p-3 text-sm">
                  <Badge className="mr-2 bg-warning/20 text-warning-foreground">Ví dụ</Badge>
                  Phí <strong className="tabular">{formatNumber(example.feeMillion)} triệu</strong>
                  {example.salaryMillion ? (
                    <>
                      {" "}
                      ứng với lương khoảng{" "}
                      <strong className="tabular">{formatNumber(example.salaryMillion)} triệu</strong>
                      /tháng
                    </>
                  ) : null}
                  . Hạng {example.rankName} nhận {formatNumber(example.ratePct, 1)}% phí, tức{" "}
                  <strong className="tabular">{money(amounts.commission)}</strong> hoa hồng.
                </p>
              ) : null}

              <table className="w-full text-left text-sm">
                <caption className="sr-only">Mốc thu phí và chi hoa hồng của gói {plan.name}</caption>
                <thead>
                  <tr className="text-xs leading-tight font-semibold tracking-wide text-muted-foreground uppercase">
                    <th scope="col" className="pb-2 font-semibold">
                      Mốc
                    </th>
                    <th scope="col" className="pb-2 text-right font-semibold">
                      Doanh nghiệp trả
                    </th>
                    <th scope="col" className="pb-2 text-right font-semibold">
                      Cộng tác viên nhận
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {plan.rows.map((r, i) => (
                    <tr key={r.when} className="border-t align-top">
                      <th scope="row" className="py-3 pr-3 font-semibold">
                        {r.when}
                        {r.note ? (
                          <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{r.note}</span>
                        ) : null}
                      </th>
                      <td className="py-3 text-right">
                        <span className="tabular font-bold text-primary">{formatNumber(r.collectPct, 1)}%</span>
                        {amounts ? (
                          <span className="tabular block text-xs text-muted-foreground">
                            {money(amounts.rows[i]!.collect)}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 text-right">
                        {r.payoutPct > 0 ? (
                          <>
                            <span className="tabular font-bold">{formatNumber(r.payoutPct, 1)}%</span>
                            {amounts ? (
                              <span className="tabular block text-xs text-muted-foreground">
                                {money(amounts.rows[i]!.payout)}
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span aria-label="Không chi ở mốc này" className="text-muted-foreground">
                            -
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {plan.footnote ? <p className="text-xs text-muted-foreground">{plan.footnote}</p> : null}
            </li>
          );
        })}
      </ul>
      <p className={cn("text-sm text-muted-foreground")}>
        Cột &quot;Doanh nghiệp trả&quot; là phần trăm trên tổng phí dịch vụ. Cột &quot;Cộng tác viên nhận&quot; là phần
        trăm trên tổng hoa hồng của lần giới thiệu, chỉ chi sau khi doanh nghiệp đã trả phí của mốc đó. Không có mốc thu
        hay chi nào sau ngày thứ {MAX_DAY} kể từ ngày ứng viên đi làm. Nếu ứng viên nghỉ trong thời gian bảo hành thì
        các mốc còn lại không phát sinh. Số trước thuế, mức dự kiến, dịch vụ chưa mở.
      </p>
    </div>
  );
}
