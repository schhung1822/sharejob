import Image from "next/image";
import Link from "next/link";
import { Call02Icon, Location01Icon, Mail01Icon } from "@hugeicons/core-free-icons";
import { Logo } from "@/components/brand/logo";
import { Icon, type IconType } from "@/components/icon";
import { SocialLinks } from "@/components/social-links";
import { AUDIENCES } from "@/lib/audience";
import { footerPartners, partnerAlt, partnerLinkLabel } from "@/lib/handbook";
import { jobsHref } from "@/lib/jobboard";
import { resumeHref } from "@/lib/resume-path";
import { isFilled } from "@/lib/setting-filled";
import { socialLinks, type SocialKey } from "@/lib/support-links";
import { cn } from "@/lib/utils";
import { getFieldStats, getProvinceStats } from "@/server/jobboard";
import { LEGAL_META } from "@/server/legal";

type FooterLink = { href: string; label: string };

const LINK =
  "rounded-sm text-white/75 underline-offset-4 outline-none transition-colors hover:text-white hover:underline focus-visible:ring-[3px] focus-visible:ring-white/60";
const TITLE = "text-[13px] font-semibold tracking-[0.08em] text-white uppercase";

function FooterAnchor({ href, label }: FooterLink) {
  // mailto và /tiep-tuc không phải trang: dùng thẻ <a> thường
  return href.startsWith("mailto:") || href.startsWith("/tiep-tuc") ? (
    <a href={href} className={cn(LINK, "break-words")}>
      {label}
    </a>
  ) : (
    <Link href={href} prefetch={false} className={LINK}>
      {label}
    </Link>
  );
}

