import { Briefcase01Icon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { formatDate } from "@/lib/format";
import { APPLICATION_STATUS_LABELS, APPLICATION_STATUS_TONES } from "@/lib/job-application";
import { listReferred } from "@/server/collaborator/data";
import { requireCollaborator } from "../_components/parts";

export const metadata = { title: "Ứng viên từ link" };
export const dynamic = "force-dynamic";

export default async function ReferredPage() {
  const { viewer, collaborator } = await requireCollaborator();
  const rows = await listReferred(viewer.id);
  return (
    <>
      <PageHeader
        title="Ứng viên từ link"
        description="Người nộp hồ sơ qua link bạn chia sẻ. Chỉ hiện người đã đồng ý cho bạn theo dõi. Bạn không xem được CV, số điện thoại hay email của họ ở đây."
        action={
          <PrimaryLink href="/app/cong-tac-vien/viec-lam" icon={Briefcase01Icon}>
            Chia sẻ thêm việc
          </PrimaryLink>
        }
      />
      {!rows.length ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={UserMultipleIcon}
            title={collaborator.status === "ACTIVE" ? "Chưa có ai" : "Tạm thời chưa xem được"}
            description={
              collaborator.status === "ACTIVE"
                ? "Người mở link của bạn, nộp hồ sơ và đồng ý ghi nhận sẽ hiện ở đây."
                : "Danh sách chỉ hiện khi tài khoản cộng tác viên của bạn đang hoạt động."
            }
          />
        </section>
      ) : (
        <ul className="overflow-hidden rounded-2xl border bg-card">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 border-b px-4 py-3.5 last:border-b-0 sm:px-5">
              <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                <p className="font-semibold break-words">{r.name ?? "Người này đã rút hồ sơ"}</p>
                <p className="text-sm text-muted-foreground wrap-anywhere">
                  {r.postingTitle} · {r.companyName}
                </p>
                <p className="text-xs text-muted-foreground">
                  Nộp {formatDate(r.referredAt)} · Cập nhật {formatDate(r.statusAt)}
                  {r.channel ? ` · Kênh ${r.channel}` : ""}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <ToneBadge tone={APPLICATION_STATUS_TONES[r.status]}>{APPLICATION_STATUS_LABELS[r.status]}</ToneBadge>
                {r.placed ? <ToneBadge tone="success">Đã chốt đi làm</ToneBadge> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
