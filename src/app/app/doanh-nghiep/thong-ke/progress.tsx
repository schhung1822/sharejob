import Link from "next/link";
import { ToneBadge } from "@/app/admin/_components/ui";
import { Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { PROGRESS_STEPS } from "@/lib/employer-stats";
import { formatCurrency, formatNumber } from "@/lib/format";
import type { PostingProgressRow } from "@/server/jobposting/progress";

/** Số tin hiện sẵn; phần còn lại mở bằng "Xem thêm" để không đẩy các mục bên dưới ra quá xa. */
const FIRST = 3;

/** Tiến độ từng tin: hồ sơ đang ở bước nào, bao nhiêu cộng tác viên đang tìm người và phí tuyển hộ. */
export function ProgressPanel({ rows }: { rows: PostingProgressRow[] }) {
  return (
    <Panel title="Tiến độ từng tin" description="Số hồ sơ đang ở mỗi bước, tính tới lúc này.">
      <ProgressList rows={rows.slice(0, FIRST)} />
      {rows.length > FIRST ? (
        <details className="mt-3">
          <summary className="inline-flex min-h-10 cursor-pointer items-center text-sm font-medium text-primary">
            Xem thêm {formatNumber(rows.length - FIRST)} tin
          </summary>
          <div className="mt-3">
            <ProgressList rows={rows.slice(FIRST)} />
          </div>
        </details>
      ) : null}
      {rows.some((r) => r.service) ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Phí tuyển hộ chỉ tính cho người do cộng tác viên giới thiệu và đã đi làm. Ứng viên tự nộp hồ sơ không tính
          phí. Phí theo lịch gồm cả mốc chưa tới; người nghỉ trước mốc nào thì bạn không phải trả mốc đó.
        </p>
      ) : null}
    </Panel>
  );
}

function ProgressList({ rows }: { rows: PostingProgressRow[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.id} className="flex flex-col gap-3 rounded-2xl border p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
              <h3 className="font-semibold break-words">{r.title}</h3>
              <p className="text-sm text-muted-foreground">
                Đã nhận {formatNumber(r.hired)}/{formatNumber(r.headcount)} người
                {r.daysToFirstHire !== null
                  ? ` · nhận người đầu tiên sau ${formatNumber(r.daysToFirstHire)} ngày`
                  : r.status === "PUBLISHED" && r.daysOpen !== null
                    ? ` · đã đăng ${formatNumber(r.daysOpen)} ngày`
                    : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {r.status === "CLOSED" ? <ToneBadge tone="neutral">Đã đóng</ToneBadge> : null}
              {r.service?.open ? <ToneBadge tone="success">Đang tuyển hộ</ToneBadge> : null}
              <Button asChild variant="outline" size="sm" className="max-md:h-10">
                <Link
                  href={`/app/tin-tuyen-dung/${r.id}/ho-so`}
                  prefetch={false}
                  aria-label={`Xem hồ sơ của tin ${r.title}`}
                >
                  Xem hồ sơ
                </Link>
              </Button>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-2 text-sm sm:grid-cols-6">
            {PROGRESS_STEPS.map((s) => (
              <div key={s.key} className="flex flex-col justify-between rounded-xl bg-muted/50 px-3 py-2">
                <dt className="text-xs text-muted-foreground">{s.label}</dt>
                <dd className="font-mono text-lg font-semibold tabular">{formatNumber(r.steps[s.key])}</dd>
              </div>
            ))}
          </dl>
          {r.service ? (
            <dl className="grid gap-x-6 gap-y-2 border-t pt-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <Fact label="Cộng tác viên tham gia" value={formatNumber(r.service.collaborators)} />
              <Fact label="Hồ sơ qua cộng tác viên" value={`${formatNumber(r.referred)}/${formatNumber(r.total)}`} />
              <Fact
                label="Phí dự kiến nếu đủ người"
                value={formatCurrency(r.service.feeIfFilled)}
                hint={`${formatCurrency(r.service.feePerHire)} mỗi người do cộng tác viên giới thiệu`}
              />
              <Fact
                label="Phí theo lịch của người đã đi làm"
                value={formatCurrency(r.service.feeDue)}
                hint={`${formatNumber(r.service.placed)} người đã đi làm · đã trả ${formatCurrency(r.service.feePaid)}${
                  r.service.feeCredit
                    ? ` · ${formatCurrency(r.service.feeCredit)} đã trả sớm được hoàn hoặc trừ vào đợt sau`
                    : ""
                }`}
              />
            </dl>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function Fact({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex flex-col">
        <span className="font-semibold tabular">{value}</span>
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      </dd>
    </div>
  );
}
