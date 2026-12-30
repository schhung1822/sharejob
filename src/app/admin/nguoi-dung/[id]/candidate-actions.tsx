"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Delete02Icon,
  LockIcon,
  RotateClockwiseIcon,
  SquareLock02Icon,
  Tag01Icon,
  Tick02Icon,
  UserAdd01Icon,
  UserRemove01Icon,
} from "@hugeicons/core-free-icons";
import { ConfirmDialog, MoreMenu, ResponsiveDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import type { AccountRole } from "@/lib/account-role";
import { deleteCandidates, setCandidatesLocked, tagCandidates } from "@/server/admin/candidates";
import { removeFromTalentPoolAction } from "@/server/talentpool/admin";
import { useAction } from "../../_components/client";
import { TagChip } from "../../_components/ui";
import { RoleGrantDialog } from "./role-grant-dialog";
import { RoleResetDialog } from "./role-reset-dialog";

export function CandidateActions({
  userId,
  name,
  locked,
  tags,
  current,
  perms,
  roleReset,
  grantable,
  inPool = false,
}: {
  userId: string;
  name: string;
  locked: boolean;
  tags: Array<{ id: string; name: string; color: string }>;
  current: string[];
  perms: { edit: boolean; del: boolean };
  /** Vai trò hiện có và lý do chưa gỡ được (rỗng = gỡ được) */
  roleReset: { roles: AccountRole[]; blockers: string[] };
  /** Vai trò còn mở thêm được cho tài khoản này (rỗng: chưa có vai trò nào, hoặc đã đủ) */
  grantable: AccountRole[];
  /** Đang ở trong kho ứng viên: hiện thao tác đưa ra khỏi kho khi người dùng yêu cầu qua kênh hỗ trợ */
  inPool?: boolean;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [tagOpen, setTagOpen] = React.useState(false);
  const [delOpen, setDelOpen] = React.useState(false);
  const [rolesOpen, setRolesOpen] = React.useState(false);
  const [grantOpen, setGrantOpen] = React.useState(false);
  const [poolOpen, setPoolOpen] = React.useState(false);
  const has = new Set(current);

  const items = [
    ...(perms.edit
      ? [
          { label: "Gắn / bỏ thẻ", icon: Tag01Icon, onSelect: () => setTagOpen(true) },
          {
            label: locked ? "Mở khoá tài khoản" : "Khoá tài khoản",
            icon: locked ? SquareLock02Icon : LockIcon,
            onSelect: () => run(() => setCandidatesLocked({ userIds: [userId], locked: !locked })),
          },
          ...(roleReset.roles.length && grantable.length
            ? [{ label: "Mở thêm vai trò", icon: UserAdd01Icon, onSelect: () => setGrantOpen(true) }]
            : []),
          ...(roleReset.roles.length
            ? [{ label: "Cho phép đổi vai trò", icon: RotateClockwiseIcon, onSelect: () => setRolesOpen(true) }]
            : []),
          ...(inPool
            ? [{ label: "Đưa ra khỏi kho ứng viên", icon: UserRemove01Icon, onSelect: () => setPoolOpen(true) }]
            : []),
        ]
      : []),
    ...(perms.del ? (["separator"] as const) : []),
    ...(perms.del
      ? [{ label: "Xoá người dùng", icon: Delete02Icon, destructive: true, onSelect: () => setDelOpen(true) }]
      : []),
  ];
  if (!items.length) return null;

  return (
    <>
      <MoreMenu label="Thao tác" items={items} />
      <RoleResetDialog
        userId={userId}
        roles={roleReset.roles}
        blockers={roleReset.blockers}
        open={rolesOpen}
        onOpenChange={setRolesOpen}
      />
      <RoleGrantDialog
        userId={userId}
        roles={roleReset.roles}
        grantable={grantable}
        open={grantOpen}
        onOpenChange={setGrantOpen}
      />
      <ResponsiveDialog
        open={tagOpen}
        onOpenChange={setTagOpen}
        title="Thẻ người dùng"
        description="Bấm vào thẻ để gắn hoặc bỏ."
        footer={
          <Button variant="outline" size="lg" onClick={() => setTagOpen(false)}>
            Xong
          </Button>
        }
      >
        {tags.length ? (
          <div className="flex flex-col gap-1.5 pb-2">
            {tags.map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={pending}
                onClick={() => run(() => tagCandidates({ userIds: [userId], tagId: t.id, remove: has.has(t.id) }))}
                className="flex items-center justify-between rounded-xl border px-3 py-2 text-left hover:bg-muted disabled:opacity-60"
                aria-pressed={has.has(t.id)}
              >
                <TagChip name={t.name} color={t.color} />
                {has.has(t.id) ? <Icon icon={Tick02Icon} className="text-primary" /> : null}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Chưa có thẻ. Tạo thẻ tại Admin › Thẻ người dùng.</p>
        )}
      </ResponsiveDialog>
      <ConfirmDialog
        open={poolOpen}
        onOpenChange={setPoolOpen}
        title="Đưa người này ra khỏi kho ứng viên?"
        description="Chỉ làm khi chính người dùng yêu cầu qua kênh hỗ trợ. Hồ sơ của họ ra khỏi kho ngay và hệ thống ghi một bản rút đồng ý. Hồ sơ, CV và các lần ứng tuyển không bị ảnh hưởng; họ tự tham gia lại được."
        confirmLabel="Đưa ra khỏi kho"
        onConfirm={async () => (await run(() => removeFromTalentPoolAction({ userId }))).ok}
      />
      <ConfirmDialog
        open={delOpen}
        onOpenChange={setDelOpen}
        title={`Xoá tài khoản ${name}?`}
        description="Toàn bộ hồ sơ, CV và JD sẽ bị xoá vĩnh viễn. Bằng chứng đồng ý và nhật ký được giữ ở dạng đã tách danh tính."
        confirmLabel="Xoá vĩnh viễn"
        confirmText="XOA"
        reauth
        onConfirm={async (code) => {
          const r = await run(() => deleteCandidates({ userIds: [userId], code: code ?? "" }), { refresh: false });
          if (r.ok) router.replace("/admin/nguoi-dung");
          return r.ok;
        }}
      />
    </>
  );
}
