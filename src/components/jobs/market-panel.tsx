import Link from "next/link";
import {
  ArrowRight01Icon,
  Briefcase01Icon,
  Building06Icon,
  ChartLineData01Icon,
  Clock01Icon,
} from "@hugeicons/core-free-icons";
import { Icon, type IconType } from "@/components/icon";
import { NavLink } from "@/components/nav-link";
import { formatDate, formatRelative } from "@/lib/format";
import { jobHref, jobLocationLabel, jobsHref, type MarketToday } from "@/lib/jobboard";
import { CountUp } from "./count-up";
import { CompanyAvatar } from "./job-card";
import { DailyJobsChart, DemandBars } from "./market-charts";

function Stat({ icon, label, value }: { icon: IconType; label: string; value: number }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white/[0.07] p-3 sm:p-4">
      <span aria-hidden className="hidden size-10 shrink-0 items-center justify-center rounded-2xl bg-white/10 sm:flex">
        <Icon icon={icon} size={20} />
      </span>
      <div className="flex min-w-0 flex-col-reverse">
        <p className="text-2xl leading-tight font-semibold md:text-[28px]">
          <CountUp value={value} />
        </p>
        <p className="text-xs text-pretty text-white/75 sm:truncate sm:text-sm">{label}</p>
      </div>
    </div>
  );
}

/**
 * Khối "Thị trường việc làm hôm nay" ở trang chủ: 3 con số chính, việc mới theo ngày (7 ngày gần nhất),
 * nhu cầu theo ngành hoặc tỉnh/thành và vài tin mới nhất. Nền tối cố định ở cả giao diện sáng và tối (`bg-market`).
 */
export function MarketPanel({ market }: { market: MarketToday }) {
  return (
    <section
      aria-labelledby="thi-truong"
      className="reveal bg-market flex flex-col gap-5 rounded-3xl p-4 text-white md:gap-6 md:p-7"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="thi-truong" className="text-2xl font-semibold tracking-tight text-balance">
            Thị trường việc làm hôm nay{" "}
            <time dateTime={market.today} className="whitespace-nowrap text-(--market-accent)">
              {formatDate(market.today)}
            </time>
          </h2>
          <p className="text-[15px] text-white/75">Số liệu đếm từ các tin tuyển dụng đang mở trên sharejob.vn.</p>
        </div>
        <Link
          href={jobsHref({})}
          prefetch={false}
          className="inline-flex items-center gap-1 rounded-lg text-sm font-semibold text-white outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-white/60"
        >
          Xem tất cả việc làm <Icon icon={ArrowRight01Icon} />
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-5">
        <div className="order-last flex flex-col gap-2 rounded-2xl bg-white/[0.07] p-3 lg:order-first">
          <h3 className="px-1.5 pt-1 text-[15px] font-semibold">Việc làm mới nhất</h3>
          {market.latest.length ? (
            <ul className="flex flex-1 flex-col justify-around gap-1">
              {market.latest.map((job) => (
                <li key={job.id}>
                  <NavLink
                    href={jobHref(job)}
                    className="group flex items-center gap-3 rounded-xl p-1.5 outline-none hover:bg-white/8 focus-visible:ring-[3px] focus-visible:ring-white/60"
                  >
                    <CompanyAvatar name={job.company.name} logo={job.company.logo} mark={job.company.mark} size={44} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-semibold group-hover:underline">{job.title}</span>
                      <span className="truncate text-xs text-white/75">{job.company.name}</span>
                      <span className="truncate text-xs text-white/75">
                        {jobLocationLabel(job.provinces)} · {formatRelative(job.postedAt)}
                      </span>
                    </span>
                  </NavLink>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-1.5 pb-2 text-sm text-white/75">Chưa có tin tuyển dụng mới.</p>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid grid-cols-3 items-stretch gap-2 sm:gap-3">
            <Stat icon={Clock01Icon} label="Việc làm mới 24 giờ qua" value={market.newIn24h} />
            <Stat icon={Briefcase01Icon} label="Việc làm đang tuyển" value={market.open} />
            <Stat icon={Building06Icon} label="Công ty đang tuyển" value={market.companies} />
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2 rounded-2xl bg-white/[0.07] p-4">
              <h3 className="flex items-center gap-2 text-[15px] font-semibold">
                <Icon icon={ChartLineData01Icon} size={18} /> Việc làm mới 7 ngày gần nhất
              </h3>
              <DailyJobsChart data={market.daily} />
            </div>
            <div className="min-w-0 rounded-2xl bg-white/[0.07] p-4">
              <DemandBars byField={market.byField} byProvince={market.byProvince} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
