import Link from "next/link";
import { Download01Icon, Globe02Icon, Link01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { KpiCard, Panel, PageHeader } from "@/components/page";
import { MoreMenu } from "@/components/dialogs";
import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import {
  acquisition,
  daily,
  eventCounts,
  funnel,
  overview,
  pages,
  realtime,
  tech,
  ACQ_DIMENSIONS,
  type AcqDimension,
  type TechDimension,
} from "@/server/tracking/stats";
import { channelLabel, eventLabel } from "@/server/tracking/events";
import { formatNumber, formatPercent } from "@/lib/format";
import { delta, fmtDay, fmtEngagement, resolveRange, type RangeParams } from "./_lib/range";
import { RangePicker } from "./_components/range-picker";
import { TrendChart } from "./_components/trend-chart";
import { Realtime } from "./_components/realtime";
import { BarList, DeltaText, Funnel, TabLinks } from "./_components/blocks";

export const metadata = { title: "Phân tích truy cập" };
export const dynamic = "force-dynamic";

const TECH_TABS: Array<{ key: TechDimension; label: string }> = [
  { key: "device", label: "Thiết bị" },
  { key: "browser", label: "Trình duyệt" },
  { key: "os", label: "Hệ điều hành" },
  { key: "country", label: "Quốc gia" },
];

const DEVICE_LABELS: Record<string, string> = { desktop: "Máy tính", mobile: "Điện thoại", tablet: "Máy tính bảng" };

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<RangeParams & { acq?: string; tech?: string }>;
}) {
  const viewer = await requireAdmin("dashboard.view");
  const canConfigure = can(viewer.admin.role, "settings.manage");
  const sp = await searchParams;
  const r = resolveRange(sp);
  const acqDim: AcqDimension = sp.acq && Object.hasOwn(ACQ_DIMENSIONS, sp.acq) ? (sp.acq as AcqDimension) : "channel";
  const techDim: TechDimension = TECH_TABS.some((t) => t.key === sp.tech) ? (sp.tech as TechDimension) : "device";

  const [ov, prevOv, series, prevSeries, rt, acq, pg, tc, ev, fn] = await Promise.all([
    overview(r.current),
    r.previous ? overview(r.previous) : Promise.resolve(null),
    daily(r.current),
    r.previous ? daily(r.previous) : Promise.resolve(null),
    realtime(),
    acquisition(r.current, acqDim),
    pages(r.current, 15),
    tech(r.current, techDim, 10),
    eventCounts(r.current),
    funnel(r.current),
  ]);

  const baseQuery = (patch: Record<string, string>) => {
    const q = new URLSearchParams(r.query);
    if (sp.acq) q.set("acq", sp.acq);
    if (sp.tech) q.set("tech", sp.tech);
    for (const [k, v] of Object.entries(patch)) q.set(k, v);
    return `?${q.toString()}`;
  };
  const exportHref = (type: string) => `/admin/phan-tich/xuat?${r.query}&type=${type}${sp.acq ? `&acq=${sp.acq}` : ""}`;
  const days = r.current.days;

  return (
    <>
      <PageHeader
        title="Phân tích truy cập"
        description="Lưu lượng, nguồn truy cập và chuyển đổi theo ngày - giờ Việt Nam."
        action={
          <Button asChild variant="brand" size="lg">
            <a href={exportHref("daily")}>
              <Icon icon={Download01Icon} /> Xuất CSV
            </a>
          </Button>
        }
        more={
          <MoreMenu
            items={[
              { label: "Xuất bảng nguồn truy cập", icon: Download01Icon, href: exportHref("acquisition") },
              { label: "Xuất bảng trang", icon: Download01Icon, href: exportHref("pages") },
              { label: "Xuất sự kiện", icon: Download01Icon, href: exportHref("events") },
              "separator",
              { label: "Nguồn đăng ký", icon: Globe02Icon, href: "/admin/phan-tich/nguon" },
              ...(canConfigure ? [{ label: "Cấu hình theo dõi", icon: Link01Icon, href: "/admin/theo-doi" }] : []),
            ]}
          />
        }
      />

      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <RangePicker value={r.key} from={days[0]} to={days[days.length - 1]} compare={r.compare} />
        <p className="text-sm text-muted-foreground">
          {fmtDay(days[0])} - {fmtDay(days[days.length - 1])}
          {r.previous
            ? ` · so với ${fmtDay(r.previous.days[0])} - ${fmtDay(r.previous.days[r.previous.days.length - 1])}`
            : ""}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard
          label="Người dùng"
          value={formatNumber(ov.users)}
          hint={r.previous ? <DeltaText value={delta(ov.users, prevOv?.users)} /> : undefined}
        />
        <KpiCard
          label="Người dùng mới"
          value={formatNumber(ov.newUsers)}
          hint={r.previous ? <DeltaText value={delta(ov.newUsers, prevOv?.newUsers)} /> : undefined}
        />
        <KpiCard
          label="Phiên"
          value={formatNumber(ov.sessions)}
          hint={r.previous ? <DeltaText value={delta(ov.sessions, prevOv?.sessions)} /> : undefined}
        />
        <KpiCard
          label="Lượt xem trang"
          value={formatNumber(ov.pageviews)}
          hint={r.previous ? <DeltaText value={delta(ov.pageviews, prevOv?.pageviews)} /> : undefined}
        />
        <KpiCard
          label="Thời gian tương tác TB / người"
          value={fmtEngagement(ov.avgEngagementMs)}
          hint={r.previous ? <DeltaText value={delta(ov.avgEngagementMs, prevOv?.avgEngagementMs)} /> : undefined}
        />
        <KpiCard
          label="Tỉ lệ tương tác"
          value={formatPercent(ov.engagementRate)}
          hint={r.previous ? <DeltaText value={delta(ov.engagementRate, prevOv?.engagementRate)} /> : undefined}
        />
        <KpiCard
          label="Đăng ký"
          value={formatNumber(ov.signups)}
          hint={r.previous ? <DeltaText value={delta(ov.signups, prevOv?.signups)} /> : undefined}
        />
        <KpiCard
          label="Tỉ lệ chuyển đổi đăng ký"
          value={formatPercent(ov.conversionRate)}
          hint={r.previous ? <DeltaText value={delta(ov.conversionRate, prevOv?.conversionRate)} /> : undefined}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Panel
          title="Xu hướng theo ngày"
          description="Rê chuột lên biểu đồ để xem số liệu từng ngày."
          className="min-w-0 xl:col-span-2"
        >
          <TrendChart current={series} previous={prevSeries} currentLabel={r.label} />
        </Panel>
        <Panel title="Thời gian thực" description="Tự làm mới mỗi 30 giây." className="min-w-0">
          <Realtime initial={rt} />
        </Panel>
      </div>

      <Panel
        title="Nguồn truy cập"
        description="Thuộc tính lấy từ lần truy cập đầu tiên của mỗi phiên (UTM, referrer, click ID)."
        actions={
          <TabLinks
            active={acqDim}
            items={(Object.keys(ACQ_DIMENSIONS) as AcqDimension[]).map((k) => ({
              key: k,
              label: ACQ_DIMENSIONS[k].label,
              href: baseQuery({ acq: k }),
            }))}
          />
        }
        bodyClassName="p-0 md:p-0"
      >
        <div className="overflow-x-auto px-5 pb-5 md:px-6 md:pb-6">
          {acq.length ? (
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="py-2.5 pr-3 text-left font-medium">{ACQ_DIMENSIONS[acqDim].label}</th>
                  <th className="px-3 py-2.5 text-right font-medium">Phiên</th>
                  <th className="px-3 py-2.5 text-right font-medium">Người dùng</th>
                  <th className="px-3 py-2.5 text-right font-medium">Tỉ lệ tương tác</th>
                  <th className="px-3 py-2.5 text-right font-medium">Đăng ký</th>
                  <th className="px-3 py-2.5 text-right font-medium">CV tạo</th>
                  <th className="py-2.5 pl-3 text-right font-medium">Tỉ lệ chuyển đổi</th>
                </tr>
              </thead>
              <tbody>
                {acq.map((row) => (
                  <tr key={row.key} className="border-b last:border-0">
                    <td className="max-w-80 truncate py-2.5 pr-3 font-medium">
                      {acqDim === "channel" ? (
                        channelLabel(row.key)
                      ) : acqDim === "landing" ? (
                        <span className="font-mono text-[13px]">{row.key}</span>
                      ) : (
                        row.key
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular">{formatNumber(row.sessions)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular">{formatNumber(row.users)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular">
                      {formatPercent(row.sessions ? row.engaged / row.sessions : 0)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular">{formatNumber(row.signups)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular">{formatNumber(row.cvs)}</td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular">
                      {formatPercent(row.users ? row.signups / row.users : 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">Chưa có lượt truy cập trong khoảng này.</p>
          )}
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel title="Phễu chuyển đổi" description="Người đăng ký trong kỳ và hành trình của họ.">
          <Funnel steps={fn} />
        </Panel>
        <Panel title="Sự kiện" description="Số lần và số người kích hoạt.">
          <BarList
            valueLabel="Số lần"
            rows={ev.map((e) => ({
              key: e.name,
              label: eventLabel(e.name),
              sub: <span className="font-mono">{e.name}</span>,
              value: e.count,
            }))}
          />
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel
          title="Trang & màn hình"
          description="Lượt xem và thời gian tương tác trung bình."
          bodyClassName="p-0 md:p-0"
        >
          <div className="overflow-x-auto px-5 pb-5 md:px-6 md:pb-6">
            {pg.length ? (
              <table className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="py-2.5 pr-3 text-left font-medium">Trang</th>
                    <th className="px-3 py-2.5 text-right font-medium">Lượt xem</th>
                    <th className="px-3 py-2.5 text-right font-medium">Người dùng</th>
                    <th className="py-2.5 pl-3 text-right font-medium">Tương tác TB</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.map((p) => (
                    <tr key={p.path} className="border-b last:border-0">
                      <td className="max-w-72 py-2.5 pr-3">
                        <span className="block truncate font-mono text-[13px]">{p.path}</span>
                        {p.title ? (
                          <span className="block truncate text-xs text-muted-foreground">{p.title}</span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular">{formatNumber(p.views)}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular">{formatNumber(p.users)}</td>
                      <td className="py-2.5 pl-3 text-right tabular">
                        {fmtEngagement(p.users ? Number(p.eng) / p.users : 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">Chưa có lượt xem trang.</p>
            )}
          </div>
        </Panel>
        <Panel
          title="Công nghệ & địa lý"
          actions={
            <TabLinks
              active={techDim}
              items={TECH_TABS.map((t) => ({ key: t.key, label: t.label, href: baseQuery({ tech: t.key }) }))}
            />
          }
        >
          <BarList
            valueLabel="Người dùng"
            empty={
              techDim === "country" ? "Máy chủ chưa cung cấp thông tin quốc gia (cần CDN như Cloudflare)." : undefined
            }
            rows={tc.map((t) => ({
              key: t.key ?? "unknown",
              label: techDim === "device" ? (DEVICE_LABELS[t.key ?? ""] ?? t.key ?? "Không rõ") : (t.key ?? "Không rõ"),
              sub: `${formatNumber(t.sessions)} phiên`,
              value: t.users,
            }))}
          />
        </Panel>
      </div>

      <p className="px-1 text-xs leading-relaxed text-muted-foreground">
        Người chưa đồng ý cookie phân tích được đếm ẩn danh (mã xoay theo ngày, không lưu IP), nên số người dùng có thể
        cao hơn thực tế khi một người quay lại vào ngày khác. Trang quản trị không được tính. Dữ liệu sự kiện lưu 14
        tháng.{" "}
        {canConfigure ? (
          <Link href="/admin/theo-doi" className="font-medium text-primary">
            Cấu hình theo dõi
          </Link>
        ) : null}
      </p>
    </>
  );
}
