import { db } from "@/lib/db";
import { requireAdmin } from "@/server/auth/session";
import { ROLE_LABELS } from "@/server/auth/rbac";
import { PageHeader, Panel } from "@/components/page";
import { InfoRow, ToneBadge } from "../_components/ui";
import { TotpSetup } from "./totp-client";
import { PasswordSetup } from "./password-client";

export const metadata = { title: "Tài khoản của tôi" };
export const dynamic = "force-dynamic";

export default async function MyAdminAccount() {
  const viewer = await requireAdmin("dashboard.view");
  const member = await db.adminMember.findUnique({ where: { userId: viewer.id } });
  return (
    <>
      <PageHeader
        title="Tài khoản của tôi"
        description="Thông tin quản trị, mật khẩu đăng nhập và xác thực 2 bước."
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel title="Thông tin">
          <dl className="divide-y">
            <InfoRow label="Tên">{viewer.name ?? "-"}</InfoRow>
            <InfoRow label="Email">{viewer.email}</InfoRow>
            <InfoRow label="Vai trò">
              <ToneBadge tone="info">{ROLE_LABELS[viewer.admin.role]}</ToneBadge>
            </InfoRow>
          </dl>
        </Panel>
        <Panel
          title="Xác thực 2 bước (TOTP)"
          description="Mã 6 số từ ứng dụng xác thực dùng khi đăng nhập bằng mật khẩu và khi xoá ứng viên, xuất dữ liệu, gửi chiến dịch, sửa khoá API, phân quyền."
        >
          <TotpSetup enabled={Boolean(member?.totpEnabled)} />
        </Panel>
        <Panel
          title="Mật khẩu đăng nhập"
          description="Đăng nhập quản trị bằng email và mật khẩu, không cần Google. Nên bật thêm xác thực 2 bước."
        >
          <PasswordSetup
            email={viewer.email ?? ""}
            hasPassword={Boolean(member?.passwordHash)}
            updatedAt={member?.passwordUpdatedAt?.toISOString() ?? null}
            totpEnabled={Boolean(member?.totpEnabled)}
          />
        </Panel>
      </div>
    </>
  );
}
