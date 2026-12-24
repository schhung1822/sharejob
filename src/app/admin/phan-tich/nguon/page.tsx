import Link from "next/link";
import { ArrowRight01Icon, ChartHistogramIcon, Download01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { KpiCard, Panel, PageHeader, EmptyState } from "@/components/page";
import { MoreMenu } from "@/components/dialogs";
import { can } from "@/server/auth/rbac";
import { requireAdmin } from "@/server/auth/session";
import {
  candidateSources,
  candidateSourcesDaily,
  SOURCE_DIMENSIONS,
  type SourceDimension,
} from "@/server/tracking/stats";
import { channelLabel } from "@/server/tracking/events";
import { formatNumber, formatPercent } from "@/lib/format";
import { fmtDay, resolveRange, type RangeParams } from "../_lib/range";
import { RangePicker } from "../_components/range-picker";
import { BarList, TabLinks } from "../_components/blocks";

export const metadata = { title: "Nguồn đăng ký" };
export const dynamic = "force-dynamic";

const DIM_TO_FILTER: Partial<Record<SourceDimension, string>> = {
  channel: "channel",
  source: "utmSource",
  campaign: "utmCampaign",
};

export default async function SourcesPage({ searchParams }: { searchParams: Promise<RangeParams & { dim?: string }> }) {
  const viewer = await requireAdmin("dashboard.view");
  const canUsers = can(viewer.admin.role, "candidates.view");
  const sp = await searchParams;
  const r = resolveRange({ ...sp, compare: "0" });
  const dim: SourceDimension =
    sp.dim && Object.hasOwn(SOURCE_DIMENSIONS, sp.dim) ? (sp.dim as SourceDimension) : "channel";
  const [rows, byChannel, dailyRows] = await Promise.all([
    candidateSources(r.current, dim),
    dim === "channel" ? Promise.resolve(null) : candidateSources(r.current, "channel"),
    candidateSourcesDaily(r.current),
  ]);
  const channels = byChannel ?? rows;
  const total = channels.reduce((s, x) => s + x.signups, 0);
  const known = channels.filter((x) => x.key !== "Direct" && x.key !== "Không rõ").reduce((s, x) => s + x.signups, 0);
  const profiles = channels.reduce((s, x) => s + x.profiles, 0);
  const withCv = channels.reduce((s, x) => s + x.withCv, 0);
  const days = r.current.days;
  const perDay = new Map<string, number>();
  for (const d of dailyRows) perDay.set(d.day, (perDay.get(d.day) ?? 0) + d.n);
  const maxDay = Math.max(1, ...days.map((d) => perDay.get(d) ?? 0));

  const q = (patch: Record<string, string>) => {
    const p = new URLSearchParams(r.query);
    p.delete("compare");
    if (sp.dim) p.set("dim", sp.dim);
    for (const [k, v] of Object.entries(patch)) p.set(k, v);
    return `?${p.toString()}`;
  };
  const candidatesHref = (key: string) => {
    const field = DIM_TO_FILTER[dim];
    if (!field || !canUsers) return null;
    const p = new URLSearchParams({ [field]: key, createdFrom: days[0], createdTo: days[days.length - 1] });
    return `/admin/nguoi-dung?${p.toString()}`;
  };
  const exportHref = `/admin/phan-tich/xuat?${r.query}&type=sources&dim=${dim}`;

  return (
    <>
      <PageHeader
        title="Nguồn đăng ký"
        description="Người dùng đăng ký từ kênh nào (UTM, referrer, click ID - lần chạm đầu) và chất lượng của từng nguồn."
        action={
          <Button asChild variant="brand" size="lg">
            <a href={exportHref}>
              <Icon icon={Download01Icon} /> Xuất CSV
            </a>
          </Button>
        }
        more={
          <MoreMenu items={[{ label: "Phân tích truy cập", icon: ChartHistogramIcon, href: "/admin/phan-tich" }]} />
        }
      />
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <RangePicker value={r.key} from={days[0]} to={days[days.length - 1]} compare={false} showCompare={false} />
        <p className="text-sm text-muted-foreground">
          Ngày đăng ký {fmtDay(days[0])} - {fmtDay(days[days.length - 1])}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard label="Người đăng ký mới" value={formatNumber(total)} />
        <KpiCard
          label="Có nguồn xác định"
          value={formatPercent(total ? known / total : 0)}
          hint={`${formatNumber(known)} người không phải truy cập trực tiếp`}
        />
        <KpiCard
          label="Hoàn thiện hồ sơ"
          value={formatPercent(total ? profiles / total : 0)}
          hint={`${formatNumber(profiles)} người`}
        />
        <KpiCard
          label="Đã tạo CV"
          value={formatPercent(total ? withCv / total : 0)}
          hint={`${formatNumber(withCv)} người`}
        />
      </div>

      {total === 0 ? (
        <Panel>
          <EmptyState
            icon={ChartHistogramIcon}
            title="Chưa có ai đăng ký trong khoảng này"
            description="Gắn UTM vào liên kết quảng cáo (utm_source, utm_medium, utm_campaign) để biết người đăng ký đến từ đâu."
          />
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <Panel title="Theo kênh" className="min-w-0 lg:col-span-2">
              <BarList
                valueLabel="Người đăng ký"
                rows={channels.map((c) => ({
                  key: c.key,
                  label: channelLabel(c.key),
                  sub: formatPercent(total ? c.signups / total : 0),
                  value: c.signups,
                  href: !canUsers
                    ? undefined
                    : `/admin/nguoi-dung?${new URLSearchParams({ channel: c.key, createdFrom: days[0], createdTo: days[days.length - 1] }).toString()}`,
                }))}
              />
            </Panel>
            <Panel title="Đăng ký theo ngày" className="min-w-0 lg:col-span-3">
              <div className="flex h-44 items-end gap-[2px]" role="img" aria-label="Số người đăng ký mỗi ngày">
                {days.map((d) => {
                  const v = perDay.get(d) ?? 0;
                  return (
                    <div
                      key={d}
                      className="group relative h-full flex-1"
                      title={`${fmtDay(d)}: ${formatNumber(v)} người`}
                    >
                      <div
                        className="absolute inset-x-0 bottom-0 rounded-t-[4px] bg-chart-1 transition-opacity group-hover:opacity-80"
                        style={{ height: `${v ? Math.max(3, (v / maxDay) * 100) : 1}%`, opacity: v ? 1 : 0.2 }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
                <span>{fmtDay(days[0])}</span>
                <span>Cao nhất {formatNumber(maxDay)}/ngày</span>
                <span>{fmtDay(days[days.length - 1])}</span>
              </div>
            </Panel>
          </div>

          <Panel
            title="Chi tiết nguồn"
            actions={
              <TabLinks
                active={dim}
                items={(Object.keys(SOURCE_DIMENSIONS) as SourceDimension[]).map((k) => ({
                  key: k,
                  label: SOURCE_DIMENSIONS[k].label,
                  href: q({ dim: k }),
                }))}
              />
            }
            bodyClassName="p-0 md:p-0"
          >
            <div className="overflow-x-auto px-5 pb-5 md:px-6 md:pb-6">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="py-2.5 pr-3 text-left font-medium">{SOURCE_DIMENSIONS[dim].label}</th>
                    <th className="px-3 py-2.5 text-right font-medium">Người đăng ký</th>
                    <th className="px-3 py-2.5 text-right font-medium">Hoàn thiện hồ sơ</th>
                    <th className="px-3 py-2.5 text-right font-medium">Có CV</th>
                    <th className="px-3 py-2.5 text-right font-medium">Tổng CV</th>
                    <th className="px-3 py-2.5 text-right font-medium">Đồng ý nhận tin</th>
                    <th className="py-2.5 pl-3 text-right font-medium">
                      <span className="sr-only">Xem người dùng</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((x) => {
                    const href = candidatesHref(x.key);
                    return (
                      <tr key={x.key} className="border-b last:border-0">
                        <td className="max-w-80 truncate py-2.5 pr-3 font-medium">
                          {dim === "channel" ? (
                            channelLabel(x.key)
                          ) : dim === "landing" ? (
                            <span className="font-mono text-[13px]">{x.key}</span>
                          ) : (
                            x.key
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular">{formatNumber(x.signups)}</td>
                        <td className="px-3 py-2.5 text-right tabular">
                          <span className="font-mono">{formatNumber(x.profiles)}</span>{" "}
                          <span className="text-xs text-muted-foreground">
                            ({formatPercent(x.signups ? x.profiles / x.signups : 0)})
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular">
                          <span className="font-mono">{formatNumber(x.withCv)}</span>{" "}
                          <span className="text-xs text-muted-foreground">
                            ({formatPercent(x.signups ? x.withCv / x.signups : 0)})
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular">{formatNumber(x.cvs)}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular">{formatNumber(x.marketing)}</td>
                        <td className="py-2.5 pl-3 text-right">
                          {href ? (
                            <Link
                              href={href}
                              className="inline-flex items-center gap-1 text-sm font-medium text-primary"
                            >
                              Xem <Icon icon={ArrowRight01Icon} />
                            </Link>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}

      <Panel
        title="Cách gắn UTM cho liên kết quảng cáo"
        description="Mỗi đường dẫn quảng cáo nên có ít nhất utm_source, utm_medium và utm_campaign."
      >
        <pre className="overflow-x-auto rounded-xl bg-muted p-4 font-mono text-[13px]">
          {`${process.env.APP_URL ?? "https://ai-cv.noti.vn"}/?utm_source=facebook&utm_medium=cpc&utm_campaign=tuyen-sinh-11-2026&utm_content=video-a`}
        </pre>
        <ul className="mt-3 flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
          <li>
            <strong className="text-foreground">utm_medium</strong>: cpc / paid_social (trả phí) · social (tự nhiên) ·
            email · referral.
          </li>
          <li>Click ID (gclid, fbclid, ttclid) được nhận diện tự động là kênh trả phí.</li>
          <li>Truy cập từ Zalo được tách thành kênh riêng.</li>
        </ul>
      </Panel>
    </>
  );
}
