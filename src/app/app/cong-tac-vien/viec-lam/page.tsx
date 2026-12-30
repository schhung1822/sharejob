import Link from "next/link";
import { Briefcase01Icon } from "@hugeicons/core-free-icons";
import { CompanyAvatar } from "@/components/jobs/job-card";
import { EmptyState, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { parseMarketFilter } from "@/lib/headhunt-filter";
import { parseJobFilters } from "@/lib/jobboard";
import { jobsAreSample, searchJobs } from "@/server/jobboard";
import { appBaseUrl } from "@/server/mcp/url";
import { requireUser } from "@/server/auth/session";
import { getCollaborator } from "@/server/collaborator/data";
import { loadCollaboratorGate } from "@/server/collaborator/gate";
import { listStoppedSaves } from "@/server/collaborator/headhunt-data";
import { StoppedSaves } from "../_components/stopped-saves";
import { Market } from "./market";
import { CopyLinkButton } from "./copy-link-button";

export const metadata = { title: "Việc đang tuyển" };
export const dynamic = "force-dynamic";

const BASE = "/app/cong-tac-vien/viec-lam";

export default async function CollaboratorJobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Đã được duyệt và chương trình đang mở: chợ việc tuyển hộ. Còn lại: danh sách việc và link thường như trước.
  const viewer = await requireUser();
  const [gate, collaborator] = await Promise.all([loadCollaboratorGate(), getCollaborator(viewer.id)]);
  if (gate.open && collaborator?.status === "ACTIVE") {
    const params = await searchParams;
    return <Market userId={viewer.id} filter={parseMarketFilter(params)} saved={params.xem === "da-luu"} />;
  }
  const [result, sample, origin, kept] = await Promise.all([
    searchParams.then((sp) => searchJobs(parseJobFilters(sp))),
    jobsAreSample(),
    // Địa chỉ gốc của bản đang chạy (APP_URL → Cài đặt › Website), không tin host của request
    appBaseUrl(),
    // Việc đã lưu từ lúc chương trình còn mở: vẫn xem và bỏ lưu được khi chương trình đóng hoặc tài khoản tạm khoá
    collaborator ? listStoppedSaves(viewer.id, []) : [],
  ]);

  return (
    <>
      <PageHeader
        title="Việc đang tuyển"
        description="Chia sẻ tin cho người bạn biết, không gửi hàng loạt. Đây là link thường, chưa ghi nhận người giới thiệu."
      />
      {sample ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Đây là dữ liệu minh hoạ, chưa phải tin tuyển dụng thật.
        </p>
      ) : null}
      {!result.items.length ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={Briefcase01Icon}
            title="Chưa có việc đang tuyển"
            description="Bạn quay lại sau nhé."
            action={
              <Button asChild variant="outline" size="lg">
                <Link href="/app/cong-tac-vien">Về tổng quan</Link>
              </Button>
            }
          />
        </section>
      ) : (
        <ul className="flex flex-col gap-3">
          {result.items.map((job) => (
            <li key={job.slug} className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4">
              <CompanyAvatar name={job.company.name} logo={job.company.logo} mark={job.company.mark} />
              <div className="flex min-w-0 flex-1 basis-52 flex-col gap-0.5">
                <h2 className="line-clamp-2 text-base font-semibold">{job.title}</h2>
                <p className="truncate text-sm text-muted-foreground">{job.company.name}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm" className="max-md:h-10">
                  <Link href={`/viec-lam/${job.slug}`} prefetch={false} aria-label={`Xem tin ${job.title}`}>
                    Xem tin
                  </Link>
                </Button>
                {sample ? null : <CopyLinkButton url={`${origin}/viec-lam/${job.slug}`} title={job.title} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {result.pageCount > 1 ? (
        <nav aria-label="Phân trang" className="flex items-center justify-between gap-3">
          {result.page > 1 ? (
            <Button asChild variant="outline" className="max-md:h-10">
              <Link href={`${BASE}?trang=${result.page - 1}`} prefetch={false}>
                Trang trước
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground tabular">
            Trang {formatNumber(result.page)}/{formatNumber(result.pageCount)}
          </span>
          {result.page < result.pageCount ? (
            <Button asChild variant="outline" className="max-md:h-10">
              <Link href={`${BASE}?trang=${result.page + 1}`} prefetch={false}>
                Trang sau
              </Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
      <StoppedSaves rows={kept} title="Việc bạn đã lưu" channel="affiliate" />
    </>
  );
}
