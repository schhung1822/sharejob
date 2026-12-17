import Link from "next/link";
import { Bookmark01Icon, Briefcase01Icon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatDate, formatNumber } from "@/lib/format";
import { savedJobState, type SavedJobState } from "@/lib/saved-jobs";
import { requireUser } from "@/server/auth/session";
import { listSaved } from "@/server/savedjob/repo";
import { getSetting } from "@/server/settings";
import { UnsaveButton } from "./unsave-button";

export const metadata = { title: "Việc đã lưu" };
export const dynamic = "force-dynamic";

function StateBadge({ state }: { state: SavedJobState }) {
  if (state.kind === "unavailable") return <ToneBadge tone="neutral">Tin đã đóng</ToneBadge>;
  if (state.kind === "expired") return <ToneBadge tone="danger">Đã hết hạn</ToneBadge>;
  if (state.kind === "soon")
    return (
      <ToneBadge tone="warning">
        {state.daysLeft <= 1 ? "Hạn nộp hôm nay hoặc mai" : `Còn ${state.daysLeft} ngày`}
      </ToneBadge>
    );
  return null;
}

/** Việc ứng viên đã lưu để xem lại sau: tình trạng tin, hạn nộp, đã nộp hồ sơ hay chưa. Chỉ ứng viên thấy danh sách của mình. */
export default async function SavedJobsPage() {
  const viewer = await requireUser();
  const [rows, cfg] = await Promise.all([listSaved(viewer.id), getSetting("jobs")]);
  const now = new Date();
  return (
    <>
      <PageHeader
        title="Việc đã lưu"
        description={`Các việc bạn đánh dấu để xem lại - lưu tối đa ${formatNumber(cfg.savedJobsMax)} việc, chỉ mình bạn thấy.`}
        action={
          rows.length > 0 ? (
            <PrimaryLink href="/viec-lam" icon={Briefcase01Icon}>
              Tìm việc làm
            </PrimaryLink>
          ) : undefined
        }
      />
      {rows.length === 0 ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={Bookmark01Icon}
            title="Bạn chưa lưu việc nào"
            description='Bấm biểu tượng đánh dấu trên thẻ việc hoặc nút "Lưu việc" ở trang chi tiết để xem lại sau.'
            action={
              <Button asChild variant="brand" size="lg">
                <Link href="/viec-lam" prefetch={false}>
                  Xem việc làm
                </Link>
              </Button>
            }
          />
        </section>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {rows.map((r) => {
            const state = savedJobState(r, now);
            const open = state.kind === "open" || state.kind === "soon";
            return (
              <li key={r.postingId} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
                  <h2 className="text-[15px] leading-snug font-semibold break-words">
                    {state.kind === "unavailable" ? (
                      r.title
                    ) : (
                      <Link
                        href={`/viec-lam/${r.slug}`}
                        prefetch={false}
                        className="rounded-sm outline-none hover:text-primary hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      >
                        {r.title}
                      </Link>
                    )}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {r.companyName} · Lưu ngày {formatDate(r.savedAt)}
                    {r.deadline && state.kind !== "unavailable" ? ` · Hạn nộp ${formatDate(r.deadline)}` : ""}
                  </p>
                </div>
                {state.kind === "soon" || state.kind === "expired" || state.kind === "unavailable" || r.applied ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <StateBadge state={state} />
                    {r.applied ? <ToneBadge tone="success">Đã nộp hồ sơ</ToneBadge> : null}
                  </div>
                ) : null}
                <div className="flex items-center gap-1.5 max-md:w-full max-md:justify-end">
                  {open && !r.applied ? (
                    <Button asChild variant="outline" size="sm" className="max-md:h-10">
                      <Link href={`/viec-lam/${r.slug}`} prefetch={false}>
                        Xem tin
                      </Link>
                    </Button>
                  ) : null}
                  <UnsaveButton postingId={r.postingId} title={r.title} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
