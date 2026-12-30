import Link from "next/link";
import { ShieldUserIcon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { filterChip } from "@/lib/filter-chip";
import { db } from "@/lib/db";
import { decrypt, decryptOptional, maskEmail, maskPhone } from "@/lib/crypto";
import {
  DOMAIN_CHECK_LABELS,
  EMPLOYER_STATUS_LABELS,
  EMPLOYER_STATUS_TONES,
  checkEmailDomain,
  employerSizeLabel,
  type EmployerStatus,
} from "@/lib/employer-verify";
import { formatDateTime } from "@/lib/format";
import { cleanQuery } from "@/lib/search";
import { searchEmployers } from "@/server/admin/company-search";
import { can } from "@/server/auth/rbac";
import { requireAdmin } from "@/server/auth/session";
import { readContact } from "@/server/employer/repo";
import { getJobCatalog } from "@/server/jobboard";
import { SearchForm } from "../_components/search-form";
import { Pagination, parsePage } from "../_components/ui";
import { EmployerQueue, type EmployerItem } from "./employer-queue";

export const metadata = { title: "Xác minh doanh nghiệp" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;
/** Các tab của hàng chờ. Bản nháp (chưa gửi) không có tab: người đăng chưa nhờ ai xem. */
const TABS = ["PENDING", "NEEDS_INFO", "VERIFIED", "REJECTED"] as const satisfies readonly EmployerStatus[];
type Tab = (typeof TABS)[number];

const HIDDEN = "Ẩn theo quyền xem";

/** Hàng chờ xác minh doanh nghiệp: bấm một doanh nghiệp để đối chiếu, rồi xác minh / yêu cầu bổ sung / từ chối. */
export default async function AdminEmployersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const admin = await requireAdmin("jobs.view");
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const open = /^[a-z0-9]{10,40}$/.test(sp.mo ?? "") ? sp.mo! : null;

  // Mở thẳng một hồ sơ (link từ trang duyệt tin): chuyển sang tab của trạng thái hiện tại của hồ sơ đó
  const target = open ? await db.employer.findUnique({ where: { id: open }, select: { verifyStatus: true } }) : null;
  const requested = TABS.includes(sp.status as Tab) ? (sp.status as Tab) : null;
  const tab: Tab =
    requested ?? (target && TABS.includes(target.verifyStatus as Tab) ? (target.verifyStatus as Tab) : "PENDING");

  const include = {
    owner: { select: { id: true, emailEnc: true } },
    _count: { select: { postings: true } },
  } as const;
  // Tài khoản đã yêu cầu xoá (chờ job xoá cứng) không còn trong hàng chờ: không xử lý thêm dữ liệu sắp xoá
  const live = { owner: { status: "ACTIVE" } } as const;
  // Đang tìm thì danh sách, số trên các mục lọc và phân trang đều chỉ tính doanh nghiệp khớp
  const q = cleanQuery(sp.q);
  const matches = q ? await searchEmployers(q) : null;
  const where = {
    verifyStatus: tab,
    ...live,
    ...(matches ? { id: { in: matches.filter((m) => m.status === tab).map((m) => m.id) } } : {}),
  };
  const [total, rows, counts, catalog] = await Promise.all([
    db.employer.count({ where }),
    db.employer.findMany({
      where,
      // Hàng chờ: hồ sơ gửi lâu nhất lên trước
      orderBy: tab === "PENDING" ? { submittedAt: "asc" } : { updatedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include,
    }),
    db.employer.groupBy({ by: ["verifyStatus"], where: live, _count: { _all: true } }),
    getJobCatalog(),
  ]);
  const extra =
    open && !rows.some((r) => r.id === open)
      ? await db.employer.findFirst({ where: { id: open, ...live }, include })
      : null;
  const all = extra && TABS.includes(extra.verifyStatus as Tab) ? [extra, ...rows] : rows;
  const ids = all.map((r) => r.id);

  // Hồ sơ ứng viên còn hiệu lực (ứng viên chưa rút, tài khoản còn hoạt động) của doanh nghiệp đã xác minh:
  // chỉ lấy số để cảnh báo trước khi thu hồi xác minh
  const verifiedIds = all.filter((r) => r.verifyStatus === "VERIFIED").map((r) => r.id);
  const activeApps = new Map(
    await Promise.all(
      verifiedIds.map(
        async (id) =>
          [
            id,
            await db.jobApplication.count({
              where: {
                status: { not: "WITHDRAWN" },
                heldAt: null,
                applicant: { status: "ACTIVE" },
                posting: { employerId: id },
              },
            }),
          ] as const,
      ),
    ),
  );

  // Mã số thuế cũng được khai ở hồ sơ khác: gợi ý đối chiếu (mạo danh doanh nghiệp lớn thường dùng đúng MST công khai)
  const codes = [...new Set(all.map((r) => r.taxCode).filter((c): c is string => Boolean(c)))];
  const taxCounts = codes.length
    ? await db.employer.groupBy({ by: ["taxCode"], where: { taxCode: { in: codes } }, _count: { _all: true } })
    : [];

  // Số CCCD (đã băm) cũng gặp ở hồ sơ hộ kinh doanh khác: gợi ý đối chiếu, chỉ có số lượng
  const idHashes = [...new Set(all.map((r) => r.idHash).filter((h): h is string => Boolean(h)))];
  const idCounts = idHashes.length
    ? await db.employer.groupBy({ by: ["idHash"], where: { idHash: { in: idHashes } }, _count: { _all: true } })
    : [];

  const [pendingPostings, commitments] = await Promise.all([
    db.jobPosting.groupBy({
      by: ["employerId"],
      where: { employerId: { in: ids }, status: "PENDING" },
      _count: { _all: true },
    }),
    // Lần cam kết gần nhất của từng doanh nghiệp (bằng chứng đồng ý, refId = mã doanh nghiệp)
    db.consentRecord.findMany({
      where: { type: "EMPLOYER_COMMITMENT", granted: true, refId: { in: ids } },
      orderBy: { createdAt: "desc" },
      select: { refId: true, createdAt: true, documentVersion: true },
    }),
  ]);

  const canModerate = can(admin.admin.role, "jobs.moderate");
  const seesPii = can(admin.admin.role, "candidates.viewPii");
  const canViewId = can(admin.admin.role, "identity.view");
  const countOf = (s: Tab) =>
    matches
      ? matches.filter((m) => m.status === s).length
      : (counts.find((c) => c.verifyStatus === s)?._count._all ?? 0);
  const href = (s: Tab) => `/admin/doanh-nghiep?${new URLSearchParams(q ? { status: s, q } : { status: s })}`;
  const elsewhere = q ? TABS.filter((s) => s !== tab && countOf(s) > 0) : [];

  const items: EmployerItem[] = all.map((r) => {
    const contact = readContact(r.contactEnc);
    const address = decryptOptional(r.hqAddressEnc);
    const field = catalog.fields.find((f) => f.slug === r.fieldSlug)?.name ?? r.fieldSlug;
    const province = catalog.provinces.find((p) => p.slug === r.provinceSlug)?.name ?? r.provinceSlug;
    const check = contact && r.website ? checkEmailDomain(contact.email, r.website) : ({ result: "missing" } as const);
    const commit = commitments.find((c) => c.refId === r.id);
    const ownerEmail = decrypt(r.owner.emailEnc);
    return {
      id: r.id,
      version: r.updatedAt.toISOString(),
      status: r.verifyStatus,
      statusLabel: EMPLOYER_STATUS_LABELS[r.verifyStatus],
      tone: EMPLOYER_STATUS_TONES[r.verifyStatus],
      name: r.name,
      businessType: r.businessType,
      taxCode: r.taxCode ?? "",
      legalName: r.legalName ?? "",
      // Chỉ cờ và dấu vết: số CCCD (kể cả dạng mã hoá) không đi vào dữ liệu trang
      idStored: r.idNumberEnc !== null,
      idCheckedAt: r.idCheckedAt ? formatDateTime(r.idCheckedAt) : null,
      sameId: Math.max(0, (idCounts.find((c) => c.idHash === r.idHash)?._count._all ?? 1) - 1),
      responseHidden: r.responseHiddenAt !== null,
      submittedAt: r.submittedAt ? formatDateTime(r.submittedAt) : null,
      reviewedAt: r.reviewedAt ? formatDateTime(r.reviewedAt) : null,
      // LETTER (giấy giới thiệu) không còn là cách xác nhận hợp lệ; bản ghi cũ nếu có thì không hiện cách nào
      method: r.verifyMethod === "LETTER" ? null : r.verifyMethod,
      note: r.verifyNote,
      address: address ? (seesPii ? address : HIDDEN) : null,
      display: [
        { label: "Ngành", text: field ?? "" },
        { label: "Quy mô", text: employerSizeLabel(r.sizeBand) ?? "" },
        { label: "Tỉnh/thành", text: province ?? "" },
        r.website
          ? { label: "Website hoặc fanpage", text: r.website, href: r.website }
          : { label: "Website hoặc fanpage", text: "" },
      ],
      contact: contact
        ? [
            { label: "Họ tên", text: seesPii ? contact.name : HIDDEN },
            { label: "Chức danh", text: contact.title },
            { label: "Email công việc", text: seesPii ? contact.email : maskEmail(contact.email) },
            {
              label: "Số điện thoại (chưa xác minh)",
              text: contact.phone ? (seesPii ? contact.phone : maskPhone(contact.phone)) : "",
            },
          ]
        : [],
      domainCheck: {
        label: DOMAIN_CHECK_LABELS[check.result],
        tone: check.result === "match" ? "success" : check.result === "mismatch" ? "warning" : "neutral",
      },
      commitmentAt: commit
        ? `${formatDateTime(commit.createdAt)} (Chính sách bảo mật ${commit.documentVersion ?? "-"})`
        : null,
      // Doanh nghiệp chưa có tài khoản: chủ hồ sơ là tài khoản hệ thống, không có trang người dùng để mở
      owner: r.managed
        ? { label: "sharejob.vn (đăng tin và nhận hồ sơ thay)", href: "/admin/tin-tuyen-dung?status=PUBLISHED" }
        : {
            label: seesPii ? ownerEmail : maskEmail(ownerEmail),
            href: can(admin.admin.role, "candidates.view") ? `/admin/nguoi-dung/${r.owner.id}` : null,
          },
      postings: r._count.postings,
      pendingPostings: pendingPostings.find((p) => p.employerId === r.id)?._count._all ?? 0,
      activeApplications: activeApps.get(r.id) ?? 0,
      sameTaxCode: Math.max(0, (taxCounts.find((t) => t.taxCode === r.taxCode)?._count._all ?? 1) - 1),
    };
  });

  return (
    <>
      <PageHeader
        title="Xác minh doanh nghiệp"
        description="Đối chiếu hồ sơ doanh nghiệp rồi xác minh, yêu cầu bổ sung hoặc từ chối."
      />
      <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
        {TABS.map((s) => (
          <Link
            prefetch={false}
            key={s}
            href={href(s)}
            aria-current={tab === s ? "page" : undefined}
            className={filterChip(tab === s)}
          >
            {EMPLOYER_STATUS_LABELS[s]} · {countOf(s)}
          </Link>
        ))}
      </nav>

      <SearchForm
        action="/admin/doanh-nghiep"
        query={q}
        label="Tìm theo tên công ty hoặc mã số thuế"
        params={{ status: tab }}
      />

      {items.length ? (
        <EmployerQueue items={items} canModerate={canModerate} canViewId={canViewId} openId={open} />
      ) : (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={ShieldUserIcon}
            title={
              q
                ? "Không có doanh nghiệp nào khớp ở mục này"
                : tab === "PENDING"
                  ? "Không có hồ sơ nào chờ xác minh"
                  : "Chưa có hồ sơ nào ở mục này"
            }
            description={
              q
                ? elsewhere.length
                  ? "Có doanh nghiệp khớp ở mục khác."
                  : "Bạn thử tên ngắn hơn hoặc mã số thuế."
                : "Hồ sơ doanh nghiệp xuất hiện ở đây sau khi người đăng bấm Gửi xác minh."
            }
            action={
              elsewhere.length ? (
                <div className="flex flex-wrap justify-center gap-2">
                  {elsewhere.map((s) => (
                    <Button key={s} asChild variant="outline">
                      <Link prefetch={false} href={href(s)}>
                        {EMPLOYER_STATUS_LABELS[s]} · {countOf(s)}
                      </Link>
                    </Button>
                  ))}
                </div>
              ) : undefined
            }
          />
        </section>
      )}
      <Pagination
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        basePath="/admin/doanh-nghiep"
        params={{ ...sp, mo: undefined }}
      />
    </>
  );
}
