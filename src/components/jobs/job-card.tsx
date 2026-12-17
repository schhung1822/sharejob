import {
  Briefcase01Icon,
  Clock01Icon,
  FireIcon,
  InformationCircleIcon,
  Location01Icon,
  Money03Icon,
  StarIcon,
} from "@hugeicons/core-free-icons";
import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { Icon, type IconType } from "@/components/icon";
import { companyGlyph } from "./company-mark";
import { NavLink } from "@/components/nav-link";
import { formatDate, formatPostedAgo, formatSalaryRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isSavableJobId } from "@/lib/saved-jobs";
import { SaveJobButton } from "./saved-jobs";
import { experienceLabel, jobHref, jobLocationLabel, type JobSummary } from "@/lib/jobboard";

/** Nhiều kiểu ô chữ cái (màu nhạt, màu đặc, viền; vuông bo và tròn) để danh sách công ty chưa có logo đỡ đơn điệu. */
const AVATAR_TONES = [
  "rounded-2xl bg-primary/10 text-primary",
  "rounded-full bg-brand-blue/10 text-brand-blue-foreground",
  "rounded-2xl bg-chart-4/15 text-chart-4",
  "rounded-full bg-warning/20 text-warning-foreground",
  "rounded-2xl bg-chart-5/15 text-chart-5",
  "rounded-2xl bg-primary text-primary-foreground",
  "rounded-full bg-foreground text-background",
  "rounded-2xl border-2 border-brand-blue/40 bg-card text-brand-blue-foreground",
  "rounded-full border-2 border-primary/40 bg-card text-primary",
  "rounded-2xl bg-chart-4 text-white",
];

/**
 * Ô đại diện công ty: logo thật nếu có, không thì ô chữ cái. Kiểu ô chữ cái cố định theo tên để một công ty
 * luôn cùng một kiểu. Logo luôn đặt trên nền trắng (kể cả giao diện tối) vì logo thương hiệu vẽ cho nền sáng.
 */
export function CompanyAvatar({
  name,
  logo,
  mark,
  size = 48,
  className,
}: {
  name: string;
  logo?: string | null;
  /** Logo tự thiết kế của công ty minh hoạ (hình vẽ trắng trên ô màu thương hiệu) */
  mark?: { glyph: string; color: string } | null;
  size?: number;
  className?: string;
}) {
  if (logo) {
    return (
      <span
        aria-hidden
        className={cn("flex shrink-0 items-center justify-center rounded-2xl border bg-logo-surface p-1.5", className)}
        style={{ width: size, height: size }}
      >
        {/* Logo người đăng tải lên đã được thu nhỏ khi lưu (256px, WebP) và có cache riêng: không qua bộ tối ưu ảnh của Next */}
        <Image
          src={logo}
          alt=""
          width={size}
          height={size}
          unoptimized={logo.startsWith("/api/")}
          className="size-full object-contain"
        />
      </span>
    );
  }
  const letters = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  if (mark) {
    return (
      <span
        aria-hidden
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden rounded-2xl text-white",
          className,
        )}
        style={{ width: size, height: size, background: mark.color }}
      >
        {/* Vệt sáng chéo cho ô màu bớt phẳng */}
        <span className="absolute inset-0 bg-linear-to-br from-white/30 via-transparent to-black/15" />
        <Icon icon={companyGlyph(mark.glyph)} size={Math.round(size * 0.5)} className="relative" />
      </span>
    );
  }
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center font-semibold",
        AVATAR_TONES[hash % AVATAR_TONES.length],
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
    >
      {letters}
    </span>
  );
}

export function JobFact({ icon, children, strong }: { icon: IconType; children: React.ReactNode; strong?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5",
        strong ? "font-semibold text-primary" : "text-muted-foreground",
      )}
    >
      <Icon icon={icon} size={15} />
      {children}
    </span>
  );
}

/** Thẻ việc làm - cả thẻ bấm được (link phủ toàn thẻ), tải trước trang chi tiết khi rê chuột. */
export function JobCard({ job, className }: { job: JobSummary; className?: string }) {
  return (
    <article
      className={cn(
        "group lift relative flex gap-3 rounded-2xl border bg-card p-4 transition-[border-color,box-shadow] focus-within:border-primary/50 hover:border-primary/50 hover:shadow-card-hover",
        className,
      )}
    >
      <CompanyAvatar name={job.company.name} logo={job.company.logo} mark={job.company.mark} size={56} />
      <SaveJobButton
        jobId={job.id}
        slug={job.slug}
        title={job.title}
        className="absolute top-2.5 right-2.5 max-md:top-1.5 max-md:right-1.5"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className={cn("flex flex-col gap-0.5", isSavableJobId(job.id) && "pr-10 max-md:pr-11")}>
          <h3 className="text-[15px] leading-snug font-semibold">
            <NavLink
              href={jobHref(job)}
              className="line-clamp-2 outline-none after:absolute after:inset-0 after:rounded-2xl group-hover:text-primary focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
            >
              {job.title}
            </NavLink>
          </h3>
          <p className="truncate text-sm text-muted-foreground">{job.company.name}</p>
        </div>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <JobFact icon={Money03Icon} strong>
            {formatSalaryRange(job.salaryMin, job.salaryMax)}
          </JobFact>
          <JobFact icon={Location01Icon}>{jobLocationLabel(job.provinces)}</JobFact>
          <JobFact icon={Briefcase01Icon}>{experienceLabel(job.experienceYears)}</JobFact>
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {job.featured ? (
            <Badge className="bg-brand-blue/10 text-brand-blue-foreground">
              <Icon icon={StarIcon} /> Nổi bật
            </Badge>
          ) : null}
          {job.urgent ? (
            <Badge className="bg-warning/20 text-warning-foreground">
              <Icon icon={FireIcon} /> Tuyển gấp
            </Badge>
          ) : null}
          {job.skills.slice(0, 2).map((s) => (
            <Badge key={s} variant="secondary" className="max-w-40 font-normal">
              <span className="truncate">{s}</span>
            </Badge>
          ))}
          <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Icon icon={Clock01Icon} size={13} />
            <time dateTime={job.postedAt} title={`Đăng ngày ${formatDate(job.postedAt)}`}>
              {formatPostedAgo(job.postedAt)}
            </time>
          </span>
        </div>
      </div>
    </article>
  );
}

/** Ghi chú hiển thị khi trang việc làm đang chạy bằng dữ liệu minh hoạ. */
export function SampleDataNotice({ className }: { className?: string }) {
  return (
    <p
      role="note"
      className={cn(
        "flex items-start gap-2 rounded-2xl border border-dashed bg-card/60 px-4 py-3 text-sm text-muted-foreground",
        className,
      )}
    >
      <Icon icon={InformationCircleIcon} size={18} className="mt-0.5 text-brand-blue" />
      <span>
        Bạn đang xem <strong className="font-semibold text-foreground">dữ liệu minh hoạ</strong> - tên công ty và tin
        tuyển dụng trên trang này là ví dụ, chưa phải tin thật.
      </span>
    </p>
  );
}
