import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight01Icon,
  Call02Icon,
  Location01Icon,
  Mail01Icon,
  Search01Icon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Icon, type IconType } from "@/components/icon";
import { PARTNERS } from "@/lib/handbook";
import { JOB_LEVEL_LABELS, JOB_TYPES, JOB_TYPE_LABELS, jobsHref, type JobLevel } from "@/lib/jobboard";
import { cn } from "@/lib/utils";
import { getFieldStats, getProvinceStats } from "@/server/jobboard";
import { LEGAL_META } from "@/server/legal";

type FooterLink = { href: string; label: string };

const LINK =
  "rounded-sm text-white/75 underline-offset-4 outline-none transition-colors hover:text-white hover:underline focus-visible:ring-[3px] focus-visible:ring-white/60";

/** Cấp bậc đưa lên chân trang (đủ đại diện, không liệt kê hết). */
const FOOTER_LEVELS: JobLevel[] = ["intern", "fresher", "senior", "manager"];

/** Giá trị cài đặt đã được điền thật chưa? Mặc định khi seed có dạng "[Tên pháp nhân]" - không đưa lên trang. */
export function isFilled(value: string | null | undefined): value is string {
  const v = (value ?? "").trim();
  return v !== "" && !/^\[.*\]$/.test(v);
}

