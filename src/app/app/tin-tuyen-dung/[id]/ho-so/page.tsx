import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert02Icon, ArrowLeft01Icon, InboxIcon, ShieldUserIcon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { Icon } from "@/components/icon";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import {
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_TONES,
  EMPLOYER_HANDLING_NOTES,
  EMPLOYER_UNVERIFIED_MESSAGE,
  VIEW_DISABLED_MESSAGE,
  parseInboxFilter,
} from "@/lib/job-application";
import { requireUser } from "@/server/auth/session";
import { getInboxPosting, inboxStatusCounts, listInbox } from "@/server/jobapply/employer";
import { getSetting } from "@/server/settings";
import { interviewView } from "@/lib/interview";
import { hiringView } from "@/lib/hiring";
import { loadHiringGate } from "@/server/jobapply/hiring";
import { Inbox, type InboxRow } from "./inbox";

export const metadata = { title: "Hồ sơ ứng tuyển" };
export const dynamic = "force-dynamic";

/** Hộp thư hồ sơ của một tin: chỉ chủ tin; xem CV khi doanh nghiệp đã được xác minh và công tắc xem hồ sơ đang bật. */
export default async function PostingApplicationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const viewer = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[a-z0-9]{10,40}$/i.test(id)) notFound();
  const [posting, cfg] = await Promise.all([getInboxPosting(viewer.id, id), getSetting("jobs")]);
  if (!posting) notFound();

  // Bảng kanban hiện mọi trạng thái nên không dùng bộ lọc trạng thái
  const view = sp["kieu"] === "bang" ? "board" : "list";
  const filter = view === "board" ? null : parseInboxFilter(sp["trang-thai"]);
  const canView = posting.verified && cfg.applicationViewEnabled;
  const [counts, items, gate] = await Promise.all([
    inboxStatusCounts(id),
    canView ? listInbox(id, filter) : [],
    loadHiringGate(),
  ]);
  const hiring = { rejectReasons: gate.rejectReasons, offerEnabled: gate.docsReady };
  const live = APPLICATION_STATUSES.filter((s) => s !== "WITHDRAWN").reduce((n, s) => n + counts[s], 0);

  const rows: InboxRow[] = items.map((a) => ({
    id: a.id,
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
  const hrefFor = (key: string | null) => `/app/tin-tuyen-dung/${id}/ho-so${key ? `?trang-thai=${key}` : ""}`;

  return (
    <>
      <PageHeader
        title="Hồ sơ ứng tuyển"
        description={`${posting.title} · ${posting.companyName}`}
        action={
          <Button asChild variant="outline" size="lg">
            <Link href="/app/tin-tuyen-dung" prefetch={false}>
              <Icon icon={ArrowLeft01Icon} /> Tin tuyển dụng
            </Link>
          </Button>
        }
      />

      {!posting.verified ? (
        <section role="status" className="flex gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-5 text-sm">
          <Icon icon={ShieldUserIcon} size={20} className="mt-0.5 shrink-0 text-warning-foreground" />
          <div className="flex flex-col gap-2">
            <p className="font-semibold">Chờ xác minh doanh nghiệp</p>
            <p>{EMPLOYER_UNVERIFIED_MESSAGE}</p>
            <p className="text-muted-foreground">
              {posting.taxCode
                ? `Bạn đã khai: mã số thuế ${posting.taxCode}${posting.legalName ? `, ${posting.legalName}` : ""}.`
                : "Bạn chưa khai mã số thuế và tên pháp lý."}{" "}
              <Link
                href={`/app/tin-tuyen-dung/${id}`}
                prefetch={false}
                className="font-medium text-primary hover:underline"
              >
                Sửa thông tin
              </Link>
              {live > 0 ? ` · Đang có ${live} hồ sơ chờ bạn.` : ""}
            </p>
          </div>
        </section>
      ) : null}
      {posting.verified && !cfg.applicationViewEnabled ? (
        <section role="status" className="flex gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-5 text-sm">
          <Icon icon={Alert02Icon} size={20} className="mt-0.5 shrink-0 text-warning-foreground" />
          <p>{VIEW_DISABLED_MESSAGE}</p>
        </section>
      ) : null}

      <Panel
        title="Lưu ý khi xử lý hồ sơ"
        description="Bạn là bên kiểm soát dữ liệu của phần hồ sơ bạn xem, tải về hoặc lưu riêng."
      >
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
          {EMPLOYER_HANDLING_NOTES.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted-foreground">
          Chi tiết ở mục 4b.7 và 4c của{" "}
          <Link
            href="/dieu-khoan#4b-dang-tin-tuyen-dung"
            target="_blank"
            className="font-medium text-primary hover:underline"
          >
            Điều khoản dịch vụ
          </Link>
          .
        </p>
      </Panel>

      {canView ? (
        <>
          <nav aria-label="Cách xem hồ sơ" className="flex gap-2">
            {(
              [
                ["list", "Danh sách", `/app/tin-tuyen-dung/${id}/ho-so`],
                ["board", "Bảng theo trạng thái", `/app/tin-tuyen-dung/${id}/ho-so?kieu=bang`],
              ] as const
            ).map(([key, label, href]) => (
              <Button key={key} asChild size="sm" variant={view === key ? "secondary" : "ghost"}>
                <Link href={href} prefetch={false} aria-current={view === key ? "page" : undefined}>
                  {label}
                </Link>
              </Button>
            ))}
          </nav>
          {view === "board" ? (
            <p className="px-1 text-sm text-muted-foreground">
              Bấm một hồ sơ để xử lý
              <span className="hidden pointer-fine:inline">, hoặc kéo sang cột khác rồi bấm Lưu trạng thái</span>.
              {counts.WITHDRAWN > 0 ? ` ${counts.WITHDRAWN} hồ sơ đã rút không hiện ở bảng.` : ""}
            </p>
          ) : (
            <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
              {filters.map((f) => (
                <Link
                  prefetch={false}
                  key={f.key ?? "all"}
                  href={hrefFor(f.key)}
                  aria-current={filter === f.key ? "page" : undefined}
                  className={`rounded-4xl px-4 py-2 text-sm font-semibold ${filter === f.key ? "bg-foreground text-background" : "border bg-card"}`}
                >
                  {f.label} · {f.count}
                </Link>
              ))}
            </nav>
          )}
          {rows.length ? (
            <Inbox rows={rows} view={view} hiring={hiring} totals={counts} />
          ) : (
            <section className="rounded-2xl border bg-card">
              <EmptyState
                icon={InboxIcon}
                title={filter ? "Không có hồ sơ nào ở trạng thái này" : "Chưa có hồ sơ nào"}
                description={
                  filter
                    ? "Bạn chọn trạng thái khác hoặc xem tất cả."
                    : "Khi ứng viên nộp hồ sơ qua sharejob.vn, hồ sơ xuất hiện ở đây và bạn nhận email thông báo."
                }
              />
            </section>
          )}
          {rows.length >= 200 ? (
            <p className="px-1 text-sm text-muted-foreground">
              {view === "board"
                ? "Bảng đang hiện 200 hồ sơ mới nhất. Hồ sơ cũ hơn: xem ở Danh sách và lọc theo trạng thái."
                : "Đang hiện 200 hồ sơ mới nhất của bộ lọc này."}
            </p>
          ) : null}
        </>
      ) : live > 0 ? (
        <p className="flex items-center gap-2 px-1 text-sm text-muted-foreground">
          <ToneBadge tone="warning">{live} hồ sơ</ToneBadge> đang được giữ an toàn, bạn xem được khi đủ điều kiện ở
          trên.
        </p>
      ) : null}
    </>
  );
}
