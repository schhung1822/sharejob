import type { SchedulePlan } from "@/lib/fee-schedule";
import { formatCurrency, formatNumber } from "@/lib/format";

/** Các mốc doanh nghiệp trả phí cho mỗi người được nhận việc. Phần chi hoa hồng không hiển thị ở đây. */
export function ScheduleTable({ plan, feeVnd }: { plan: SchedulePlan; feeVnd: number }) {
  return (
    <table className="w-full text-left text-sm">
      <caption className="sr-only">Mốc trả phí của gói {plan.name}</caption>
      <thead>
        <tr className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <th scope="col" className="pb-2 font-semibold">
            Mốc
          </th>
          <th scope="col" className="pb-2 text-right font-semibold">
            Tỉ lệ
          </th>
          {feeVnd > 0 ? (
            <th scope="col" className="pb-2 text-right font-semibold">
              Số tiền
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {plan.rows
          .filter((r) => r.collectPct > 0)
          .map((r) => (
            <tr key={r.when} className="border-t">
              <th scope="row" className="py-2 pr-3 font-medium">
                {r.when}
              </th>
              <td className="tabular py-2 text-right">{formatNumber(r.collectPct, 1)}%</td>
              {feeVnd > 0 ? (
                <td className="tabular py-2 text-right font-semibold">
                  {formatCurrency((feeVnd * r.collectPct) / 100)}
                </td>
              ) : null}
            </tr>
          ))}
      </tbody>
    </table>
  );
}
