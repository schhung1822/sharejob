import Link from "next/link";
import { Briefcase01Icon, Call02Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { filterChip } from "@/lib/filter-chip";
import { db } from "@/lib/db";
import { decrypt, maskEmail } from "@/lib/crypto";
import { formatDate, formatDateTime, formatSalaryRange } from "@/lib/format";
import { jobLogoUrl } from "@/lib/job-logo";
import { redactText } from "@/lib/redact";
import { parsePresetReasons } from "@/lib/posting-moderation";
import { cleanQuery } from "@/lib/search";
import { POSTING_STATUSES, POSTING_STATUS_LABELS, findPostingWarnings, type PostingStatus } from "@/lib/job-posting";
import { richTextToPlain } from "@/lib/rich-text";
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
import { searchPostings } from "@/server/admin/company-search";
import { readContact } from "@/server/employer/repo";
import { listOverduePostings } from "@/server/jobapply/overdue";
import { getJobCatalog } from "@/server/jobboard";
import { loadRecruitingGate } from "@/server/recruiting/gate";
import { loadLevelThresholds } from "@/server/jobposting/level-checks";
import { getSetting } from "@/server/settings";
import { SearchForm } from "../_components/search-form";
import { Pagination, parsePage } from "../_components/ui";
import { PostingList, type PostingItem } from "./posting-list";

export const metadata = { title: "Tin tuyển dụng" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

const TONES: Record<PostingStatus, "warning" | "success" | "danger" | "neutral"> = {
  PENDING: "warning",
  PUBLISHED: "success",
  REJECTED: "danger",
  CLOSED: "neutral",
};

/** Hàng chờ duyệt tin tuyển dụng: danh sách gọn, bấm một tin để xem chi tiết và duyệt trong hộp thoại. */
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
  // Đang tìm thì danh sách, số trên các mục lọc và phân trang đều chỉ tính tin khớp
  const q = cleanQuery(sp.q);
  const matches = q ? await searchPostings(q) : null;
  const where = matches
    ? { status, id: { in: matches.filter((m) => m.status === status).map((m) => m.id) } }
    : { status };
  const [total, rows, counts, catalog] = await Promise.all([
    db.jobPosting.count({ where }),
    db.jobPosting.findMany({
      where,
      // Hàng chờ: tin gửi lâu nhất lên trước
      orderBy: { updatedAt: status === "PENDING" ? "asc" : "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        employer: {
          select: {
            id: true,
            name: true,
            taxCode: true,
            legalName: true,
            verifiedAt: true,
            verifyStatus: true,
            managed: true,
            contactEnc: true,
            owner: { select: { id: true, emailEnc: true } },
          },
        },
      },
    }),
    db.jobPosting.groupBy({ by: ["status"], _count: { _all: true } }),
    getJobCatalog(),
  ]);
  // Số hồ sơ ứng tuyển còn hiệu lực của từng tin trong trang (chỉ số, người duyệt không xem được hồ sơ)
  const appCounts = await db.jobApplication.groupBy({
    by: ["postingId"],
    where: { postingId: { in: rows.map((r) => r.id) }, status: { not: "WITHDRAWN" }, heldAt: null },
    _count: { _all: true },
  });
  const [thresholds, gate, overdue, jobsCfg] = await Promise.all([
    loadLevelThresholds(),
    loadRecruitingGate(),
    listOverduePostings(),
    getSetting("jobs"),
  ]);
  const countOf = (s: PostingStatus) =>
    matches ? matches.filter((m) => m.status === s).length : (counts.find((c) => c.status === s)?._count._all ?? 0);
  const href = (s: PostingStatus) =>
    `/admin/tin-tuyen-dung?${new URLSearchParams(q ? { status: s, q } : { status: s })}`;
  const elsewhere = q ? POSTING_STATUSES.filter((s) => s !== status && countOf(s) > 0) : [];
  const canModerate = can(admin.admin.role, "jobs.moderate");
  const seesPii = can(admin.admin.role, "candidates.viewPii");
  const email = (value: string | null) => (value ? (seesPii ? value : maskEmail(value)) : null);
  const free = (text: string) => (seesPii ? text : redactText(text));
  const canReceive = can(admin.admin.role, "applications.handle");
  const canCreate = gate.onBehalfOpen && canModerate && can(admin.admin.role, "referrals.manage");
  const canOnBehalf = canCreate && canReceive;
  const contactLine = (enc: string | null) => {
    const c = readContact(enc);
    if (!c) return "-";
    return [seesPii ? c.name : "(ẩn họ tên)", c.title, email(c.email), seesPii ? c.phone : ""]
      .filter(Boolean)
      .join(" · ");
  };

  const items: PostingItem[] = rows.map((r) => {
    const places = r.provinceSlugs.map((s) => resolveProvinces([s], catalog.provinces)[0]?.name ?? s);
    const field = catalog.fields.find((f) => f.slug === r.fieldSlug)?.name ?? r.fieldSlug;
    const salary = formatSalaryRange(r.salaryMin, r.salaryMax);
    const title = free(r.title);
    const fields = (
      [
        r.employer.managed
          ? { label: "Người đăng", text: "Quản trị viên đăng hộ, sharejob.vn nhận hồ sơ thay" }
          : {
              label: r.createdByAdminId ? "Tài khoản doanh nghiệp (quản trị viên đăng hộ)" : "Người đăng",
              text: email(decrypt(r.employer.owner.emailEnc)) ?? "-",
              href: can(admin.admin.role, "candidates.view") ? `/admin/nguoi-dung/${r.employer.owner.id}` : undefined,
            },
        r.employer.managed ? { label: "Gửi hồ sơ cho", text: contactLine(r.employer.contactEnc) } : null,
        { label: "Website công ty", text: r.companyWebsite, href: r.companyWebsite, external: true },
        // Logo do người đăng tải lên: người duyệt xem trước khi cho hiển thị công khai (ảnh đã chuẩn hoá khi tải lên)
        r.logoAt
          ? {
              label: "Logo công ty (người đăng xác nhận có quyền sử dụng)",
              text: "",
              logo: jobLogoUrl(r.slug, r.logoAt),
            }
          : null,
        { label: "Mức lương", text: salary },
        { label: "Số lượng", text: r.headcount > 0 ? `${r.headcount} người` : "Không ghi" },
        { label: "Nơi làm việc", text: [r.address, places.join(", ")].filter(Boolean).join(" · ") || "-" },
        { label: "Ngành", text: field },
        {
          label: "Yêu cầu chung",
          text: `${JOB_LEVEL_LABELS[r.level as JobLevel] ?? r.level} · ${JOB_TYPE_LABELS[r.type as JobType] ?? r.type} · ${experienceLabel(r.experienceYears)}`,
        },
        {
          label: "Nhận hồ sơ qua sharejob.vn",
          text: r.acceptApplications
            ? r.employer.verifiedAt
              ? "Có (doanh nghiệp đã xác minh)"
              : "Có (chưa xác minh)"
            : r.status === "PENDING"
              ? "Không (tin cũ chưa cập nhật). Từ chối kèm lý do để doanh nghiệp sửa và gửi lại"
              : "Không (tin cũ chưa cập nhật)",
        },
        r.sourceUrl ? { label: "Tin cũ để đối chiếu", text: r.sourceUrl, href: r.sourceUrl, external: true } : null,
        r.status === "PUBLISHED" && r.deadline ? { label: "Hiển thị đến", text: formatDate(r.deadline) } : null,
      ] as Array<PostingItem["fields"][number] | null>
    ).filter((x) => x !== null);
    const blocks = [
      // Nội dung lưu dạng markdown rút gọn: người duyệt đọc chữ trơn (ý trong danh sách có ký hiệu đầu dòng)
      { title: "Yêu cầu", text: free(richTextToPlain(r.requirements)) },
      { title: "Mô tả công việc", text: free(richTextToPlain(r.description)) },
      { title: "Quyền lợi", text: free(richTextToPlain(r.benefits)) },
      { title: "Thời gian làm việc", text: free(r.workingTime) },
      { title: "Kỹ năng", text: free(r.skills.join(", ")) },
      // Người duyệt đọc cả câu hỏi sàng lọc: lưới chặn theo từ khoá không bắt hết được
      {
        title: "Câu hỏi sàng lọc ứng viên",
        text: free((r.screeningQuestions ?? []).map((q, i) => `${i + 1}. ${q}`).join("\n")),
      },
    ].filter((b) => b.text);

    return {
      id: r.id,
      version: r.updatedAt.toISOString(),
      status: r.status,
      statusLabel: POSTING_STATUS_LABELS[r.status],
      tone: TONES[r.status],
      title,
      company: r.employer.name,
      logo: r.logoAt ? jobLogoUrl(r.slug, r.logoAt) : null,
      place: places.join(", "),
      salary,
      submittedAt: formatDateTime(r.updatedAt),
      publicHref: r.status === "PUBLISHED" ? `/viec-lam/${r.slug}` : null,
      warnings: findPostingWarnings(r, thresholds).map(({ key, label, message }) => ({ key, label, message })),
      rejectReason: r.rejectReason,
      fields,
      blocks,
      acceptApplications: r.acceptApplications,
      editHref: r.employer.managed && canOnBehalf ? `/admin/tin-tuyen-dung/tao?sua=${r.id}` : null,
      inboxHref: r.employer.managed && canReceive ? `/admin/tin-tuyen-dung/${r.id}/ho-so` : null,
      applications: appCounts.find((c) => c.postingId === r.id)?._count._all ?? 0,
      employer: {
        id: r.employer.id,
        taxCode: r.employer.taxCode ?? "",
        legalName: r.employer.legalName ?? "",
        verifiedAt: r.employer.verifiedAt ? formatDateTime(r.employer.verifiedAt) : null,
        status: r.employer.verifyStatus,
      },
    };
  });

  return (
    <>
      <PageHeader
        title="Tin tuyển dụng"
        description="Bấm một tin để xem chi tiết, kiểm tra website công ty rồi duyệt hoặc từ chối."
        action={
          canCreate ? (
            <PrimaryLink href="/admin/tin-tuyen-dung/tao" icon={PlusSignIcon}>
              Tạo tin tuyển hộ
            </PrimaryLink>
          ) : null
        }
      />
      {overdue.rows.length ? (
        <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm">
          <Icon icon={Call02Icon} size={20} className="shrink-0 text-warning-foreground" />
          <p className="min-w-0 flex-1 basis-60">
            {overdue.rows.length} tin có hồ sơ chờ quá {overdue.hours} giờ mà doanh nghiệp chưa trả lời.
          </p>
          <Button asChild variant="outline" size="lg">
            <Link href="/admin/tin-tuyen-dung/cho-phan-hoi" prefetch={false}>
              Xem tin cần nhắc
            </Link>
          </Button>
        </section>
      ) : null}
      <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
        {POSTING_STATUSES.map((s) => (
          <Link
            prefetch={false}
            key={s}
            href={href(s)}
            aria-current={status === s ? "page" : undefined}
            className={filterChip(status === s)}
          >
            {POSTING_STATUS_LABELS[s]} · {countOf(s)}
          </Link>
        ))}
      </nav>

      <SearchForm
        action="/admin/tin-tuyen-dung"
        query={q}
        label="Tìm theo tên công ty hoặc tên tin"
        params={{ status }}
      />

      {items.length ? (
        <PostingList
          items={items}
          canModerate={canModerate}
          reasonPresets={parsePresetReasons(jobsCfg.postingRejectReasons)}
        />
      ) : (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={Briefcase01Icon}
            title={
              q
                ? "Không có tin nào khớp ở mục này"
                : status === "PENDING"
                  ? "Không có tin nào chờ duyệt"
                  : "Chưa có tin nào ở mục này"
            }
            description={
              q
                ? elsewhere.length
                  ? "Có tin khớp ở mục khác."
                  : "Bạn thử tên ngắn hơn hoặc một phần tên công ty."
                : "Tin do doanh nghiệp đăng sẽ xuất hiện ở đây."
            }
            action={
              elsewhere.length ? (
                <div className="flex flex-wrap justify-center gap-2">
                  {elsewhere.map((s) => (
                    <Button key={s} asChild variant="outline">
                      <Link prefetch={false} href={href(s)}>
                        {POSTING_STATUS_LABELS[s]} · {countOf(s)}
                      </Link>
                    </Button>
                  ))}
                </div>
              ) : undefined
            }
          />
        </section>
      )}
      <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/tin-tuyen-dung" params={sp} />
    </>
  );
}
