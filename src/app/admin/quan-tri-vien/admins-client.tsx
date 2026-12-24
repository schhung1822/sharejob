"use client";

import * as React from "react";
import { Cancel01Icon, Delete02Icon, Tick02Icon, UserAdd01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { PageHeader, Panel } from "@/components/page";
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
type Role = { id: string; label: string; description: string };
/** Bảng quyền: mỗi dòng một quyền, `roles` = các vai trò có quyền đó */
type Matrix = Array<{ label: string; items: Array<{ label: string; roles: string[] }> }>;

export function AdminsManager({
  selfId,
  members,
  invites,
  roles,
  matrix,
}: {
  selfId: string;
  members: Member[];
  invites: Invite[];
  roles: Role[];
  matrix: Matrix;
}) {
  const { pending, run } = useAction();
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState("SUPPORT");
  const [code, setCode] = React.useState("");
  const [roleChange, setRoleChange] = React.useState<{ member: Member; role: string } | null>(null);
  const [remove, setRemove] = React.useState<Member | null>(null);
  const label = (r: string) => roles.find((x) => x.id === r)?.label ?? r;
  const describe = (r: string) => roles.find((x) => x.id === r)?.description ?? "";

  return (
    <>
      <PageHeader
        title="Quản trị viên"
        description="Mỗi người một vai trò theo công việc. Mọi thao tác quản trị đều được ghi nhật ký."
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
              <div className="flex min-w-0 flex-1 basis-full flex-col sm:basis-0">
                <span className="flex flex-wrap items-center gap-2 font-semibold">
                  {m.name || m.email}
                  {m.userId === selfId ? <ToneBadge tone="info">Bạn</ToneBadge> : null}
                  {m.totp ? (
                    <ToneBadge tone="success">2FA</ToneBadge>
                  ) : (
                    <ToneBadge tone="warning">Chưa bật 2FA</ToneBadge>
                  )}
                </span>
                <span className="text-xs break-words text-muted-foreground">
                  {m.email} · từ {m.since} · đăng nhập {m.lastLogin}
                </span>
              </div>
              <Select value={m.role} onValueChange={(v) => v !== m.role && setRoleChange({ member: m, role: v })}>
                <SelectTrigger className="h-9 flex-1 sm:w-52 sm:flex-none" aria-label={`Vai trò của ${m.email}`}>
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

      <Panel
        title="Chọn vai trò nào"
        description="Giao vai trò hẹp nhất đủ làm việc. Người kiêm nhiều việc thì dùng Quản lý vận hành."
      >
        <dl className="grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-2">
          {roles.map((r) => {
            const count = members.filter((m) => m.role === r.id).length;
            return (
              <div key={r.id} className="flex flex-col gap-0.5">
                <dt className="flex flex-wrap items-center gap-2 font-semibold">
                  {r.label}
                  <span className="text-sm font-normal text-muted-foreground">
                    {count ? `${count} người` : "chưa có ai"}
                  </span>
                </dt>
                <dd className="text-sm text-muted-foreground">{r.description}</dd>
              </div>
            );
          })}
        </dl>
      </Panel>

      <Panel title="Bảng quyền chi tiết" bodyClassName="p-0 md:p-0">
        <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng quyền theo vai trò">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b text-xs font-semibold text-muted-foreground">
                <th scope="col" className="sticky left-0 z-10 bg-card py-3 pr-3 pl-5 text-left md:pl-6">
                  Quyền
                </th>
                {roles.map((r) => (
                  <th key={r.id} scope="col" className="w-24 px-2 py-3 text-center align-bottom">
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            {matrix.map((g) => (
              <tbody key={g.label}>
                <tr className="border-b bg-muted/50">
                  <th scope="rowgroup" colSpan={roles.length + 1} className="px-5 py-2 text-left font-semibold md:px-6">
                    <span className="sticky left-5">{g.label}</span>
                  </th>
                </tr>
                {g.items.map((p) => (
                  <tr key={p.label} className="border-b last:border-0">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 max-w-48 bg-card py-2.5 pr-3 pl-5 text-left font-normal md:max-w-none md:pl-6"
                    >
                      {p.label}
                    </th>
                    {roles.map((r) => (
                      <td key={r.id} className="px-2 py-2.5 text-center">
                        {p.roles.includes(r.id) ? (
                          <>
                            <Icon icon={Tick02Icon} className="mx-auto text-primary" />
                            <span className="sr-only">Có</span>
                          </>
                        ) : (
                          <span className="text-muted-foreground" aria-label="Không">
                            -
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </Panel>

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
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {describe(role)}
            </p>
          </Field>
          <ReauthField value={code} onChange={setCode} />
        </div>
      </ResponsiveDialog>

      <ConfirmDialog
        open={roleChange !== null}
        onOpenChange={(o) => !o && setRoleChange(null)}
        destructive={false}
        title={`Đổi vai trò của ${roleChange?.member.email}?`}
        description={`Từ ${label(roleChange?.member.role ?? "")} sang ${label(roleChange?.role ?? "")}. ${describe(roleChange?.role ?? "")} Người này bị đăng xuất và nhận quyền mới khi đăng nhập lại.`}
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
        description="Tài khoản của người này trên website vẫn giữ nguyên, chỉ mất quyền vào trang quản trị."
        confirmLabel="Gỡ quyền"
        reauth
        onConfirm={async (c) =>
          remove ? (await run(() => removeAdmin({ userId: remove.userId, code: c ?? "" }))).ok : true
        }
      />
    </>
  );
}