function Group({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <nav aria-label={title} className="flex flex-col gap-3.5">
      <p className={TITLE}>{title}</p>
      <ul className="flex flex-col gap-2.5 text-sm">
        {links.map((l) => (
          <li key={`${l.href}|${l.label}`}>
            <FooterAnchor {...l} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Dãy link nằm ngang (việc làm theo khu vực / ngành). Không có tin nào thì ẩn cả dãy. */
function LinkRow({ title, links }: { title: string; links: FooterLink[] }) {
  if (!links.length) return null;
  return (
    <nav aria-label={title} className="flex flex-col gap-2 md:flex-row md:gap-6">
      <p className={cn(TITLE, "shrink-0 md:w-56")}>{title}</p>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {links.map((l) => (
          <li key={l.href}>
            <FooterAnchor {...l} />
          </li>
        ))}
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
 * Chân trang của các trang công khai: thương hiệu + liên hệ, một cột link cho mỗi nhóm người xem,
 * việc làm theo khu vực / ngành, đối tác, chính sách và thông tin pháp nhân.
 * Khu vực và ngành lấy theo số việc đang tuyển; thông tin pháp nhân lấy từ Admin › Cài đặt và chỉ hiện mục đã điền thật.
 */
export async function PublicFooter({
  site,
  company,
  loggedIn,
  postingEnabled,
  showFees,
  showMap,
}: {
  site: { name: string; tagline: string } & Partial<Record<SocialKey, string>>;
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
  /** Cài đặt jobs.postingEnabled */
  postingEnabled: boolean;
  /** Cài đặt partner.showFees */
  showFees: boolean;
  /** Cài đặt map.showInNav */
  showMap: boolean;
}) {
  // Chân trang nằm ở mọi trang công khai: lỗi đọc số liệu việc làm không được làm hỏng cả trang
  const [provinces, fields] = await Promise.all([getProvinceStats().catch(() => []), getFieldStats().catch(() => [])]);
  const topProvinces = provinces
    .filter((p) => !p.isRemote && p.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "vi"))
    .slice(0, 6);
  const topFields = fields.filter((f) => f.count > 0).slice(0, 6);
  const audienceLinks = (key: "employer" | "recruiter") =>
    AUDIENCES.find((a) => a.key === key)!.nav.filter((l) => (showFees || !l.needsFees) && (showMap || !l.needsMap));
  const hasEntity = isFilled(company.name);
  const entityFacts = [
    isFilled(company.taxCode) ? `Mã số thuế: ${company.taxCode}` : null,
    isFilled(company.representative) ? `Người đại diện: ${company.representative}` : null,
  ].filter((v): v is string => v !== null);

  return (
    <footer className="bg-market mt-16 text-white md:mt-24">
      <div className="mx-auto flex max-w-page flex-col gap-10 px-4 py-16 md:px-6 md:py-20">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
          <div className="col-span-2 flex flex-col gap-4 lg:col-span-1">
            <Link
              href="/"
              aria-label={`${site.name} - trang chủ`}
              className="w-fit rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-white/60"
            >
              <Logo height={36} white />
            </Link>
            <p className="max-w-xs text-sm text-pretty text-white/85">{site.tagline}</p>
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
            <SocialLinks links={socialLinks(site)} siteName={site.name} />
          </div>
          <Group
            title="Dành cho ứng viên"
            links={[
              { href: "/viec-lam", label: "Tìm việc làm" },
              ...(showMap ? [{ href: "/ban-do-viec-lam", label: "Bản đồ việc làm" }] : []),
              { href: "/cv-ai", label: "Tạo CV bằng AI" },
              { href: "/cam-nang", label: "Cẩm nang xin việc" },
              loggedIn ? { href: "/bat-dau", label: "Vào ứng dụng" } : { href: "/dang-nhap", label: "Đăng nhập" },
            ]}
          />
          <Group
            title="Dành cho doanh nghiệp"
            links={[
              { href: "/nha-tuyen-dung", label: "Giới thiệu cho doanh nghiệp" },
              ...(postingEnabled
                ? [{ href: resumeHref("/app/tin-tuyen-dung/moi"), label: "Đăng tin tuyển dụng" }]
                : []),
              ...audienceLinks("employer"),
            ]}
          />
          <Group
            title="Dành cho cộng tác viên"
            links={[{ href: "/cong-tac-vien", label: "Chương trình cộng tác viên" }, ...audienceLinks("recruiter")]}
          />
          <Group
            title={`Về ${site.name}`}
            links={[
              { href: "/gioi-thieu", label: "Giới thiệu" },
              { href: "/app/quyen-du-lieu", label: "Quyền dữ liệu của tôi" },
              { href: "/cookie#cai-dat", label: "Cài đặt cookie" },
              ...(isFilled(company.dpoEmail)
                ? [{ href: `mailto:${company.dpoEmail}`, label: `Liên hệ bảo vệ dữ liệu: ${company.dpoEmail}` }]
                : []),
            ]}
          />
        </div>

        {topProvinces.length || topFields.length ? (
          <div className="flex flex-col gap-5 border-t border-white/10 pt-8">
            <LinkRow
              title="Việc làm theo khu vực"
              links={topProvinces.map((p) => ({
                href: jobsHref({ province: p.slug }),
                label: `Việc làm tại ${p.name}`,
              }))}
            />
            <LinkRow
              title="Việc làm theo ngành nghề"
              links={topFields.map((f) => ({ href: jobsHref({ field: f.slug }), label: f.name }))}
            />
          </div>
        ) : null}

        <div className="flex flex-col gap-4 border-t border-white/10 pt-8">
          <p className={TITLE}>Đối tác của dự án</p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {footerPartners().map((p) => {
              const tile = cn(
                "flex h-16 items-center justify-center rounded-2xl border border-white/10 px-4 py-2.5",
                p.dark ? "bg-logo-surface-dark" : "bg-logo-surface",
              );
              const logo = (
                <Image
                  src={p.logo}
                  alt={partnerAlt(p)}
                  width={160}
                  height={64}
                  className="max-h-full w-auto object-contain"
                />
              );
              return (
                <li key={p.slug}>
                  {p.url ? (
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={partnerLinkLabel(p)}
                      className={cn(
                        tile,
                        "outline-none transition hover:border-white/40 focus-visible:ring-[3px] focus-visible:ring-white/60 motion-safe:hover:-translate-y-0.5",
                      )}
                    >
                      {logo}
                    </a>
                  ) : (
                    <div className={tile}>{logo}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="flex flex-col gap-5 border-t border-white/10 pt-7 text-sm text-white/75">
          <nav aria-label="Chính sách">
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {Object.values(LEGAL_META).map((v) => (
                <li key={v.path}>
                  <FooterAnchor href={v.path} label={v.title} />
                </li>
              ))}
            </ul>
          </nav>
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
