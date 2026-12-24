import Link from "next/link";
import { Alert02Icon, InboxIcon, ShieldUserIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { NativeSelect } from "@/components/jobs/native-select";
import { EmptyState, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import {
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_TONES,
  EMPLOYER_UNVERIFIED_MESSAGE,
  VIEW_DISABLED_MESSAGE,
  parseInboxFilter,
} from "@/lib/job-application";
import { requireUser } from "@/server/auth/session";
import {
  inboxStatusCountsAll,
  listInboxAll,
  lockedApplicationCount,
  postingsWithApplications,
} from "@/server/jobapply/employer";
import { getSetting } from "@/server/settings";
import { interviewView } from "@/lib/interview";
import { hiringView } from "@/lib/hiring";
import { loadHiringGate } from "@/server/jobapply/hiring";
import { Inbox, type InboxRow } from "@/app/app/tin-tuyen-dung/[id]/ho-so/inbox";

export const metadata = { title: "Hồ sơ ứng tuyển" };
export const dynamic = "force-dynamic";

const POSTING_ID = /^[a-z0-9]{10,40}$/i;

/**
 * Hộp thư hồ sơ tổng hợp: hồ sơ của mọi tin thuộc người đăng (doanh nghiệp đã xác minh), lọc theo tin và trạng thái.
 * Chỉ gom lại dữ liệu đã có ở hộp thư từng tin; cùng một hàm phân quyền, cùng nhật ký mở xem / tải.
 */
export default async function AllApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const viewer = await requireUser();
  const sp = await searchParams;
  const filter = parseInboxFilter(sp["trang-thai"]);
  const postingParam = sp["tin"] && POSTING_ID.test(sp["tin"]) ? sp["tin"] : null;

  const cfg = await getSetting("jobs");
  const canView = cfg.applicationViewEnabled;
  const gate = await loadHiringGate();
  const [postings, counts, locked, items] = await Promise.all([
    postingsWithApplications(viewer.id),
    inboxStatusCountsAll(viewer.id, postingParam),
    lockedApplicationCount(viewer.id),
    canView ? listInboxAll(viewer.id, { status: filter, postingId: postingParam }) : [],
  ]);
  const posting = postingParam ? (postings.find((p) => p.id === postingParam) ?? null) : null;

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
    postingTitle: a.postingTitle,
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

  const total = APPLICATION_STATUSES.reduce((n, s) => n + counts[s], 0);
  const filters = [
    { key: null, label: "Tất cả", count: total },
    ...APPLICATION_STATUSES.filter((s) => counts[s] > 0 || s === filter).map((s) => ({
      key: s,
      label: APPLICATION_STATUS_LABELS[s],
      count: counts[s],
    })),
  ];
  const hrefFor = (key: string | null) => {
    const q = new URLSearchParams();
    if (key) q.set("trang-thai", key);
    if (postingParam) q.set("tin", postingParam);
    const s = q.toString();
    return `/app/doanh-nghiep/ho-so${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Hồ sơ ứng tuyển" description="Hồ sơ ứng viên nộp vào mọi tin của bạn, ở một nơi." />

      {locked > 0 ? (
        <section role="status" className="flex gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-5 text-sm">
          <Icon icon={ShieldUserIcon} size={20} className="mt-0.5 shrink-0 text-warning-foreground" />
          <div className="flex flex-col gap-2">
            <p className="font-semibold">{locked} hồ sơ đang chờ xác minh doanh nghiệp</p>
            <p>{EMPLOYER_UNVERIFIED_MESSAGE}</p>
            <p>
              <Link href="/app/doanh-nghiep/xac-minh" className="font-medium text-primary underline underline-offset-4">
                Xác minh doanh nghiệp
              </Link>
            </p>
          </div>
        </section>
      ) : null}
      {!canView ? (
        <section role="status" className="flex gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-5 text-sm">
          <Icon icon={Alert02Icon} size={20} className="mt-0.5 shrink-0 text-warning-foreground" />
          <p>{VIEW_DISABLED_MESSAGE}</p>
        </section>
      ) : null}

      {canView ? (
        <>
          {postings.length > 1 || postingParam ? (
            <form method="get" className="flex flex-wrap items-end gap-2" aria-label="Lọc theo tin">
              {filter ? <input type="hidden" name="trang-thai" value={filter} /> : null}
              <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
                Tin tuyển dụng
                <NativeSelect name="tin" defaultValue={postingParam ?? ""} className="w-full min-w-56 max-w-md">
                  <option value="">Tất cả tin</option>
                  {postings.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <Button type="submit" variant="outline" size="lg">
                Lọc
              </Button>
              {postingParam ? (
                <Button asChild variant="ghost" size="lg">
                  <Link href={filter ? `/app/doanh-nghiep/ho-so?trang-thai=${filter}` : "/app/doanh-nghiep/ho-so"}>
                    Bỏ lọc tin
                  </Link>
                </Button>
              ) : null}
            </form>
          ) : null}
          {posting ? (
            <p className="px-1 text-sm text-muted-foreground">
              Đang xem hồ sơ của tin <span className="font-medium text-foreground">{posting.title}</span>.
            </p>
          ) : null}

          <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
            {filters.map((f) => (
              <Link
                prefetch={false}
                key={f.key ?? "all"}
                href={hrefFor(f.key)}
                aria-current={filter === f.key ? "page" : undefined}
                className={`inline-flex min-h-10 items-center rounded-4xl px-4 py-2 text-sm font-semibold ${filter === f.key ? "bg-foreground text-background" : "border bg-card"}`}
              >
                {f.label} · {f.count}
              </Link>
            ))}
          </nav>

          {rows.length ? (
            <Inbox rows={rows} hiring={{ rejectReasons: gate.rejectReasons, offerEnabled: gate.docsReady }} />
          ) : (
            <section className="rounded-2xl border bg-card">
              <EmptyState
                icon={InboxIcon}
                title={filter || postingParam ? "Không có hồ sơ nào khớp bộ lọc" : "Chưa có hồ sơ nào"}
                description={
                  filter || postingParam
                    ? "Hãy thử chọn trạng thái hoặc tin khác, hoặc xem tất cả."
                    : "Khi ứng viên nộp hồ sơ qua sharejob.vn, hồ sơ xuất hiện ở đây và bạn nhận email thông báo."
                }
                action={
                  filter || postingParam ? (
                    <Button asChild size="lg" variant="outline">
                      <Link href="/app/doanh-nghiep/ho-so">Xem tất cả hồ sơ</Link>
                    </Button>
                  ) : undefined
                }
              />
            </section>
          )}
          {rows.length >= 200 ? (
            <p className="px-1 text-sm text-muted-foreground">Đang hiện 200 hồ sơ mới nhất của bộ lọc này.</p>
          ) : null}
          <p className="px-1 text-sm text-muted-foreground">
            Lưu ý khi xử lý hồ sơ nằm ở{" "}
            <Link
              href="/dieu-khoan#4b-dang-tin-tuyen-dung"
              target="_blank"
              rel="noopener"
              className="font-medium text-primary hover:underline"
            >
              Điều khoản dịch vụ<span className="sr-only"> (mở tab mới)</span>
            </Link>{" "}
            (mục 4b.7 và 4c). Mở xem hoặc tải CV đều được ghi lại.
          </p>
        </>
      ) : null}
    </>
  );
}