function Group({ title, links, more }: { title: string; links: FooterLink[]; more?: FooterLink }) {
  if (!links.length) return null;
  return (
    <nav aria-label={title} className="flex flex-col gap-3.5">
      <p className="text-[13px] font-semibold tracking-[0.08em] text-white uppercase">{title}</p>
      <ul className="flex flex-col gap-2.5 text-sm">
        {links.map((l) => (
          <li key={`${l.href}|${l.label}`}>
            {l.href.startsWith("mailto:") ? (
              <a href={l.href} className={cn(LINK, "break-words")}>
                {l.label}
              </a>
            ) : (
              <Link href={l.href} prefetch={false} className={LINK}>
                {l.label}
              </Link>
            )}
          </li>
        ))}
        {more ? (
          <li>
            <Link
              href={more.href}
              prefetch={false}
              className={cn(LINK, "inline-flex items-center gap-1 font-medium text-white")}
            >
              {more.label} <Icon icon={ArrowRight01Icon} />
            </Link>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}

function ContactRow({ icon, href, children }: { icon: IconType; href?: string; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <Icon icon={icon} size={18} className="mt-0.5 shrink-0 text-(--market-accent)" />
      {href ? (
        <a href={href} className={cn(LINK, "break-words text-white/90")}>
          {children}
        </a>
      ) : (
        <span className="text-white/90">{children}</span>
      )}
    </li>
  );
}

/**
 * Chân trang của các trang công khai: nhóm link (giới thiệu, ứng viên, việc theo khu vực / ngành / hình thức / cấp bậc),
 * thẻ thương hiệu + liên hệ, đối tác và thông tin pháp nhân.
 * Khu vực và ngành lấy theo số việc đang tuyển; thông tin pháp nhân lấy từ Admin › Cài đặt và chỉ hiện mục đã điền thật.
 */
export async function PublicFooter({
  site,
  company,
  loggedIn,
}: {
  site: { name: string; tagline: string };
  company: {
    name: string;
    taxCode: string;
    address: string;
    email: string;
    phone: string;
    representative: string;
    dpoEmail: string;
  };
  loggedIn: boolean;
}) {
  // Chân trang nằm ở mọi trang công khai: lỗi đọc số liệu việc làm không được làm hỏng cả trang
  const [provinces, fields] = await Promise.all([getProvinceStats().catch(() => []), getFieldStats().catch(() => [])]);
  const topProvinces = provinces
    .filter((p) => !p.isRemote && p.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "vi"))
    .slice(0, 5);
  const remote = provinces.find((p) => p.isRemote && p.count > 0);
  const topFields = fields.filter((f) => f.count > 0).slice(0, 6);
  const hasEntity = isFilled(company.name);
  const entityFacts = [
    isFilled(company.taxCode) ? `Mã số thuế: ${company.taxCode}` : null,
    isFilled(company.representative) ? `Người đại diện: ${company.representative}` : null,
  ].filter((v): v is string => v !== null);

  return (
    <footer className="bg-market mt-16 text-white">
      <div className="mx-auto flex max-w-page flex-col gap-10 px-4 py-12 md:gap-12 md:px-6 md:py-14">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
          <div className="flex flex-col gap-10">
            <Group
              title={`Về ${site.name}`}
              links={[
                { href: "/gioi-thieu", label: "Giới thiệu" },
                { href: "/gioi-thieu#doi-tac", label: "Đối tác của dự án" },
                { href: "/cam-nang", label: "Cẩm nang xin việc" },
              ]}
            />
            <Group
              title="Chính sách"
              links={Object.values(LEGAL_META).map((v) => ({ href: v.path, label: v.title }))}
            />
          </div>
          <div className="flex flex-col gap-10">
            <Group
              title="Dành cho ứng viên"
              links={[
                { href: "/viec-lam", label: "Tìm việc làm" },
                { href: "/ban-do-viec-lam", label: "Bản đồ việc làm" },
                { href: "/cv-ai", label: "Tạo CV bằng AI" },
                { href: jobsHref({ sort: "luong-cao" }), label: "Việc làm lương cao" },
                loggedIn ? { href: "/bat-dau", label: "Vào ứng dụng" } : { href: "/dang-nhap", label: "Đăng nhập" },
              ]}
            />
            <Group
              title="Dữ liệu của bạn"
              links={[
                { href: "/app/quyen-du-lieu", label: "Quyền dữ liệu của tôi" },
                { href: "/cookie#cai-dat", label: "Cài đặt cookie" },
                ...(isFilled(company.dpoEmail)
                  ? [{ href: `mailto:${company.dpoEmail}`, label: `Liên hệ bảo vệ dữ liệu: ${company.dpoEmail}` }]
                  : []),
              ]}
            />
          </div>
          <div className="flex flex-col gap-10">
            <Group
              title="Việc làm theo khu vực"
              links={[
                ...topProvinces.map((p) => ({
                  href: jobsHref({ province: p.slug }),
                  label: `Việc làm tại ${p.name}`,
                })),
                ...(remote ? [{ href: jobsHref({ province: remote.slug }), label: remote.name }] : []),
              ]}
              more={{ href: "/ban-do-viec-lam", label: "Xem trên bản đồ" }}
            />
            <Group
              title="Việc làm theo hình thức"
              links={JOB_TYPES.map((t) => ({ href: jobsHref({ type: t }), label: JOB_TYPE_LABELS[t] }))}
            />
          </div>
          <div className="flex flex-col gap-10">
            <Group
              title="Việc làm theo ngành nghề"
              links={topFields.map((f) => ({ href: jobsHref({ field: f.slug }), label: f.name }))}
              more={{ href: "/#nganh-nghe", label: "Xem tất cả ngành" }}
            />
            <Group
              title="Việc làm theo cấp bậc"
              links={FOOTER_LEVELS.map((l) => ({ href: jobsHref({ level: l }), label: JOB_LEVEL_LABELS[l] }))}
            />
          </div>
        </div>

        <div className="grid gap-8 rounded-3xl border border-white/10 bg-white/[0.06] p-5 md:grid-cols-[1.2fr_1fr] md:items-center md:gap-10 md:p-8">
          <div className="flex flex-col gap-4">
            <Link
              href="/"
              aria-label={`${site.name} - trang chủ`}
              className="w-fit rounded-2xl bg-logo-surface px-3.5 py-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-white/60"
            >
              <Logo height={28} />
            </Link>
            <p className="max-w-md text-[15px] text-pretty text-white/90">{site.tagline}</p>
            <ul className="flex flex-col gap-2.5 text-sm">
              {isFilled(company.address) ? <ContactRow icon={Location01Icon}>{company.address}</ContactRow> : null}
              {isFilled(company.phone) ? (
                <ContactRow icon={Call02Icon} href={`tel:${company.phone.replace(/[^\d+]/g, "")}`}>
                  {company.phone}
                </ContactRow>
              ) : null}
              {isFilled(company.email) ? (
                <ContactRow icon={Mail01Icon} href={`mailto:${company.email}`}>
                  {company.email}
                </ContactRow>
              ) : null}
            </ul>
          </div>
          <div className="flex flex-col gap-4 md:items-center md:text-center">
            <p className="text-2xl font-semibold tracking-tight text-balance">Sẵn sàng cho công việc tiếp theo?</p>
            <p className="max-w-sm text-sm text-pretty text-white/75">
              Tìm việc theo khu vực và ngành nghề, rồi tạo CV khớp đúng vị trí bạn chọn.
            </p>
            <div className="flex flex-wrap gap-3 md:justify-center">
              <Button
                asChild
                size="lg"
                className="bg-white text-(--market-from) hover:bg-white/90 focus-visible:ring-white/60"
              >
                <Link href="/viec-lam" prefetch={false}>
                  <Icon icon={Search01Icon} /> Tìm việc làm
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white focus-visible:ring-white/60"
              >
                <Link href="/cv-ai" prefetch={false}>
                  <Icon icon={SparklesIcon} /> Tạo CV bằng AI
                </Link>
              </Button>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <p className="text-[13px] font-semibold tracking-[0.08em] uppercase">Đối tác của dự án</p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {PARTNERS.map((p) => (
              <li
                key={p.slug}
                className={cn(
                  "flex h-16 items-center justify-center rounded-2xl border border-white/10 px-4 py-3",
                  p.dark ? "bg-logo-surface-dark" : "bg-logo-surface",
                )}
              >
                {/* Tên đọc bằng chữ ẩn; ảnh để alt rỗng cho khỏi trùng tên với logo ở trang Giới thiệu */}
                <span className="sr-only">{p.name}</span>
                <Image src={p.logo} alt="" width={160} height={64} className="max-h-full w-auto object-contain" />
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-5 border-t border-white/10 pt-7 text-sm text-white/75">
          {hasEntity ? (
            <div className="flex flex-col gap-1.5">
              <p className="text-base font-semibold text-white">{company.name}</p>
              {entityFacts.length ? <p>{entityFacts.join(" · ")}</p> : null}
              {isFilled(company.address) ? <p>Trụ sở: {company.address}</p> : null}
            </div>
          ) : null}
          <div className="flex flex-col gap-2 text-xs sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {new Date().getFullYear()} {hasEntity ? `${company.name} · ` : ""}
              {site.name}
            </p>
            <p>
              CV và một số bài viết trên trang được tạo có AI hỗ trợ ·{" "}
              <Link href={LEGAL_META.AI_NOTICE.path} prefetch={false} className={cn(LINK, "text-white")}>
                Tìm hiểu thêm
              </Link>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
