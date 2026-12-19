import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { Icon } from "@/components/icon";
import { PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format";
import { REQUEST_STATUS_LABELS } from "@/lib/recruiting";
import { requireUser } from "@/server/auth/session";
import { loadRecruitingGate } from "@/server/recruiting/gate";
import { loadServiceView, type ServiceView } from "@/server/recruiting/requests";
import { ScheduleTable } from "./schedule-table";
import { CancelRequestButton, ConfirmFeeForm, RequestServiceForm } from "./service-forms";

export const metadata = { title: "Tuyển hộ" };
export const dynamic = "force-dynamic";

export default async function ServicePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireUser();
  const { id } = await params;
  const [view, gate] = await Promise.all([loadServiceView(viewer.id, id), loadRecruitingGate()]);
  if (!view) notFound();
  return (
    <>
      <PageHeader
        title="Tuyển hộ"
        description={`${view.posting.title} · ${view.posting.company}`}
        action={
          <Button asChild variant="outline" size="lg">
            <Link href="/app/tin-tuyen-dung">
              <Icon icon={ArrowLeft01Icon} /> Về danh sách tin
            </Link>
          </Button>
        }
      />
      <Body view={view} requestOpen={gate.requestOpen} docsReady={gate.docsReady} />
      {view.placements.length ? <Placements view={view} /> : null}
      <p className="text-sm text-muted-foreground">
        Tuyển hộ là dịch vụ có phí: cộng tác viên của sharejob.vn giới thiệu người cho tin của bạn, bạn chỉ trả phí khi
        người được giới thiệu đi làm. Người tự nộp hồ sơ không tính phí. Ứng viên không phải trả khoản nào.{" "}
        <Link href="/nha-tuyen-dung#moc-thanh-toan" className="font-medium text-primary underline underline-offset-4">
          Xem bảng phí và mốc thanh toán
        </Link>
      </p>
    </>
  );
}

function Body({ view, requestOpen, docsReady }: { view: ServiceView; requestOpen: boolean; docsReady: boolean }) {
  const { posting, request, open } = view;
  if (open)
    return (
      <Panel title="Đang tuyển hộ" description={`Mở từ ngày ${open.openedAt}.`}>
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            <ToneBadge tone="success">Đang tuyển hộ</ToneBadge> {open.planName} · Phí {formatCurrency(open.feeVnd)} cho
            mỗi người được nhận việc do cộng tác viên giới thiệu.
          </p>
          {open.schedule ? <ScheduleTable plan={open.schedule} feeVnd={open.feeVnd} /> : null}
          <p className="text-sm text-muted-foreground">Muốn dừng tuyển hộ, bạn liên hệ sharejob.vn.</p>
        </div>
      </Panel>
    );

  if (request?.status === "PENDING")
    return (
      <Panel title={REQUEST_STATUS_LABELS.PENDING} description={`Đã gửi ngày ${request.requestedAt}.`}>
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            {request.planName} ·{" "}
            {request.agreedFeeVnd > 0
              ? `Mức phí bạn đã đồng ý: ${formatCurrency(request.agreedFeeVnd)}`
              : "sharejob.vn sẽ báo mức phí để bạn đồng ý"}
          </p>
          {request.schedule ? <ScheduleTable plan={request.schedule} feeVnd={request.agreedFeeVnd} /> : null}
          <div>
            <CancelRequestButton postingId={posting.id} />
          </div>
        </div>
      </Panel>
    );

  if (request?.status === "CONFIRM" && request.schedule && request.quotedFeeVnd)
    return (
      <Panel
        title={REQUEST_STATUS_LABELS.CONFIRM}
        description="sharejob.vn đề nghị mức phí dưới đây. Tuyển hộ chỉ mở khi bạn đồng ý."
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            {request.planName} · <strong>{formatCurrency(request.quotedFeeVnd)}</strong> cho mỗi người được nhận việc.
          </p>
          {docsReady && posting.eligible ? (
            <ConfirmFeeForm
              postingId={posting.id}
              company={posting.company}
              jobTitle={posting.title}
              schedule={request.schedule}
              feeVnd={request.quotedFeeVnd}
            />
          ) : (
            <p className="text-sm text-warning-foreground">
              {docsReady
                ? "Tin chưa đồng ý được: doanh nghiệp cần được xác minh và tin phải đang hiển thị, còn hạn."
                : "Dịch vụ tuyển hộ đang tạm đóng nên chưa đồng ý được."}
            </p>
          )}
          <div>
            <CancelRequestButton postingId={posting.id} />
          </div>
        </div>
      </Panel>
    );

  const rejected =
    request?.status === "REJECTED" ? (
      <p role="note" className="rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
        Đề nghị trước chưa được nhận. {request.note ? `Lý do: ${request.note}` : ""}
      </p>
    ) : null;

  if (!requestOpen || !posting.eligible)
    return (
      <>
        {rejected}
        <Panel title="Chưa đăng ký được">
          <p className="text-sm text-muted-foreground">
            {!requestOpen
              ? "sharejob.vn chưa nhận đề nghị tuyển hộ. Bạn quay lại sau nhé."
              : !posting.verified
                ? "Doanh nghiệp cần được xác minh trước khi đăng ký tuyển hộ."
                : "Chỉ đăng ký được cho tin đang hiển thị, còn hạn và có nhận hồ sơ."}
          </p>
        </Panel>
      </>
    );

  return (
    <>
      {rejected}
      <Panel title="Đăng ký tuyển hộ" description="Chọn nhóm phí, đọc các mốc thanh toán rồi tích đồng ý và gửi.">
        <RequestServiceForm
          postingId={posting.id}
          company={posting.company}
          jobTitle={posting.title}
          options={view.options}
          suggested={view.suggested}
        />
      </Panel>
    </>
  );
}

function Placements({ view }: { view: ServiceView }) {
  return (
    <Panel title="Người đã nhận việc" description="Các khoản phí theo từng mốc.">
      <ul className="flex flex-col gap-4">
        {view.placements.map((p) => (
          <li key={p.id} className="flex flex-col gap-2 rounded-xl border p-3">
            <p className="text-sm font-semibold">
              {p.candidate} · Đi làm {p.startDate}
              {p.leftAt ? ` · Nghỉ ${p.leftAt}` : ""}
            </p>
            <ul className="flex flex-col gap-1 text-sm">
              {p.milestones.map((m) => (
                <li key={m.id} className="flex flex-wrap justify-between gap-2">
                  <span>
                    {m.label} · <span className="tabular">{formatCurrency(m.amountVnd)}</span>
                  </span>
                  <span className="text-muted-foreground">{m.status}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
