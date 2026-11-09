"use client";

import * as React from "react";
import { Cancel01Icon, Delete02Icon, UserAdd01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page";
import { ConfirmDialog, ResponsiveDialog, ReauthField } from "@/components/dialogs";
import { changeAdminRole, inviteAdmin, removeAdmin, revokeInvite } from "@/server/admin/admins";
import { Field, TextField, useAction } from "../_components/client";
import { ToneBadge } from "../_components/ui";

type Member = {
  userId: string;
  name: string;
  email: string;
  role: string;
  totp: boolean;
  since: string;
  lastLogin: string;
};
type Invite = { id: string; email: string; role: string; at: string; expired: boolean };
type Role = { id: string; label: string; perms: string[] };

export function AdminsManager({
  selfId,
  members,
  invites,
  roles,
}: {
  selfId: string;
  members: Member[];
  invites: Invite[];
  roles: Role[];
}) {
  const { pending, run } = useAction();
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState("SUPPORT");
  const [code, setCode] = React.useState("");
  const [roleChange, setRoleChange] = React.useState<{ member: Member; role: string } | null>(null);
  const [remove, setRemove] = React.useState<Member | null>(null);
  const label = (r: string) => roles.find((x) => x.id === r)?.label ?? r;

  return (
    <>
      <PageHeader
        title="Quản trị viên"
        description="Phân quyền theo vai trò. Mọi thao tác quản trị đều được ghi nhật ký."
        action={
          <Button variant="brand" size="lg" onClick={() => setInviteOpen(true)}>
            <Icon icon={UserAdd01Icon} /> Mời quản trị viên
          </Button>
        }
      />
      <section className="rounded-2xl border bg-card">
        <ul className="divide-y">
          {members.map((m) => (
            <li key={m.userId} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="flex flex-wrap items-center gap-2 font-semibold">
                  {m.name || m.email}
                  {m.userId === selfId ? <ToneBadge tone="info">Bạn</ToneBadge> : null}
                  {m.totp ? (
                    <ToneBadge tone="success">2FA</ToneBadge>
                  ) : (
                    <ToneBadge tone="warning">Chưa bật 2FA</ToneBadge>
                  )}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {m.email} · từ {m.since} · đăng nhập {m.lastLogin}
                </span>
              </div>
              <Select value={m.role} onValueChange={(v) => v !== m.role && setRoleChange({ member: m, role: v })}>
                <SelectTrigger className="h-9 w-40" aria-label={`Vai trò của ${m.email}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="ghost" size="icon" aria-label={`Gỡ quyền ${m.email}`} onClick={() => setRemove(m)}>
                <Icon icon={Delete02Icon} />
              </Button>
            </li>
          ))}
        </ul>
      </section>

      {invites.length ? (
        <section className="rounded-2xl border bg-card p-5">
          <h2 className="mb-3 font-semibold">Lời mời đang chờ</h2>
          <p className="mb-3 text-sm text-muted-foreground">
            Người được mời đăng nhập bằng Google với đúng email này để nhận quyền. Lời mời hết hạn sau 7 ngày - mời lại
            để gia hạn.
          </p>
          <ul className="divide-y rounded-xl border">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                <span className="flex-1 truncate">{i.email}</span>
                <ToneBadge>{label(i.role)}</ToneBadge>
                {i.expired ? <ToneBadge tone="warning">Hết hạn</ToneBadge> : null}
                <span className="text-xs text-muted-foreground">{i.at}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => run(() => revokeInvite({ id: i.id }))}
                >
                  <Icon icon={Cancel01Icon} /> Huỷ
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {roles.map((r) => (
          <div key={r.id} className="flex flex-col gap-2 rounded-2xl border bg-card p-5">
            <h3 className="font-semibold">{r.label}</h3>
            <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
              {r.perms.map((p) => (
                <li key={p}>· {p}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <ResponsiveDialog
        open={inviteOpen}
        onOpenChange={(o) => {
          setInviteOpen(o);
          if (!o) setCode("");
        }}
        title="Mời quản trị viên"
        description="Nếu email đã có tài khoản, quyền được cấp ngay. Nếu chưa, quyền được cấp khi người đó đăng nhập lần đầu."
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setInviteOpen(false)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || !email.includes("@") || code.length !== 6}
              onClick={async () => {
                const r = await run(() => inviteAdmin({ email, role, code }));
                if (r.ok) {
                  setInviteOpen(false);
                  setEmail("");
                  setCode("");
                }
              }}
            >
              Gửi lời mời
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4 pb-2">
          <TextField
            id="inv-email"
            label="Email Google"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field id="inv-role" label="Vai trò">
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger id="inv-role" className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {roles.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <ReauthField value={code} onChange={setCode} />
        </div>
      </ResponsiveDialog>

      <ConfirmDialog
        open={roleChange !== null}
        onOpenChange={(o) => !o && setRoleChange(null)}
        destructive={false}
        title={`Đổi vai trò của ${roleChange?.member.email}?`}
        description={`Từ ${label(roleChange?.member.role ?? "")} sang ${label(roleChange?.role ?? "")}. Quyền mới có hiệu lực ngay.`}
        confirmLabel="Đổi vai trò"
        reauth
        onConfirm={async (c) =>
          roleChange
            ? (
                await run(() =>
                  changeAdminRole({ userId: roleChange.member.userId, role: roleChange.role, code: c ?? "" }),
                )
              ).ok
            : true
        }
      />
      <ConfirmDialog
        open={remove !== null}
        onOpenChange={(o) => !o && setRemove(null)}
        title={`Gỡ quyền quản trị của ${remove?.email}?`}
        description="Tài khoản ứng viên của người này vẫn giữ nguyên, chỉ mất quyền vào trang quản trị."
        confirmLabel="Gỡ quyền"
        reauth
        onConfirm={async (c) =>
          remove ? (await run(() => removeAdmin({ userId: remove.userId, code: c ?? "" }))).ok : true
        }
      />
    </>
  );
}
