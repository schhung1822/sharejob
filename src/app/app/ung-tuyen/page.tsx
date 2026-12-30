import Link from "next/link";
import { Briefcase01Icon, FileViewIcon, SentIcon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { Icon } from "@/components/icon";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatRelative } from "@/lib/format";
import { APPLICATION_STATUS_TONES, APPLICATION_WITHDRAW_NOTE, applicantStatusLabel } from "@/lib/job-application";
import { OFFER_STATUSES, offerLabels } from "@/lib/hiring";
import { requireUser } from "@/server/auth/session";
import { listOwnApplications } from "@/server/jobapply/repo";
import { ResponseLine } from "@/components/jobs/response-badge";
import { loadResponseBadges } from "@/server/jobapply/response";
import { getSetting } from "@/server/settings";
import { ApplyDirectlyButton } from "./apply-directly-button";
import { StopSharingButton } from "./stop-sharing-button";
import { WithdrawButton } from "./withdraw-button";

export const metadata = { title: "Việc đã ứng tuyển" };
export const dynamic = "force-dynamic";

/** Trạng thái còn chờ nhà tuyển dụng phản hồi */
const WAITING: readonly string[] = ["SUBMITTED", "VIEWED"];

/** Hồ sơ ứng viên đã nộp qua sharejob.vn: trạng thái, xem lại bản CV đã gửi, rút hồ sơ. */

