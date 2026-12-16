import Link from "next/link";
import { ShieldUserIcon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { ClearResume } from "@/components/clear-resume";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { COLLABORATOR_STATUS_LABELS, collaboratorIdConsentText, identityClosedMessage } from "@/lib/identity-id";
import { requireUser } from "@/server/auth/session";
import { getOwnCollaboratorIdentity } from "@/server/identity/collaborator";
import { loadIdentityGate } from "@/server/identity/gate";
import { hashContent } from "@/server/legal";
import { DeleteIdentityButton, IdentityForm } from "./identity-form";

export const metadata = { title: "Xác minh danh tính" };
export const dynamic = "force-dynamic";

/**
 * Họ tên và số CCCD của cộng tác viên (đợt 5), để đối chiếu danh tính trước khi chương trình chi trả. Tuỳ chọn, mặc định
 * đóng: chỉ mở khi quản trị viên bật và văn bản pháp lý đã công bố. Xoá thông tin luôn làm được kể cả khi bước này đóng.
 */
export default async function CollaboratorIdentityPage() {
  const viewer = await requireUser();
  const [gate, own] = await Promise.all([loadIdentityGate("collaborator"), getOwnCollaboratorIdentity(viewer.id)]);

  if (!gate.open && !own)
    return (
      <>
        <ClearResume />
        <PageHeader title="Xác minh danh tính" description="Họ tên và số CCCD của cộng tác viên." />
        <Panel>
          <EmptyState
            icon={ShieldUserIcon}
            title="Chưa cần xác minh danh tính"
            description={identityClosedMessage(gate.reason)}
            action={
              <Button asChild variant="outline" size="lg">
                <Link href="/app/cong-tac-vien">Về tổng quan</Link>
              </Button>
            }
          />
        </Panel>
      </>
    );

  const consentText = gate.open ? collaboratorIdConsentText(gate.company, gate.maxMonths) : "";
  return (
    <>
      <ClearResume />
      <PageHeader
        title="Xác minh danh tính"
        description="Họ tên và số CCCD của bạn, lưu mã hoá để đối chiếu trước khi chi trả. Bạn có thể bỏ qua và xoá bất cứ lúc nào."
      />
      {own ? (
        <Panel title="Thông tin bạn đã nhập">
          <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Họ tên trên CCCD</dt>
              <dd className="break-words">{own.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Số CCCD</dt>
              <dd className="font-mono">
                <span aria-hidden="true">{own.maskedId}</span>
                <span className="sr-only">Đã ẩn, ba số cuối là {own.maskedId.slice(-3)}</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Trạng thái</dt>
              <dd>
                <ToneBadge tone={own.status === "VERIFIED" ? "success" : "warning"}>
                  {COLLABORATOR_STATUS_LABELS[own.status]}
                </ToneBadge>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Nhập lúc</dt>
              <dd>{formatDateTime(own.submittedAt)}</dd>
            </div>
          </dl>
          <div className="mt-4">
            <DeleteIdentityButton />
          </div>
        </Panel>
      ) : null}
      {gate.open ? (
        <Panel
          title={own ? "Cập nhật thông tin" : "Nhập thông tin"}
          description="Chỉ Chủ sở hữu hệ thống xem được số CCCD, mỗi lần xem đều được ghi nhật ký. Bạn chỉ nhập số này ở đây, đừng nhập vào CV hay ô văn bản khác."
        >
          <IdentityForm consentText={consentText} consentHash={hashContent(consentText)} replacing={Boolean(own)} />
        </Panel>
      ) : (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          {identityClosedMessage(gate.reason)} Bạn vẫn xoá được thông tin đã nhập ở trên.
        </p>
      )}
    </>
  );
}
