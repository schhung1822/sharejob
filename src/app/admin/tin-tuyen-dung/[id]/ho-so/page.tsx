import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft01Icon, InboxIcon } from "@hugeicons/core-free-icons";
import { Inbox, type InboxRow } from "@/app/app/tin-tuyen-dung/[id]/ho-so/inbox";
import { Icon } from "@/components/icon";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { filterChip } from "@/lib/filter-chip";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { hiringView } from "@/lib/hiring";
import { interviewView } from "@/lib/interview";
import {
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_TONES,
  VIEW_DISABLED_MESSAGE,
  applicationCode,
  parseInboxFilter,
} from "@/lib/job-application";
import { requireAdmin } from "@/server/auth/session";
import { readContact } from "@/server/employer/repo";
import { inboxStatusCounts, listInbox } from "@/server/jobapply/employer";
import { loadHiringGate } from "@/server/jobapply/hiring";
import { getSetting } from "@/server/settings";
import { EraseContactButton } from "./erase-contact-button";

export const metadata = { title: "Hồ sơ nhận thay doanh nghiệp" };
export const dynamic = "force-dynamic";

/**
 * Hồ sơ của tin sharejob.vn đăng cho doanh nghiệp chưa có tài khoản. Chỉ quản trị viên có quyền `applications.handle`,
 * chỉ tin `managed`: hồ sơ của doanh nghiệp có tài khoản thì quản trị viên không xem được. Mỗi lần mở xem hay tải CV
 * đều đi qua route và nhật ký chung.
 */
export default async function ManagedInboxPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin("applications.handle");
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/i.test(id)) notFound();
  const posting = await db.jobPosting.findFirst({
    where: { id, employer: { managed: true } },
    select: {
      id: true,
      title: true,
      employerId: true,
      employer: { select: { name: true, verifiedAt: true, contactEnc: true } },
    },
  });
  if (!posting) notFound();

  const filter = parseInboxFilter((await searchParams)["trang-thai"]);
  const cfg = await getSetting("jobs");
  const canView = posting.employer.verifiedAt !== null && cfg.applicationViewEnabled;
  const [counts, items, gate] = await Promise.all([
    inboxStatusCounts(id),
    canView ? listInbox(id, filter) : [],
    loadHiringGate(),
  ]);
  const contact = readContact(posting.employer.contactEnc);
  const rows: InboxRow[] = items.map((a) => ({
    id: a.id,
    code: applicationCode(a.id),
    status: a.status,
    tone: APPLICATION_STATUS_TONES[a.status],
    name: a.applicantName ?? "",
    cvTitle: a.cvTitle,
    fromUpload: a.fromUpload,
    referred: a.referred,
    pitch: a.pitch,
    interviewRound: a.interviewRound,
    message: a.message ?? "",
    statusNote: a.statusNote ?? "",
    ...interviewView(a.interviewAt, a.interviewPlace),
    ...hiringView(a),
    submittedAt: formatDateTime(a.createdAt),
    statusAt: formatDateTime(a.statusAt),
    viewedAt: a.viewedAt ? formatDateTime(a.viewedAt) : null,
    views: a.views,
    downloads: a.downloads,
  }));
  const filters = [
    { key: null, label: "Tất cả", count: APPLICATION_STATUSES.reduce((n, s) => n + counts[s], 0) },
    ...APPLICATION_STATUSES.filter((s) => counts[s] > 0 || s === filter).map((s) => ({
      key: s,
      label: APPLICATION_STATUS_LABELS[s],
      count: counts[s],
    })),
  ];
  const base = `/admin/tin-tuyen-dung/${id}/ho-so`;

  return (
    <>
      <PageHeader
        title="Hồ sơ nhận thay doanh nghiệp"
        description={`${posting.title} · ${posting.employer.name}`}
        action={
          <Button asChild variant="outline" size="lg">
            <Link href="/admin/tin-tuyen-dung?status=PUBLISHED" prefetch={false}>
              <Icon icon={ArrowLeft01Icon} /> Tin tuyển dụng
            </Link>
          </Button>
        }
      />
      <Panel
        title="Gửi hồ sơ cho"
        description="Tải CV rồi gửi cho đúng người này qua email công việc, giữ nguyên tên tệp (có mã hồ sơ). Gửi xong thì xoá bản đã tải về máy. Khi ứng viên rút hồ sơ, email báo ghi đúng mã đó để bạn yêu cầu doanh nghiệp xoá."
      >
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm break-words">
            {contact
              ? [contact.name, contact.title, contact.email, contact.phone].filter(Boolean).join(" · ")
              : "Chưa có thông tin người liên hệ. Sửa tin để bổ sung."}
          </p>
          {contact ? <EraseContactButton employerId={posting.employerId} company={posting.employer.name} /> : null}
        </div>
      </Panel>
      {!canView ? (
        <p role="status" className="rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm">
          {cfg.applicationViewEnabled
            ? "Doanh nghiệp chưa được xác minh nên chưa xem được hồ sơ."
            : VIEW_DISABLED_MESSAGE}
        </p>
      ) : (
        <>
          <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
            {filters.map((f) => (
              <Link
                prefetch={false}
                key={f.key ?? "all"}
                href={f.key ? `${base}?trang-thai=${f.key}` : base}
                aria-current={filter === f.key ? "page" : undefined}
                className={filterChip(filter === f.key)}
              >
                {f.label} · {f.count}
              </Link>
            ))}
          </nav>
          {rows.length ? (
            <Inbox
              key={filter ?? "all"}
              rows={rows}
              view="list"
              hiring={{ rejectReasons: gate.rejectReasons, offerEnabled: gate.docsReady }}
              totals={counts}
              total={filter ? counts[filter] : filters[0].count}
              filtered={Boolean(filter)}
            />
          ) : (
            <section className="rounded-2xl border bg-card">
              <EmptyState
                icon={InboxIcon}
                title={filter ? "Không có hồ sơ nào ở trạng thái này" : "Chưa có hồ sơ nào"}
                description="Khi ứng viên nộp hồ sơ, hồ sơ hiện ở đây và hộp thư hỗ trợ nhận email báo."
              />
            </section>
          )}
        </>
      )}
    </>
  );
}
