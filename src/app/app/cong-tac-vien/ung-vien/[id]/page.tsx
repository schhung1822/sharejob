import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { TIER_LABELS, dueDate } from "@/lib/collaborator";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { loadCandidate } from "@/server/collaborator/headhunt-data";
import { PhaseBadge } from "../../_components/headhunt-parts";
import { money, PayoutBadge, requireCollaborator } from "../../_components/parts";

export const metadata = { title: "Theo dõi ứng viên" };
export const dynamic = "force-dynamic";

/** Một ứng viên: từng bước đã qua kèm thời điểm, và tiền gắn với mốc nào. */
export default async function HeadhuntCandidatePage({ params }: { params: Promise<{ id: string }> }) {
  const [{ viewer }, { id }] = await Promise.all([requireCollaborator(), params]);
  const c = /^[a-z0-9]{10,40}$/i.test(id) ? await loadCandidate(viewer.id, id) : null;
  if (!c) notFound();
  return (
    <>
      <PageHeader
        title={c.name}
        description={`${c.postingTitle} · ${c.company}`}
        more={
          <Button asChild variant="outline" size="lg">
            <Link href="/app/cong-tac-vien/ung-vien">Về danh sách</Link>
          </Button>
        }
      >
        <div className="pt-1">
          <PhaseBadge phase={c.phase} />
        </div>
      </PageHeader>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Các bước đã qua">
          <ol className="flex flex-col">
            {c.events.map((e, i) => {
              const last = !c.placement && i === c.events.length - 1;
              return (
                <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
                  {last ? null : <span aria-hidden className="absolute top-3 bottom-0 left-[5px] w-px bg-border" />}
                  <span
                    aria-hidden
                    className={cn(
                      "mt-1.5 size-[11px] shrink-0 rounded-full",
                      last ? "bg-primary" : "bg-muted-foreground/40",
                    )}
                  />
                  <div className="flex min-w-0 flex-col gap-0.5 text-sm">
                    <p className="font-medium">{e.label}</p>
                    {e.interviewAt ? <p>Hẹn {formatDateTime(e.interviewAt)}</p> : null}
                    <p className="text-xs text-muted-foreground">{formatDateTime(e.at)}</p>
                  </div>
                </li>
              );
            })}
            {c.placement ? (
              <li className="flex gap-3">
                <span aria-hidden className="mt-1.5 size-[11px] shrink-0 rounded-full bg-primary" />
                <div className="flex flex-col gap-0.5 text-sm">
                  <p className="font-medium">Đã đi làm từ {formatDate(c.placement.startDate)}</p>
                  {c.placement.leftAt ? <p>Nghỉ ngày {formatDate(c.placement.leftAt)}</p> : null}
                </div>
              </li>
            ) : null}
          </ol>
          {c.review === "PENDING" ? (
            <p role="note" className="mt-4 rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
              sharejob.vn đang đọc nhận xét. Nhà tuyển dụng chưa thấy hồ sơ.
            </p>
          ) : null}
          {c.reason ? (
            <p className="mt-4 rounded-xl bg-muted/60 px-3 py-2.5 text-sm break-words">
              <span className="font-medium">Lý do:</span> {c.reason}
            </p>
          ) : null}
        </Panel>
        <div className="flex min-w-0 flex-col gap-4">
          {c.placement ? (
            <Panel
              title={`Hoa hồng ${money(c.placement.commissionVnd)}`}
              description={`Chốt ở hạng ${TIER_LABELS[c.placement.tier]} · ${formatNumber(c.placement.ratePct, 1)}% phí.`}
            >
              <ol className="flex flex-col gap-2">
                {c.placement.milestones.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2 text-sm">
                    <span className="flex min-w-0 flex-1 basis-40 flex-col">
                      <span className="font-medium">
                        {m.label} · {money(m.payoutVnd)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {m.state === "paid" && m.paidAt
                          ? `Đã chi ${formatDate(m.paidAt)}`
                          : m.waitingFor === "client"
                            ? "Đã tới mốc, chờ doanh nghiệp trả phí"
                            : m.state === "waiting"
                              ? `Tới mốc ngày ${formatDate(dueDate(c.placement!.startDate, m.day))}`
                              : m.state === "cancelled"
                                ? "Không được chi"
                                : "Rút được ở mục Ví hoa hồng"}
                      </span>
                    </span>
                    <PayoutBadge state={m.state} />
                  </li>
                ))}
              </ol>
            </Panel>
          ) : c.estimate && c.phase !== "closed" ? (
            <Panel
              title={`Dự kiến ${money(c.estimate.commissionVnd)}`}
              description={`Theo hạng hiện tại, ${formatNumber(c.estimate.ratePct, 1)}% phí. Chỉ thành khoản thật khi ứng viên đi làm.`}
            >
              <ol className="flex flex-col gap-2">
                {c.estimate.milestones.map((m) => (
                  <li key={m.seq} className="flex justify-between gap-3 rounded-xl border px-3 py-2 text-sm">
                    <span>{m.label}</span>
                    <span className="font-mono tabular">{money(m.payoutVnd)}</span>
                  </li>
                ))}
              </ol>
            </Panel>
          ) : null}
          {c.pitch ? (
            <Panel title="Nhận xét bạn đã viết">
              <p className="text-sm leading-relaxed break-words whitespace-pre-line">{c.pitch}</p>
            </Panel>
          ) : null}
          <p className="px-1 text-sm text-muted-foreground">
            {c.name} rút đồng ý được bất cứ lúc nào, khi đó trang này không còn xem được.
          </p>
        </div>
      </div>
    </>
  );
}
