import Link from "next/link";
import { notFound } from "next/navigation";
import { UserMultipleIcon } from "@hugeicons/core-free-icons";
import { ToneBadge, type Tone } from "@/app/admin/_components/ui";
import { RichBlocks } from "@/components/jobs/rich-blocks";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatNumber, formatSalaryRange } from "@/lib/format";
import { INVITE_STATE_LABELS, type InviteState } from "@/lib/headhunt";
import { parseRichText } from "@/lib/rich-text";
import { listCandidates, listHeadhuntJobs, listInvites, loadMyPosting } from "@/server/collaborator/headhunt-data";
import { loadHeadhuntGate } from "@/server/collaborator/headhunt-gate";
import { ClaimButton, InviteActions, InviteForm, JobMenu } from "../../_components/headhunt-client";
import { CandidateList, payoutLine } from "../../_components/headhunt-parts";
import { money, REPLACEMENT_NOTE, requireCollaborator } from "../../_components/parts";

export const metadata = { title: "Chi tiết việc tuyển hộ" };
export const dynamic = "force-dynamic";

const INVITE_TONES: Record<InviteState, Tone> = {
  ACTIVE: "info",
  EXPIRED: "warning",
  USED: "success",
  DECLINED: "neutral",
  CANCELLED: "neutral",
};

