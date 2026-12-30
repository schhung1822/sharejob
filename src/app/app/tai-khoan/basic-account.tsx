import Link from "next/link";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import type { Viewer } from "@/server/auth/session";
import { avatarUploadOpen } from "@/server/account/avatar";
import { AvatarEditor } from "./avatar-editor";
import { PhonePanel } from "./phone-panel";
import { RolesPanel } from "./roles-panel";
import { SignOutButton } from "./sign-out-button";

/** Trang tài khoản của người không có vai trò ứng viên: không có hồ sơ CV hay CV đã tạo. */
export async function BasicAccount({ viewer }: { viewer: Viewer }) {
  const [user, canUpload] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { createdAt: true } }),
    avatarUploadOpen(),
  ]);
  const links = [
    { title: "Thông báo", text: "Chọn kênh nhận tin giới thiệu.", href: "/app/thong-bao" },
    { title: "Quyền dữ liệu", text: "Xem, tải về, sửa hoặc yêu cầu xoá dữ liệu.", href: "/app/quyen-du-lieu" },
  ];
  return (
    <>
      <PageHeader title="Tài khoản của tôi" description="Thông tin đăng nhập, vai trò và quyền riêng tư." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel title="Đăng nhập">
          <AvatarEditor
            className="mb-4"
            name={viewer.name || viewer.email}
            src={viewer.imageUrl}
            kind={viewer.avatarKind}
            hasGoogle={viewer.hasGoogleImage}
            canUpload={canUpload}
          />
          <dl className="divide-y text-sm">
            {[
              ["Tên", viewer.name ?? "-"],
              ["Email", viewer.email],
              ["Tham gia", formatDate(user.createdAt)],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-4 py-2 first:pt-0">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="min-w-0 text-right font-medium break-all">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3">
            <SignOutButton />
          </div>
        </Panel>
        <RolesPanel roles={viewer.roles} pending={viewer.pendingRoles} isAdmin={Boolean(viewer.admin)} />
        <PhonePanel viewer={viewer} />
        {links.map((l) => (
          <Panel
            key={l.href}
            title={l.title}
            actions={
              <Button asChild variant="ghost" size="sm" className="max-md:h-10">
                <Link href={l.href} aria-label={`Mở ${l.title.toLowerCase()}`}>
                  Mở <Icon icon={ArrowRight01Icon} />
                </Link>
              </Button>
            }
          >
            <p className="text-sm text-muted-foreground">{l.text}</p>
          </Panel>
        ))}
      </div>
    </>
  );
}
