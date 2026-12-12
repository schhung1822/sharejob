import Link from "next/link";
import { Alert02Icon, Briefcase01Icon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader } from "@/components/page";
import { Icon } from "@/components/icon";
import { CompanyAvatar } from "@/components/jobs/job-card";
import { db } from "@/lib/db";
import { decrypt, decryptOptional, maskEmail } from "@/lib/crypto";
import { formatDateTime, formatSalaryRange } from "@/lib/format";
import { jobLogoUrl } from "@/lib/job-logo";
import { redactText } from "@/lib/redact";
import { POSTING_STATUSES, POSTING_STATUS_LABELS, findPostingWarnings, type PostingStatus } from "@/lib/job-posting";
import {
  JOB_LEVEL_LABELS,
  JOB_TYPE_LABELS,
  experienceLabel,
  resolveProvinces,
  type JobLevel,
  type JobType,
} from "@/lib/jobboard";
import { can } from "@/server/auth/rbac";
import { requireAdmin } from "@/server/auth/session";
import { getJobCatalog } from "@/server/jobboard";
import { Pagination, parsePage, ToneBadge } from "../_components/ui";
import { ReviewActions } from "./review-actions";

export const metadata = { title: "Tin tuyển dụng" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

const TONES: Record<PostingStatus, "warning" | "success" | "danger" | "neutral"> = {
  PENDING: "warning",
  PUBLISHED: "success",
  REJECTED: "danger",
  CLOSED: "neutral",
};

function ExternalLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="break-all text-primary hover:underline"
    >
      {href}
    </a>
  );
}

function Block({ title, text }: { title: string; text: string }) {
  if (!text) return null;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs font-semibold text-muted-foreground">{title}</p>
      <p className="text-sm break-words whitespace-pre-line">{text}</p>
    </div>
  );
}

