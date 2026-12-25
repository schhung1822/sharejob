import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert02Icon, ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { CompanyProfileView } from "@/components/company/company-profile-view";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import {
  COMPANY_PAGE_STATUS_LABELS,
  COMPANY_PAGE_STATUS_TONES,
  companyWarnings,
  readCompanyContent,
} from "@/lib/company-page";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { can } from "@/server/auth/rbac";
import { requireAdmin } from "@/server/auth/session";
import { buildCompanyProfile } from "@/server/company/public";
import { getCompanyPage } from "@/server/jobboard";
import { ImageTools } from "./image-tools";
import { ReviewBar } from "./review-bar";

export const metadata = { title: "Duyệt trang công ty" };
export const dynamic = "force-dynamic";

/** Đọc trang đúng như khách sẽ thấy rồi quyết định. `?ban=hien-thi` = xem bản đang hiển thị thay cho bản vừa gửi. */
export default async function ReviewCompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ban?: string }>;
}) {
  const admin = await requireAdmin("jobs.view");
  const [{ id }, { ban }] = await Promise.all([params, searchParams]);
  const p = await db.companyProfile.findFirst({
    where: { employerId: id, employer: { owner: { status: "ACTIVE" } } },
    include: { employer: { select: { id: true, name: true, slug: true, verifiedAt: true } } },
  });
  // Bản nháp chưa gửi là việc riêng của người đăng: chỉ đọc được bản đã gửi hoặc bản đang hiển thị
  const submitted = p?.status === "PENDING" || p?.status === "REJECTED";
  if (!p || (!submitted && !p.liveAt)) notFound();
  const showLive = Boolean(p.liveAt) && (ban === "hien-thi" || !submitted);
  const content = readCompanyContent(showLive ? p.live : p.draft);
  const jobs = await getCompanyPage(p.employer.slug);
  const company = content ? await buildCompanyProfile(p.employer, content) : null;
  const images = company
    ? [
        ...(content?.coverId && company.cover ? [{ id: content.coverId, url: company.cover, label: "ảnh bìa" }] : []),
        ...(content?.logoId && company.logo ? [{ id: content.logoId, url: company.logo, label: "logo" }] : []),
        ...company.photos.map((x, i) => ({ id: x.id, url: x.url, label: x.caption || `ảnh ${i + 1}` })),
      ]
    : [];
  const warnings = content ? companyWarnings(content) : [];
  const verified = p.employer.verifiedAt !== null;
  const both = submitted && Boolean(p.liveAt);
  const base = `/admin/trang-cong-ty/${id}`;

  return (
    <>
      <PageHeader
        title={p.employer.name}
        description={
          showLive && p.liveAt
            ? `Bản khách đang xem, duyệt ${formatDateTime(p.liveAt)}.`
            : `Bản người đăng gửi${p.submittedAt ? ` ${formatDateTime(p.submittedAt)}` : ""}.`
        }
        more={
          <Button asChild variant="outline" size="lg">
            <Link href="/admin/trang-cong-ty">
              <Icon icon={ArrowLeft01Icon} /> Danh sách
            </Link>
          </Button>
        }
      />
      <section aria-label="Xử lý" className="flex flex-col gap-4 rounded-2xl border bg-card p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <ToneBadge tone={COMPANY_PAGE_STATUS_TONES[p.status]}>{COMPANY_PAGE_STATUS_LABELS[p.status]}</ToneBadge>
          <ToneBadge tone={verified ? "success" : "warning"}>
            {verified ? "Doanh nghiệp đã xác minh" : "Doanh nghiệp chưa xác minh"}
          </ToneBadge>
          {both ? (
            <nav aria-label="Chọn bản để xem" className="flex gap-1.5 sm:ml-auto">
              {[
                { href: base, label: "Bản mới gửi", on: !showLive },
                { href: `${base}?ban=hien-thi`, label: "Bản đang hiển thị", on: showLive },
              ].map((t) => (
                <Link
                  key={t.href}
                  href={t.href}
                  prefetch={false}
                  aria-current={t.on ? "page" : undefined}
                  className={`inline-flex min-h-10 items-center rounded-4xl px-4 text-sm font-semibold ${t.on ? "bg-foreground text-background" : "border"}`}
                >
                  {t.label}
                </Link>
              ))}
            </nav>
          ) : null}
        </div>
        {p.reviewNote ? (
          <p className="rounded-xl bg-muted px-3 py-2.5 text-sm break-words whitespace-pre-line">
            <strong className="font-semibold">Lời nhắn lần trước:</strong> {p.reviewNote}
          </p>
        ) : null}
        {warnings.length ? (
          <div className="flex gap-2.5 text-sm">
            <Icon icon={Alert02Icon} size={18} className="mt-0.5 shrink-0 text-warning-foreground" />
            <ul className="flex min-w-0 flex-col gap-1">
              {warnings.map((w) => (
                <li key={w.key}>
                  <strong className="font-semibold">{w.label}:</strong> {w.message}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Kiểm tra: ảnh không có trẻ em, giấy tờ hay thông tin khách hàng; không nhận giải thưởng hay con số mà bạn thấy
          khó tin; liên kết đúng trang của công ty.
        </p>
        {verified ? null : (
          <p className="text-sm">
            Chưa duyệt được vì doanh nghiệp chưa xác minh.{" "}
            <Link
              href={`/admin/doanh-nghiep?mo=${id}`}
              className="font-medium text-primary underline underline-offset-4"
            >
              Mở hồ sơ xác minh
            </Link>
          </p>
        )}
        {can(admin.admin.role, "jobs.moderate") ? (
          <ReviewBar
            employerId={id}
            version={p.savedAt.toISOString()}
            // Đang xem bản cũ thì không duyệt được bản mới: phải mở bản mới ra đọc
            pending={p.status === "PENDING" && !showLive}
            live={p.liveAt !== null}
            verified={verified}
          />
        ) : (
          <p className="text-sm text-muted-foreground">Bạn chỉ có quyền xem.</p>
        )}
        {images.length && can(admin.admin.role, "jobs.moderate") ? (
          <ImageTools employerId={id} images={images} />
        ) : null}
      </section>
      {company ? (
        <CompanyProfileView
          company={{ ...company, logo: company.logo ?? jobs?.company.logo ?? null }}
          jobs={jobs?.jobs ?? []}
          total={jobs?.total ?? 0}
          shareUrl={null}
          headingLevel={2}
        />
      ) : (
        <p role="alert" className="rounded-2xl border bg-card p-5 text-sm">
          Không đọc được nội dung trang này. Bạn trả về để người đăng lưu lại.
        </p>
      )}
    </>
  );
}
