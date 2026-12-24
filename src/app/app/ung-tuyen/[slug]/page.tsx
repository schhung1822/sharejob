import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Briefcase01Icon, InformationCircleIcon, SentIcon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { ClearResume } from "@/components/clear-resume";
import { Icon } from "@/components/icon";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  APPLICATION_DOCS_OUTDATED_MESSAGE,
  applicantStatusLabel,
  APPLICATION_STATUS_TONES,
  canApply,
} from "@/lib/job-application";
import { requireUser } from "@/server/auth/session";
import { loadApplicationDocs, uploadDocsReady } from "@/server/jobapply/docs";
import { INVITE_COOKIE, parseInviteCookie } from "@/lib/headhunt";
import { hiringDocsReady } from "@/lib/hiring";
import { getApplyTarget, getOwnApplicationFor, listReadyCvs } from "@/server/jobapply/repo";
import { getSetting } from "@/server/settings";
import { resolveInvite } from "@/server/collaborator/invite";
import { resolveReferrer } from "@/server/collaborator/referral";
import { loadRecruitingGate } from "@/server/recruiting/gate";
import { ApplyForm } from "./apply-form";

export const metadata = { title: "Ứng tuyển" };
export const dynamic = "force-dynamic";

/** Nộp hồ sơ cho một tin: chọn CV hoặc tệp PDF, lời nhắn, đồng ý chia sẻ. Chỉ dùng được khi tin nhận hồ sơ qua sharejob.vn. */
export default async function ApplyPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ cv?: string | string[] }>;
}) {
  const viewer = await requireUser();
  const [{ slug }, { cv: wanted }] = await Promise.all([params, searchParams]);
  if (!/^[a-z0-9-]{1,140}$/.test(slug)) notFound();
  const cfg = await getSetting("jobs");
  const target = await getApplyTarget(slug);
  if (!target) notFound();

  const check = canApply({
    posting: target,
    employerVerified: target.employerVerified,
    ownerStatus: target.ownerStatus,
    ownerId: target.ownerId,
    applicantId: viewer.id,
  });
  if (!check.ok) {
    return (
      <>
        <ClearResume />
        <PageHeader title="Ứng tuyển qua sharejob.vn" />
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={InformationCircleIcon}
            title="Chưa nộp hồ sơ được"
            description={check.message}
            action={
              <Button asChild variant="brand" size="lg">
                <Link href={check.reason === "not-accepting" ? `/viec-lam/${slug}` : "/viec-lam"} prefetch={false}>
                  {check.reason === "not-accepting" ? "Xem tin" : "Xem việc làm khác"}
                </Link>
              </Button>
            }
          />
        </section>
      </>
    );
  }

  const [existing, cvs] = await Promise.all([getOwnApplicationFor(viewer.id, target.id), listReadyCvs(viewer.id)]);
  const header = (
    <>
      <ClearResume />
      <PageHeader
        title={`Ứng tuyển: ${target.title}`}
        description={`${target.companyName} · Chọn CV, đọc kỹ thông tin chia sẻ rồi bấm Nộp hồ sơ.`}
      />
    </>
  );

  if (existing && existing.status !== "WITHDRAWN") {
    return (
      <>
        {header}
        <Panel title="Bạn đã nộp hồ sơ cho tin này" className="max-w-3xl">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <ToneBadge tone={APPLICATION_STATUS_TONES[existing.status]}>
                {applicantStatusLabel(existing.status, Boolean(target.managed))}
              </ToneBadge>
              <span className="min-w-0 text-sm text-muted-foreground wrap-anywhere">
                Nộp {formatDateTime(existing.createdAt)} · {existing.fromUpload ? "Tệp" : "CV"} &quot;{existing.cvTitle}
                &quot;
              </span>
            </div>
            <div>
              <Button asChild variant="brand" size="lg">
                <Link href="/app/ung-tuyen">
                  <Icon icon={SentIcon} /> Xem hồ sơ đã nộp
                </Link>
              </Button>
            </div>
          </div>
        </Panel>
      </>
    );
  }

  // Điều khoản và Chính sách bảo mật đã công bố chưa đủ mới thì chưa nhận hồ sơ (máy chủ cũng chặn khi nộp)
  const docs = await loadApplicationDocs();
  if (!docs.ok) {
    return (
      <>
        {header}
        <section className="max-w-3xl rounded-2xl border bg-card">
          <EmptyState
            icon={InformationCircleIcon}
            title="Chưa nộp hồ sơ được"
            description={APPLICATION_DOCS_OUTDATED_MESSAGE}
            action={
              <Button asChild variant="brand" size="lg">
                <Link href={`/viec-lam/${slug}`} prefetch={false}>
                  Xem tin
                </Link>
              </Button>
            }
          />
        </section>
      </>
    );
  }

  // Tin sharejob.vn nhận thay còn cần công tắc và văn bản của tuyển hộ (máy chủ cũng chặn khi nộp)
  if (target.managed && !(await loadRecruitingGate()).onBehalfOpen) {
    return (
      <>
        {header}
        <section className="max-w-3xl rounded-2xl border bg-card">
          <EmptyState
            icon={InformationCircleIcon}
            title="Chưa nộp hồ sơ được"
            description="Tin này đang tạm ngừng nhận hồ sơ. Bạn quay lại sau nhé."
          />
        </section>
      </>
    );
  }
  const uploadEnabled = cfg.cvUploadEnabled && uploadDocsReady(docs);
  if (cvs.length === 0 && !uploadEnabled) {
    return (
      <>
        {header}
        <section className="max-w-3xl rounded-2xl border bg-card">
          <EmptyState
            icon={Briefcase01Icon}
            title="Bạn chưa có CV nào sẵn sàng"
            description="Hồ sơ ứng tuyển là một CV bạn đã tạo. Tạo CV theo tin này để nộp - hồ sơ của bạn không bị gửi cho AI."
            action={
              <Button asChild variant="brand" size="lg">
                <Link href={`/app/tao-cv?viec=${slug}`}>Tạo CV theo việc này</Link>
              </Button>
            }
          />
        </section>
      </>
    );
  }

  // Đến từ lời mời riêng (cookie đặt ở /moi/<mã>/ung-tuyen) hoặc link giới thiệu thì form có thêm ô đồng ý riêng, không bắt buộc. Lời mời riêng thắng link
  const code = parseInviteCookie((await cookies()).get(INVITE_COOKIE)?.value).get(slug);
  const invited = await resolveInvite({ code, slug, applicantId: viewer.id });
  const referrer = invited ?? (await resolveReferrer({ slug, applicantId: viewer.id }));
  return (
    <>
      {header}
      {code && !invited ? (
        <p role="note" className="max-w-3xl rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Lời mời không còn dùng được cho hồ sơ này. Bạn vẫn nộp hồ sơ trực tiếp được.
        </p>
      ) : null}
      <ApplyForm
        slug={slug}
        jobTitle={target.title}
        company={target.companyName}
        cvs={cvs.map((c) => ({
          id: c.id,
          title: c.title,
          templateName: c.templateName,
          createdLabel: formatDate(c.createdAt),
        }))}
        retentionDays={cfg.retentionDays}
        resubmit={existing !== null}
        uploadEnabled={uploadEnabled}
        questions={
          hiringDocsReady(docs) && (cfg.screeningMaxQuestions ?? 0) > 0 ? (target.screeningQuestions ?? []) : []
        }
        initialCvId={cvs.find((c) => c.id === wanted)?.id}
        referrer={
          referrer
            ? { kind: referrer.kind, name: referrer.name, pitch: referrer.pitch, review: referrer.review }
            : undefined
        }
        inviteCode={invited ? code : undefined}
        reviewHours={referrer?.review ? (await getSetting("headhunt")).reviewSlaHours : undefined}
        viaPlatform={target.managed}
      />
    </>
  );
}
