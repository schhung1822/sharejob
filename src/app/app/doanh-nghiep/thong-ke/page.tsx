import Link from "next/link";
import { Chart01Icon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { EmptyState, KpiCard, PageHeader, Panel } from "@/components/page";
import { filterChip } from "@/lib/filter-chip";
import { STATS_PERIODS, parseStatsPeriod, type DailyPoint } from "@/lib/employer-stats";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import { POSTING_STATUS_LABELS, type PostingStatus } from "@/lib/job-posting";
import { requireUser } from "@/server/auth/session";
import { listPostingProgress } from "@/server/jobposting/progress";
import { employerStats } from "@/server/jobposting/stats";
import { RESPONSE_WINDOW_DAYS, responseDays, roundRate } from "@/lib/hiring";
import { loadOwnBadgeScope, loadOwnResponseStats } from "@/server/jobapply/response";
import { getSetting } from "@/server/settings";
import { Button } from "@/components/ui/button";
import { ProgressPanel } from "./progress";

export const metadata = { title: "Thống kê tin tuyển dụng" };
export const dynamic = "force-dynamic";

const TONES: Record<PostingStatus, "warning" | "success" | "danger" | "neutral"> = {
  PENDING: "warning",
  PUBLISHED: "success",
  REJECTED: "danger",
  CLOSED: "neutral",
};

/** Khoá ngày (yyyy-MM-dd, giờ Việt Nam) → dd/mm/yyyy */
const showDay = (day: string) => formatDate(new Date(`${day}T00:00:00+07:00`));

/** Biểu đồ cột theo ngày bằng CSS (không cần thư viện); số liệu đầy đủ nằm trong bảng ở dưới để dùng bàn phím và đọc màn hình. */
function Bars({ points, field, label }: { points: DailyPoint[]; field: "views" | "applications"; label: string }) {
  const max = Math.max(1, ...points.map((p) => p[field]));
  const total = points.reduce((n, p) => n + p[field], 0);
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-sm font-semibold">
        {label} <span className="font-normal text-muted-foreground">· tổng {formatNumber(total)}</span>
      </figcaption>
      <div
        role="img"
        aria-label={`${label}: tổng ${formatNumber(total)} trong ${points.length} ngày. Số liệu từng ngày ở bảng bên dưới.`}
        className="flex h-32 items-end gap-px rounded-xl border bg-muted/30 p-2"
      >
        {points.map((p) => (
          <span
            key={p.day}
            title={`${showDay(p.day)}: ${p[field]}`}
            className={`min-w-px flex-1 rounded-t-sm ${field === "views" ? "bg-primary" : "bg-brand-blue"}`}
            style={{
              height: `${Math.max(p[field] > 0 ? 4 : 1, (p[field] / max) * 100)}%`,
              opacity: p[field] > 0 ? 1 : 0.25,
            }}
          />
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{points[0] ? showDay(points[0].day) : null}</span>
        <span>{points.length ? showDay(points[points.length - 1].day) : null}</span>
      </div>
    </figure>
  );
}

/**
 * Thống kê tin của người đăng: lượt xem, hồ sơ nhận được, tỉ lệ nộp hồ sơ. Chỉ số tổng hợp; lượt xem lấy từ đo lường
 * first-party đã loại bot, không có danh tính người xem.
 */
export default async function EmployerStatsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const viewer = await requireUser();
  const sp = await searchParams;
  const period = parseStatsPeriod(sp["ky"]);
  const [stats, cfg, response, progress, scope] = await Promise.all([
    employerStats(viewer.id, period),
    getSetting("jobs"),
    loadOwnResponseStats(viewer.id),
    listPostingProgress(viewer.id),
    loadOwnBadgeScope(viewer.id),
  ]);
  const hasData = stats.postings.length > 0;
  // Cùng mốc chờ mà phần tính tỉ lệ đang dùng (0 = tắt email nhắc, vẫn tính sau 48 giờ)
  const graceHours = cfg.employerReminderHours || 48;

  return (
    <>
      <PageHeader title="Thống kê" description="Tiến độ, lượt xem và hồ sơ nhận được của các tin bạn đăng." />

      {hasData ? (
        <nav aria-label="Khoảng thời gian" className="flex flex-wrap gap-2">
          {STATS_PERIODS.map((d) => (
            <Link
              key={d}
              href={`/app/doanh-nghiep/thong-ke?ky=${d}`}
              prefetch={false}
              aria-current={d === period ? "page" : undefined}
              className={filterChip(d === period)}
            >
              {d} ngày qua
            </Link>
          ))}
        </nav>
      ) : null}

      {!hasData ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={Chart01Icon}
            title="Chưa có số liệu"
            description="Khi tin của bạn được duyệt và có người xem, số liệu xuất hiện ở đây."
            action={
              cfg.postingEnabled ? (
                <Button asChild size="lg" variant="outline">
                  <Link href="/app/tin-tuyen-dung/moi">Đăng tin tuyển dụng</Link>
                </Button>
              ) : undefined
            }
          />
        </section>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4">
            <KpiCard label="Lượt xem tin" value={formatNumber(stats.totals.views)} hint={`${period} ngày qua`} />
            <KpiCard
              label="Hồ sơ nhận được"
              value={formatNumber(stats.totals.applications)}
              hint={`${period} ngày qua`}
            />
            <KpiCard
              label="Tỉ lệ nộp hồ sơ"
              value={stats.totals.rate === null ? "-" : formatPercent(stats.totals.rate)}
              hint="Hồ sơ trên lượt xem"
            />
          </div>

          {progress.length ? <ProgressPanel rows={progress} /> : null}

          <Panel
            title="Phản hồi hồ sơ"
            description={`${RESPONSE_WINDOW_DAYS} ngày qua, mọi tin của bạn. Phản hồi = chuyển hồ sơ sang rút gọn, mời phỏng vấn, đề nghị, nhận việc hoặc chưa phù hợp.`}
          >
            {response ? (
              <dl className="grid gap-3 sm:grid-cols-3">
                <div>
                  <dt className="text-sm text-muted-foreground">Tỉ lệ phản hồi</dt>
                  <dd className="text-2xl font-semibold tabular-nums">{formatPercent(roundRate(response.rate))}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Thường phản hồi</dt>
                  <dd className="text-2xl font-semibold tabular-nums">
                    {response.typicalHours === null ? "-" : `${formatNumber(responseDays(response.typicalHours))} ngày`}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Hồ sơ còn chờ</dt>
                  <dd className="text-2xl font-semibold tabular-nums">
                    {formatNumber(response.total - response.responded)}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">
                Chưa có hồ sơ nào nộp đủ {graceHours} giờ trong thời gian này để tính.
              </p>
            )}
            <p className="mt-3 text-sm text-muted-foreground">
              Hồ sơ nộp chưa đủ {graceHours} giờ thì chưa tính. Trả lời cả hồ sơ chưa phù hợp để ứng viên không phải
              chờ. &quot;Thường phản hồi&quot; chỉ có khi ít nhất hai phần ba số hồ sơ đã được phản hồi; chưa đủ thì ghi
              &quot;-&quot;. Chỉ tính thao tác trên sharejob.vn, liên hệ ứng viên ở ngoài không được tính.
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {scope.enabled
                ? `Ứng viên và cộng tác viên thấy số liệu này ở dạng làm tròn (ví dụ "Thường phản hồi trong 3 ngày") trên tin của bạn, tính riêng từng công ty, khi công ty có ít nhất ${formatNumber(scope.min)} hồ sơ được tính.`
                : "Hiện chỉ bạn thấy số liệu này; sharejob.vn chưa hiển thị trên tin."}
              {scope.household ? " Số liệu của hộ kinh doanh không hiển thị ra ngoài." : ""}
              {scope.hidden.length ? ` Đang ẩn theo yêu cầu: ${scope.hidden.join(", ")}.` : ""} Nếu thấy số liệu sai
              hoặc muốn ẩn, bạn liên hệ sharejob.vn.
            </p>
          </Panel>

          <Panel title="Theo ngày" description="Giờ Việt Nam. Cột thấp = ngày ít hoặc không có số liệu.">
            <div className="grid gap-6 lg:grid-cols-2">
              <Bars points={stats.daily} field="views" label="Lượt xem" />
              <Bars points={stats.daily} field="applications" label="Hồ sơ nhận được" />
            </div>
            <details className="mt-4 text-sm">
              <summary className="w-fit cursor-pointer font-medium text-primary underline-offset-4 hover:underline">
                Xem số liệu từng ngày
              </summary>
              <div
                tabIndex={0}
                role="region"
                aria-label="Số liệu từng ngày"
                className="mt-3 max-h-72 overflow-auto rounded-xl border outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Lượt xem và hồ sơ nhận được theo từng ngày</caption>
                  <thead className="sticky top-0 bg-card">
                    <tr className="border-b">
                      <th scope="col" className="px-3 py-2 font-semibold">
                        Ngày
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">
                        Lượt xem
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">
                        Hồ sơ
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...stats.daily].reverse().map((p) => (
                      <tr key={p.day} className="border-b last:border-0">
                        <th scope="row" className="px-3 py-1.5 font-normal tabular-nums">
                          {showDay(p.day)}
                        </th>
                        <td className="px-3 py-1.5 text-right tabular-nums">{formatNumber(p.views)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{formatNumber(p.applications)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </Panel>

          <Panel title="Theo từng tin">
            <div
              tabIndex={0}
              role="region"
              aria-label="Số liệu theo từng tin"
              className="overflow-x-auto outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <table className="w-full min-w-[34rem] text-left text-sm">
                <caption className="sr-only">Lượt xem, hồ sơ và tỉ lệ nộp của từng tin</caption>
                <thead>
                  <tr className="border-b">
                    <th scope="col" className="py-2 pr-3 font-semibold">
                      Tin
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">
                      Lượt xem
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">
                      Hồ sơ
                    </th>
                    <th scope="col" className="py-2 pl-3 text-right font-semibold">
                      Tỉ lệ nộp
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {stats.postings.map((p) => (
                    <tr key={p.id} className="border-b last:border-0">
                      <th scope="row" className="py-2.5 pr-3 font-normal">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-medium break-words">{p.title}</span>
                          <ToneBadge tone={TONES[p.status as PostingStatus] ?? "neutral"}>
                            {POSTING_STATUS_LABELS[p.status as PostingStatus] ?? p.status}
                          </ToneBadge>
                        </span>
                      </th>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(p.views)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(p.applications)}</td>
                      <td className="py-2.5 pl-3 text-right tabular-nums">
                        {p.rate === null ? "-" : formatPercent(p.rate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <p className="px-1 text-sm text-muted-foreground">
            Lượt xem là số lần trang tin được mở (ẩn danh, đã loại công cụ truy cập tự động); một người xem nhiều lần
            được đếm nhiều lần. Người chặn theo dõi không được tính nên tỉ lệ nộp có thể cao hơn thực tế. Hồ sơ tính
            theo ngày ứng viên nộp.
          </p>
        </>
      )}
    </>
  );
}