/** Một việc: yêu cầu và ghi chú tuyển, tạo lời mời riêng, lời mời đang chờ và ứng viên đã giới thiệu. */
export default async function HeadhuntJobPage({ params }: { params: Promise<{ postingId: string }> }) {
  const [{ viewer, collaborator }, gate, { postingId }] = await Promise.all([
    requireCollaborator(),
    loadHeadhuntGate(),
    params,
  ]);
  if (!/^[a-z0-9]{10,40}$/i.test(postingId)) notFound();
  const running = gate.open && collaborator.status === "ACTIVE";
  const [{ cfg, jobs }, invites, candidates] = await Promise.all([
    running ? listHeadhuntJobs(viewer.id, new Date(), postingId) : { cfg: gate.cfg, jobs: [] },
    listInvites(viewer.id, postingId),
    listCandidates(viewer.id, postingId),
  ]);
  const job = jobs[0];
  if (!job) {
    const old = await loadMyPosting(viewer.id, postingId);
    if (!old) notFound();
    return (
      <>
        <PageHeader title={old.title} description={old.company} />
        <section className="rounded-2xl border bg-card">
          <EmptyState
            title={
              collaborator.status !== "ACTIVE"
                ? "Tài khoản cộng tác viên chưa hoạt động"
                : running
                  ? "Việc này đã dừng nhận người"
                  : "Tuyển hộ đang tạm đóng"
            }
            description="Chưa mời thêm người được. Ứng viên đã nộp vẫn được tính cho bạn; lời mời còn chờ không dùng được, bạn huỷ để xoá nhận xét."
            action={
              <Button asChild variant="outline" size="lg">
                <Link href="/app/cong-tac-vien/tuyen-ho">Xem việc khác</Link>
              </Button>
            }
            className="py-10"
          />
        </section>
        {invites.length ? <InvitePanel invites={invites} canRenew={false} /> : null}
        {candidates.length ? <CandidateSection rows={candidates} /> : null}
      </>
    );
  }
  if (!job.open)
    return (
      <>
        <PageHeader title={job.title} description={job.company} />
        <section className="rounded-2xl border bg-card">
          <EmptyState
            title="Việc này chưa mở cho hạng của bạn"
            description={`Bạn nhận được từ ${formatDateTime(job.opensAt)}. Hạng cao hơn thấy việc cấp chuyên viên sớm hơn.`}
            action={
              <Button asChild variant="outline" size="lg">
                <Link href="/app/cong-tac-vien/tuyen-ho">Xem việc khác</Link>
              </Button>
            }
          />
        </section>
      </>
    );
  return (
    <>
      <PageHeader
        title={job.title}
        description={`${job.company} · ${formatSalaryRange(job.salaryMin, job.salaryMax)} · Tuyển ${formatNumber(job.headcount)} người`}
        action={job.claimed ? undefined : <ClaimButton postingId={postingId} title={job.title} />}
        more={<JobMenu postingId={postingId} title={job.title} slug={job.slug} claimed={job.claimed} />}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Panel
            title="Mời một ứng viên"
            description={`Đang chờ ${formatNumber(job.load)}/${formatNumber(job.cap)} lượt của hạng cho việc này.`}
          >
            <InviteForm
              postingId={postingId}
              jobTitle={job.title}
              company={job.company}
              hours={cfg.inviteHours}
              full={job.load >= job.cap}
            />
          </Panel>
          <InvitePanel invites={invites} canRenew={job.load < job.cap} />
          <CandidateSection rows={candidates} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Panel title="Hoa hồng dự kiến">
            <div className="flex flex-col gap-1.5 text-sm">
              <p className="font-mono text-2xl font-semibold text-primary tabular">{money(job.commissionVnd)}</p>
              <p className="text-muted-foreground">
                {payoutLine(job.payouts)}. Tỉ lệ được chốt theo hạng của bạn vào lúc ứng viên đi làm.
              </p>
              {job.replacement ? (
                <p className="text-muted-foreground">Việc này đang cần người thay thế. {REPLACEMENT_NOTE}</p>
              ) : null}
            </div>
          </Panel>
          {job.brief ? (
            <Panel title="Ghi chú tuyển" description="sharejob.vn viết riêng cho cộng tác viên.">
              <p className="text-sm leading-relaxed break-words whitespace-pre-line">{job.brief}</p>
              {job.briefAi ? (
                <p className="mt-3 text-xs text-muted-foreground">
                  Nội dung được hỗ trợ bởi AI, sharejob.vn đã đọc lại.
                </p>
              ) : null}
            </Panel>
          ) : null}
          <Panel title="Yêu cầu của tin">
            <RichBlocks blocks={parseRichText(job.requirements)} />
          </Panel>
          {job.questions.length ? (
            <Panel title="Câu hỏi ứng viên sẽ trả lời" description="Bạn không xem được câu trả lời của họ.">
              <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
                {job.questions.map((q) => (
                  <li key={q} className="break-words">
                    {q}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
          <Panel title="Hồ sơ đi đâu">
            <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm">
              <li>Bạn trao đổi trước, viết nhận xét và gửi lời mời.</li>
              <li>Người được mời đọc nhận xét, chọn CV, đồng ý và tự nộp.</li>
              {job.reviewed ? (
                <li>
                  sharejob.vn đọc nhận xét và câu trả lời sàng lọc, mục tiêu trong {formatNumber(cfg.reviewSlaHours)}{" "}
                  giờ.
                </li>
              ) : null}
              <li>Nhà tuyển dụng xem CV và cập nhật từng vòng. Bạn thấy ngay ở mục Ứng viên của tôi.</li>
            </ol>
          </Panel>
        </div>
      </div>
    </>
  );
}

function InvitePanel({ invites, canRenew }: { invites: Awaited<ReturnType<typeof listInvites>>; canRenew: boolean }) {
  return (
    <Panel title="Lời mời đã gửi" description="Người được mời tự chọn CV và tự nộp. Bạn không nộp thay được.">
      {invites.length ? (
        <ul className="flex flex-col gap-2">
          {invites.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2.5 text-sm">
              <span className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
                <span className="font-medium break-words">{i.label}</span>
                <span className="text-xs text-muted-foreground">
                  {i.state === "ACTIVE" ? `Hết hạn ${formatDateTime(i.expiresAt)}` : "Tự xoá sau 7 ngày"}
                </span>
                {i.state === "ACTIVE" ? (
                  <span className="font-mono text-xs break-all text-muted-foreground select-all">{i.url}</span>
                ) : null}
              </span>
              <ToneBadge tone={INVITE_TONES[i.state]}>{INVITE_STATE_LABELS[i.state]}</ToneBadge>
              <InviteActions id={i.id} url={i.url} label={i.label} state={i.state} canRenew={canRenew && i.renewable} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Chưa có lời mời nào đang chờ.</p>
      )}
    </Panel>
  );
}

function CandidateSection({ rows }: { rows: Awaited<ReturnType<typeof listCandidates>> }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="px-1 text-base font-semibold">Ứng viên bạn đã giới thiệu</h2>
      {rows.length ? (
        <CandidateList rows={rows} showJob={false} />
      ) : (
        <div className="rounded-2xl border bg-card">
          <EmptyState
            icon={UserMultipleIcon}
            title="Chưa có ai"
            description="Người được mời nộp hồ sơ và đồng ý cho bạn theo dõi sẽ hiện ở đây."
            className="py-10"
          />
        </div>
      )}
    </section>
  );
}
