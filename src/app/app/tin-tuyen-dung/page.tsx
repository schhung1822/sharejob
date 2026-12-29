import Link from "next/link";
import { Briefcase01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { filterChip } from "@/lib/filter-chip";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import {
  POSTING_FILTERS,
  POSTING_FILTER_LABELS,
  extendPostingCheck,
  parsePostingFilter,
  postingFilterOf,
} from "@/lib/posting-lifecycle";
import { requireUser } from "@/server/auth/session";
import { applicationCountsByPosting } from "@/server/jobapply/employer";
import { listOwnPostings } from "@/server/jobposting/repo";
import { loadRecruitingGate } from "@/server/recruiting/gate";
import { serviceStatesByPosting } from "@/server/recruiting/requests";
import { getSetting } from "@/server/settings";
import { PostingRow } from "./posting-row";

export const metadata = { title: "Tin tuyển dụng" };

export default async function MyPostingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const viewer = await requireUser();
  const filter = parsePostingFilter((await searchParams)["trang-thai"]);
  const [postings, cfg, appCounts, services, recruiting] = await Promise.all([
    listOwnPostings(viewer.id),
    getSetting("jobs"),
    applicationCountsByPosting(viewer.id),
    serviceStatesByPosting(viewer.id),
    loadRecruitingGate(),
  ]);
  const now = new Date();
  const counts = Object.fromEntries(POSTING_FILTERS.map((f) => [f, 0])) as Record<
    (typeof POSTING_FILTERS)[number],
    number
  >;
  for (const p of postings) counts[postingFilterOf(p, now)]++;
  const shown = filter ? postings.filter((p) => postingFilterOf(p, now) === filter) : postings;
  const serviceOf = (p: (typeof postings)[number]) =>
    services.get(p.id) ??
    (recruiting.requestOpen && p.acceptApplications && p.employer.verifiedAt && postingFilterOf(p, now) === "live"
      ? ("none" as const)
      : null);
  const chips = [
    { key: null, label: "Tất cả", count: postings.length },
    ...POSTING_FILTERS.filter((f) => counts[f] > 0 || f === filter).map((f) => ({
      key: f,
      label: POSTING_FILTER_LABELS[f],
      count: counts[f],
    })),
  ];
  return (
    <>
      <PageHeader
        title="Tin tuyển dụng"
        description="Đăng tin miễn phí. Tin hiển thị trên trang việc làm sau khi được duyệt."
        action={
          cfg.postingEnabled ? (
            <PrimaryLink href="/app/tin-tuyen-dung/moi" icon={PlusSignIcon}>
              Đăng tin mới
            </PrimaryLink>
          ) : null
        }
      />
      {!cfg.postingEnabled ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Hiện trang chưa nhận tin tuyển dụng mới.
        </p>
      ) : null}
      {!postings.length ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={Briefcase01Icon}
            title="Bạn chưa đăng tin nào"
            description="Cần tên vị trí, mức lương, nơi làm việc, website công ty, mã số thuế và tên pháp lý của doanh nghiệp."
            action={
              cfg.postingEnabled ? (
                <Button asChild size="lg" variant="outline">
                  <Link href="/app/tin-tuyen-dung/moi">Đăng tin đầu tiên</Link>
                </Button>
              ) : undefined
            }
          />
        </section>
      ) : (
        <>
          <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
            {chips.map((c) => (
              <Link
                key={c.key ?? "all"}
                href={c.key ? `/app/tin-tuyen-dung?trang-thai=${c.key}` : "/app/tin-tuyen-dung"}
                prefetch={false}
                aria-current={filter === c.key ? "page" : undefined}
                className={filterChip(filter === c.key)}
              >
                {c.label} · {c.count}
              </Link>
            ))}
          </nav>
          {!shown.length ? (
            <section className="rounded-2xl border bg-card">
              <EmptyState
                icon={Briefcase01Icon}
                title="Không có tin nào ở trạng thái này"
                description="Hãy thử chọn trạng thái khác hoặc xem tất cả tin."
                action={
                  <Button asChild size="lg" variant="outline">
                    <Link href="/app/tin-tuyen-dung">Xem tất cả tin</Link>
                  </Button>
                }
              />
            </section>
          ) : (
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
              {shown.map((p) => (
                <PostingRow
                  key={p.id}
                  p={p}
                  apps={appCounts.get(p.id) ?? { total: 0, fresh: 0 }}
                  ext={extendPostingCheck(
                    { status: p.status, deadline: p.deadline, employerVerified: p.employer.verifiedAt !== null },
                    now,
                    cfg,
                  )}
                  now={now}
                  postingEnabled={cfg.postingEnabled}
                  extendWindowDays={cfg.extendWindowDays}
                  service={serviceOf(p)}
                />
              ))}
            </ul>
          )}
          {shown.some((p) => serviceOf(p) === "none") ? (
            <p className="px-1 text-sm text-muted-foreground">
              Cần thêm ứng viên? Mở menu &quot;...&quot; của tin, chọn Đăng ký tuyển hộ (dịch vụ có phí).
            </p>
          ) : null}
        </>
      )}
    </>
  );
}
