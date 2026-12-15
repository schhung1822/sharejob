import Link from "next/link";
import { Briefcase01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { ToneBadge } from "@/app/admin/_components/ui";
import { EMPLOYER_STATUS_LABELS, EMPLOYER_STATUS_TONES, type EmployerStatus } from "@/lib/employer-verify";
import { formatDate } from "@/lib/format";
import { POSTING_STATUS_LABELS, type PostingStatus } from "@/lib/job-posting";
import { requireUser } from "@/server/auth/session";
import { applicationCountsByPosting } from "@/server/jobapply/employer";
import { listOwnPostings } from "@/server/jobposting/repo";
import { getSetting } from "@/server/settings";
import { PostingActions } from "./posting-actions";

export const metadata = { title: "Tin tuyển dụng" };

const TONES: Record<PostingStatus, "warning" | "success" | "danger" | "neutral"> = {
  PENDING: "warning",
  PUBLISHED: "success",
  REJECTED: "danger",
  CLOSED: "neutral",
};

const VERIFY_LINK_LABELS: Record<EmployerStatus, string> = {
  DRAFT: "Gửi xác minh",
  PENDING: "Xem hồ sơ",
  NEEDS_INFO: "Bổ sung hồ sơ",
  VERIFIED: "Xem hồ sơ",
  REJECTED: "Xem lý do",
};

/** Link tới đúng hồ sơ xác minh của doanh nghiệp của tin (nhãn theo việc người đăng cần làm). */
function VerifyLink({ employer }: { employer: { id: string; verifyStatus: string } }) {
  const status = employer.verifyStatus as EmployerStatus;
  return (
    <Link
      href={`/app/doanh-nghiep/xac-minh/${employer.id}`}
      prefetch={false}
      className="font-medium text-primary underline underline-offset-4"
    >
      {VERIFY_LINK_LABELS[status] ?? "Xem hồ sơ"}
    </Link>
  );
}

export default async function MyPostingsPage() {
  const viewer = await requireUser();
  const [postings, cfg, appCounts] = await Promise.all([
    listOwnPostings(viewer.id),
    getSetting("jobs"),
    applicationCountsByPosting(viewer.id),
  ]);
  const now = new Date();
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
            description="Chỉ cần tên vị trí, số lượng, mức lương, nơi làm việc và website công ty."
            action={
              cfg.postingEnabled ? (
                <Button asChild size="lg">
                  <Link href="/app/tin-tuyen-dung/moi">Đăng tin đầu tiên</Link>
                </Button>
              ) : undefined
            }
          />
        </section>
      ) : (
        <ul className="flex flex-col gap-3">
          {postings.map((p) => {
            const expired = p.status === "PUBLISHED" && p.deadline !== null && p.deadline < now;
            const live = p.status === "PUBLISHED" && !expired;
            const apps = appCounts.get(p.id) ?? { total: 0, fresh: 0 };
            const showInbox = p.acceptApplications || apps.total > 0;
            return (
              <li key={p.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <h2 className="text-base font-semibold break-words">{p.title}</h2>
                    <p className="text-sm text-muted-foreground">
                      {p.employer.name} · Cập nhật {formatDate(p.updatedAt)}
                      {live && p.deadline ? ` · Hiển thị đến ${formatDate(p.deadline)}` : ""}
                    </p>
                  </div>
                  <ToneBadge tone={expired ? "neutral" : TONES[p.status]}>
                    {expired ? "Hết hạn" : POSTING_STATUS_LABELS[p.status]}
                  </ToneBadge>
                </div>
                {p.acceptApplications ? (
                  <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <ToneBadge
                      tone={
                        p.employer.verifiedAt
                          ? "success"
                          : (EMPLOYER_STATUS_TONES[p.employer.verifyStatus] ?? "warning")
                      }
                    >
                      {p.employer.verifiedAt
                        ? "Doanh nghiệp đã xác minh"
                        : (EMPLOYER_STATUS_LABELS[p.employer.verifyStatus] ?? "Chờ xác minh")}
                    </ToneBadge>
                    {p.employer.verifiedAt ? (
                      "Tin nhận hồ sơ ngay trên sharejob.vn."
                    ) : (
                      <>
                        Tin chỉ nhận hồ sơ qua sharejob.vn sau khi quản trị viên xác minh mã số thuế và tên pháp lý bạn
                        khai. <VerifyLink employer={p.employer} />
                      </>
                    )}
                  </p>
                ) : null}
                {cfg.requireVerifiedEmployer &&
                p.status === "PENDING" &&
                !p.employer.verifiedAt &&
                !p.acceptApplications ? (
                  <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <ToneBadge tone={EMPLOYER_STATUS_TONES[p.employer.verifyStatus] ?? "warning"}>
                      {EMPLOYER_STATUS_LABELS[p.employer.verifyStatus] ?? "Chờ xác minh"}
                    </ToneBadge>
                    Tin được duyệt sau khi doanh nghiệp của bạn được xác minh. <VerifyLink employer={p.employer} />
                  </p>
                ) : null}
                {p.status === "REJECTED" && p.rejectReason ? (
                  <p className="rounded-xl bg-destructive/10 px-3 py-2 text-sm">Lý do: {p.rejectReason}</p>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  {showInbox ? (
                    <Button asChild variant="brand" size="sm">
                      <Link href={`/app/tin-tuyen-dung/${p.id}/ho-so`} prefetch={false}>
                        Hồ sơ ứng tuyển · {apps.total}
                        {apps.fresh > 0 ? ` (${apps.fresh} mới)` : ""}
                      </Link>
                    </Button>
                  ) : null}
                  {live ? (
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/viec-lam/${p.slug}`} prefetch={false}>
                        Xem tin
                      </Link>
                    </Button>
                  ) : null}
                  {cfg.postingEnabled ? (
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/app/tin-tuyen-dung/${p.id}`} prefetch={false}>
                        {p.status === "PUBLISHED" || p.status === "PENDING" ? "Sửa tin" : "Sửa và gửi lại"}
                      </Link>
                    </Button>
                  ) : null}
                  <PostingActions id={p.id} title={p.title} open={p.status === "PENDING" || live} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