/** Hàng chờ duyệt tin tuyển dụng: kiểm tra website công ty, nội dung và cảnh báo trước khi cho hiển thị. */
export default async function AdminPostingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const admin = await requireAdmin("jobs.view");
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const status: PostingStatus = POSTING_STATUSES.includes(sp.status as PostingStatus)
    ? (sp.status as PostingStatus)
    : "PENDING";
  const [total, rows, counts, catalog] = await Promise.all([
    db.jobPosting.count({ where: { status } }),
    db.jobPosting.findMany({
      where: { status },
      // Hàng chờ: tin gửi lâu nhất lên trước
      orderBy: { updatedAt: status === "PENDING" ? "asc" : "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { employer: { select: { name: true, owner: { select: { id: true, emailEnc: true } } } } },
    }),
    db.jobPosting.groupBy({ by: ["status"], _count: { _all: true } }),
    getJobCatalog(),
  ]);
  const countOf = (s: PostingStatus) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const canModerate = can(admin.admin.role, "jobs.moderate");
  const seesPii = can(admin.admin.role, "candidates.viewPii");
  const email = (value: string | null) => (value ? (seesPii ? value : maskEmail(value)) : null);
  const free = (text: string) => (seesPii ? text : redactText(text));

  return (
    <>
      <PageHeader
        title="Tin tuyển dụng"
        description="Kiểm tra website công ty và nội dung trước khi cho tin hiển thị trên trang việc làm."
      />
      <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
        {POSTING_STATUSES.map((s) => (
          <Link
            prefetch={false}
            key={s}
            href={`/admin/tin-tuyen-dung?status=${s}`}
            aria-current={status === s ? "page" : undefined}
            className={`rounded-4xl px-4 py-2 text-sm font-semibold ${status === s ? "bg-foreground text-background" : "border bg-card"}`}
          >
            {POSTING_STATUS_LABELS[s]} · {countOf(s)}
          </Link>
        ))}
      </nav>

      {rows.length ? (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => {
            const warnings = findPostingWarnings(r);
            const applyEmail = email(decryptOptional(r.applyEmailEnc));
            const places = r.provinceSlugs.map((s) => resolveProvinces([s], catalog.provinces)[0]?.name ?? s);
            const field = catalog.fields.find((f) => f.slug === r.fieldSlug)?.name ?? r.fieldSlug;
            return (
              <li key={r.id} className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <h2 className="text-base font-semibold break-words">{free(r.title)}</h2>
                    <p className="text-sm text-muted-foreground">
                      {r.employer.name} · Gửi {formatDateTime(r.updatedAt)}
                    </p>
                  </div>
                  <ToneBadge tone={TONES[r.status]}>{POSTING_STATUS_LABELS[r.status]}</ToneBadge>
                </div>

                {warnings.length ? (
                  <div className="flex gap-2.5 rounded-xl bg-warning/15 px-3 py-2.5 text-sm">
                    <Icon icon={Alert02Icon} size={18} className="mt-0.5 shrink-0 text-warning-foreground" />
                    <ul className="flex flex-col gap-1">
                      {warnings.map((w) => (
                        <li key={w.key}>
                          <strong className="font-semibold">{w.label}:</strong> {w.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <dl className="grid gap-x-6 gap-y-2 text-sm md:grid-cols-2">
                  {(
                    [
                      ["Website công ty", <ExternalLink key="w" href={r.companyWebsite} />],
                      [
                        "Người đăng",
                        <Link
                          key="o"
                          prefetch={false}
                          href={`/admin/ung-vien/${r.employer.owner.id}`}
                          className="break-all text-primary hover:underline"
                        >
                          {email(decrypt(r.employer.owner.emailEnc))}
                        </Link>,
                      ],
                      // Logo do người đăng tải lên: người duyệt xem trước khi cho hiển thị công khai (ảnh đã chuẩn hoá khi tải lên)
                      r.logoAt
                        ? [
                            "Logo công ty (người đăng xác nhận có quyền sử dụng)",
                            <CompanyAvatar
                              key="l"
                              name={r.employer.name}
                              logo={jobLogoUrl(r.slug, r.logoAt)}
                              size={64}
                            />,
                          ]
                        : null,
                      ["Mức lương", formatSalaryRange(r.salaryMin, r.salaryMax)],
                      ["Số lượng", r.headcount > 0 ? `${r.headcount} người` : "Không ghi"],
                      ["Nơi làm việc", [r.address, places.join(", ")].filter(Boolean).join(" · ")],
                      ["Ngành", field],
                      [
                        "Yêu cầu chung",
                        `${JOB_LEVEL_LABELS[r.level as JobLevel] ?? r.level} · ${JOB_TYPE_LABELS[r.type as JobType] ?? r.type} · ${experienceLabel(r.experienceYears)}`,
                      ],
                      applyEmail ? ["Email nhận hồ sơ", applyEmail] : null,
                      r.applyUrl ? ["Link nhận hồ sơ", <ExternalLink key="a" href={r.applyUrl} />] : null,
                      r.sourceUrl ? ["Tin cũ để đối chiếu", <ExternalLink key="s" href={r.sourceUrl} />] : null,
                      r.rejectReason && r.status === "REJECTED" ? ["Lý do từ chối", r.rejectReason] : null,
                    ] as Array<[string, React.ReactNode] | null>
                  )
                    .filter((x) => x !== null)
                    .map(([label, value]) => (
                      <div key={label} className="flex min-w-0 flex-col">
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="min-w-0 break-words">{value}</dd>
                      </div>
                    ))}
                </dl>

                <div className="flex flex-col gap-3">
                  <Block title="Yêu cầu" text={free(r.requirements)} />
                  <Block title="Mô tả công việc" text={free(r.description)} />
                  <Block title="Quyền lợi" text={free(r.benefits)} />
                  <Block title="Thời gian làm việc" text={free(r.workingTime)} />
                  <Block title="Kỹ năng" text={free(r.skills.join(", "))} />
                </div>

                {canModerate && (r.status === "PENDING" || r.status === "PUBLISHED") ? (
                  <ReviewActions
                    id={r.id}
                    version={r.updatedAt.toISOString()}
                    title={free(r.title)}
                    status={r.status}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={Briefcase01Icon}
            title={status === "PENDING" ? "Không có tin nào chờ duyệt" : "Chưa có tin nào ở mục này"}
            description="Tin do doanh nghiệp đăng sẽ xuất hiện ở đây."
          />
        </section>
      )}
      <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/tin-tuyen-dung" params={sp} />
    </>
  );
}
