import { formatNumber } from "@/lib/format";
import { PERSON_METRICS, type MaskedStats, type PartnerStats } from "@/lib/partners";

/**
 * Số liệu tổng hợp của một đối tác. `partner` = đúng những gì đối tác được thấy (đã làm mờ: "dưới N" / "từ N"); không
 * có thì hiện số đầy đủ cho quản trị viên.
 */
export function PartnerReportView(
  props: { minGroup: number } & ({ partner: true; stats: MaskedStats } | { partner?: false; stats: PartnerStats }),
) {
  const { stats, minGroup, partner } = props;
  const show = (n: number | null) =>
    n === null ? `dưới ${formatNumber(minGroup)}` : partner ? `từ ${formatNumber(n)}` : formatNumber(n);
  return (
    <section aria-label="Số liệu" className="rounded-2xl border bg-card">
      <dl className="divide-y">
        <Row
          label="Lượt xem trang đối tác"
          hint="Đếm số lượt mở trang, không phải số người. Chỉ còn lượt xem trong 14 tháng gần nhất."
          value={formatNumber(stats.views)}
        />
        {PERSON_METRICS.map((m) => {
          const value = stats[m.key];
          const ratio = value !== null && stats.accounts ? Math.min(1, value / stats.accounts) : 0;
          return <Row key={m.key} label={m.label} hint={m.hint} value={show(value)} ratio={ratio} />;
        })}
      </dl>
    </section>
  );
}

/** Cách đọc số trong báo cáo gửi đối tác. */
export function PartnerReportNotes({ minGroup }: { minGroup: number }) {
  return (
    <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
      <li>
        Chỉ tính người có lượt truy cập bắt đầu từ trang hoặc link của đối tác, tạo tài khoản ứng viên và tự đồng ý được
        tính. Số thực tế đến từ đối tác có thể cao hơn.
      </li>
      <li>Số cộng dồn từ đầu đến hết tháng trước, theo trạng thái hiện tại của từng hồ sơ.</li>
      <li>
        Để không suy ra được từng người: số dưới {minGroup} không hiện, số từ {minGroup} trở lên được làm tròn xuống
        theo bội số của {minGroup}.
      </li>
      <li>
        &quot;Đã nhận việc&quot; chỉ gồm việc nhận qua sharejob.vn và được nhà tuyển dụng ghi nhận, nên số thực tế có
        thể cao hơn.
      </li>
    </ul>
  );
}

function Row({ label, hint, value, ratio }: { label: string; hint: string; value: string; ratio?: number }) {
  return (
    <div className="flex items-center justify-between gap-4 p-4 md:px-6">
      <dt className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-medium">{label}</span>
        <span className="text-sm text-muted-foreground">{hint}</span>
        {ratio ? (
          <span aria-hidden className="mt-1 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(2, ratio * 100)}%` }} />
          </span>
        ) : null}
      </dt>
      <dd className="shrink-0 text-right font-mono text-2xl font-semibold">{value}</dd>
    </div>
  );
}