export default async function MyApplicationsPage() {
  const viewer = await requireUser();
  const [cfg, site, applications] = await Promise.all([
    getSetting("jobs"),
    getSetting("site"),
    listOwnApplications(viewer.id),
  ]);
  const reportEmail = site.supportEmail.trim() || null;
  // Hồ sơ còn chờ ở tin đang hiển thị: cho ứng viên biết nhà tuyển dụng này thường phản hồi trong bao lâu (khi đã có số
  // liệu). Hồ sơ đã chờ lâu hơn mức "thường" thì không ghi nữa, kẻo câu chữ trái với điều ứng viên đang thấy.
  const waiting = applications.filter((a) => !a.held && !a.managed && a.posting.visible && WAITING.includes(a.status));
  const responses = await loadResponseBadges(waiting.map((a) => a.postingId));
  const now = Date.now();
  const responseFor = (a: (typeof applications)[number]) => {
    const badge = waiting.includes(a) ? responses.get(a.postingId) : undefined;
    if (!badge || badge.days === null) return null;
    return now - a.createdAt.getTime() <= badge.days * 86_400_000 ? badge : null;
  };
  return (
    <>
      <PageHeader
        title="Việc đã ứng tuyển"
        description="Theo dõi hồ sơ bạn đã nộp qua sharejob.vn, xem lại bản CV đã gửi và rút hồ sơ khi cần."
        action={
          <PrimaryLink href="/viec-lam" icon={Briefcase01Icon}>
            Tìm việc làm
          </PrimaryLink>
        }
      />
      {applications.length === 0 ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={SentIcon}
            title="Bạn chưa nộp hồ sơ nào"
            description='Mở một tin có nút "Ứng tuyển qua sharejob.vn", chọn CV bạn đã tạo rồi nộp.'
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
        <ul className="flex flex-col gap-3">
          {applications.map((a) => (
            <li key={a.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <h2 className="text-base font-semibold break-words">{a.posting.title}</h2>
                  <p className="text-sm text-muted-foreground wrap-anywhere">
                    {a.posting.company} · Nộp {formatDateTime(a.createdAt)}
                    {a.cvTitle ? (
                      <>
                        {" "}
                        · {a.fromUpload ? "Tệp" : "CV"} &quot;{a.cvTitle}&quot;
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {a.held ? (
                    <ToneBadge tone="warning">
                      {a.held === "waiting" ? "sharejob.vn đang duyệt" : "Chưa chuyển nhà tuyển dụng"}
                    </ToneBadge>
                  ) : (
                    <ToneBadge tone={APPLICATION_STATUS_TONES[a.status]}>
                      {applicantStatusLabel(a.status, a.managed)}
                      {a.status === "INTERVIEW" && a.interviewRound ? ` vòng ${a.interviewRound}` : ""}
                    </ToneBadge>
                  )}
                  {a.status !== "SUBMITTED" ? (
                    <span className="text-xs text-muted-foreground">Cập nhật {formatRelative(a.statusAt)}</span>
                  ) : null}
                </div>
              </div>
              {a.held ? (
                <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed px-3 py-2.5 text-sm">
                  {a.held === "waiting" ? (
                    <p>
                      sharejob.vn đang đọc họ tên của bạn, nhận xét của người giới thiệu và câu trả lời sàng lọc, không
                      mở CV. Nhà tuyển dụng chưa thấy hồ sơ.
                    </p>
                  ) : (
                    <p className="break-words">
                      sharejob.vn chưa chuyển hồ sơ này. {a.rejectReason ? `Lý do: ${a.rejectReason}.` : ""} Bạn vẫn nộp
                      trực tiếp cho nhà tuyển dụng được, không qua người giới thiệu.
                    </p>
                  )}
                  <ApplyDirectlyButton id={a.id} company={a.posting.company} />
                </div>
              ) : null}
              <ResponseLine badge={responseFor(a)} variant="applied" />
              {a.status === "INTERVIEW" && (a.interviewAt || a.interviewPlace) ? (
                <div className="flex flex-col gap-1 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2.5 text-sm">
                  <h3 className="font-medium">Lịch phỏng vấn</h3>
                  {a.interviewAt ? (
                    <p>
                      <time dateTime={a.interviewAt.toISOString()}>{formatDateTime(a.interviewAt)}</time>
                      <span className="text-muted-foreground"> (giờ Việt Nam)</span>
                      {a.interviewAt.getTime() < Date.now() ? (
                        <span className="text-muted-foreground"> · Đã qua giờ hẹn</span>
                      ) : null}
                    </p>
                  ) : null}
                  {a.interviewPlace ? <p className="break-words">Địa điểm: {a.interviewPlace}</p> : null}
                  <p className="text-xs text-muted-foreground">
                    Cần đổi giờ hẹn thì bạn trao đổi theo cách nhà tuyển dụng ghi ở phần ghi chú.
                  </p>
                </div>
              ) : null}
              {a.status === "REJECTED" && a.rejectReason ? (
                <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm break-words">
                  <span className="font-medium">Lý do chưa phù hợp:</span> {a.rejectReason}
                </p>
              ) : null}
              {OFFER_STATUSES.includes(a.status) && a.offer ? (
                <div className="flex flex-col gap-1 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2.5 text-sm">
                  <h3 className="font-medium">Đề nghị làm việc</h3>
                  {offerLabels(a.offer).salary ? <p>Lương: {offerLabels(a.offer).salary}</p> : null}
                  {offerLabels(a.offer).startDate ? <p>Ngày đi làm: {offerLabels(a.offer).startDate}</p> : null}
                  <p className="text-xs text-muted-foreground">
                    Thông tin nhà tuyển dụng ghi để bạn theo dõi, không thay cho thư mời hay hợp đồng lao động. Sai lệch
                    thì bạn hỏi lại họ trước khi nhận việc.
                  </p>
                </div>
              ) : null}
              {a.statusNote && a.status !== "WITHDRAWN" ? (
                <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm">
                  <span className="font-medium">Ghi chú từ {a.managed ? "sharejob.vn" : "nhà tuyển dụng"}:</span>{" "}
                  {a.statusNote}
                  {reportEmail ? (
                    <>
                      {" "}
                      <a
                        href={`mailto:${reportEmail}?subject=${encodeURIComponent(`Báo cáo ghi chú hồ sơ: ${a.id}`)}`}
                        className="font-medium text-primary hover:underline"
                      >
                        Báo cáo ghi chú này
                      </a>
                    </>
                  ) : null}
                </p>
              ) : null}
              {a.status !== "WITHDRAWN" && (a.viewedAt || a.downloads > 0) ? (
                <p className="text-sm text-muted-foreground">
                  {a.managed ? "sharejob.vn (nhận hồ sơ thay công ty)" : "Nhà tuyển dụng"} đã mở xem CV của bạn
                  {a.viewedAt ? ` lúc ${formatDateTime(a.viewedAt)}` : ""}
                  {a.downloads > 0 ? ` và đã bấm tải CV ${a.downloads} lần` : ""}.
                </p>
              ) : null}
              {a.screening?.length ? (
                <details className="text-sm">
                  <summary className="w-fit cursor-pointer font-medium text-primary underline-offset-4 hover:underline">
                    Câu trả lời bạn đã gửi
                  </summary>
                  <dl className="mt-2 flex flex-col gap-2">
                    {a.screening.map((s, i) => (
                      <div key={i}>
                        <dt className="font-medium break-words">{s.question}</dt>
                        <dd className="break-words whitespace-pre-line text-muted-foreground">{s.answer}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              ) : null}
              {a.message ? (
                <p className="line-clamp-3 text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">Lời nhắn của bạn:</span> {a.message}
                </p>
              ) : null}
              {a.referrerName && a.status !== "WITHDRAWN" ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed px-3 py-2 text-sm">
                  <p className="min-w-0 wrap-anywhere">
                    Cộng tác viên <strong className="font-semibold">{a.referrerName}</strong>{" "}
                    {a.headhunt
                      ? "đang thấy họ tên và từng bước của hồ sơ này, gồm vòng và giờ phỏng vấn."
                      : "đang thấy họ tên và trạng thái hồ sơ này."}
                  </p>
                  {/* Đang giữ thì nút "Nộp trực tiếp" ở trên đã gồm việc ngừng chia sẻ */}
                  {a.held ? null : <StopSharingButton id={a.id} name={a.referrerName} />}
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                {a.hasFile ? (
                  <Button asChild variant="outline" size="sm">
                    <a href={`/api/ung-tuyen/${a.id}/pdf?xem=1`} target="_blank" rel="noopener">
                      <Icon icon={FileViewIcon} /> Xem CV đã gửi
                    </a>
                  </Button>
                ) : null}
                {a.posting.visible ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/viec-lam/${a.posting.slug}`} prefetch={false}>
                      Xem tin
                    </Link>
                  </Button>
                ) : null}
                {a.status !== "WITHDRAWN" ? (
                  <WithdrawButton id={a.id} title={a.posting.title} company={a.posting.company} />
                ) : a.posting.visible ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/app/ung-tuyen/${a.posting.slug}`} prefetch={false}>
                      Nộp lại
                    </Link>
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="px-1 text-sm text-muted-foreground">
        Bản CV đã gửi là bản chụp lúc nộp, không đổi khi bạn sửa hoặc xoá CV gốc. sharejob.vn giữ bản đã gửi khi tin còn
        hiển thị và tối đa {cfg.retentionDays} ngày sau khi tin đóng, bị từ chối hoặc hết hạn, rồi xoá. Bạn rút hồ sơ
        bất cứ lúc nào. {APPLICATION_WITHDRAW_NOTE}
      </p>
    </>
  );
}
