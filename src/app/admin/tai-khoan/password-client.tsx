"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ReauthField } from "@/components/dialogs";
import { formatDateTime } from "@/lib/format";
import { changeMyPassword } from "@/server/admin/admins";
import { PASSWORD_MIN, passwordProblem } from "@/server/auth/password-rules";
import { useAction } from "../_components/client";

export function PasswordSetup({
  email,
  hasPassword,
  updatedAt,
  totpEnabled,
}: {
  email: string;
  hasPassword: boolean;
  updatedAt: string | null;
  totpEnabled: boolean;
}) {
  const { pending, run } = useAction();
  const [current, setCurrent] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [code, setCode] = React.useState("");
  const weak = password ? passwordProblem(password, email) : null;
  const mismatch = Boolean(confirm) && confirm !== password;
  const needCurrent = hasPassword && !totpEnabled;
  const ready =
    !weak && password && !mismatch && confirm && (!totpEnabled || code.length === 6) && (!needCurrent || current);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await run(() => changeMyPassword({ password, confirm, current, code }));
        if (r.ok) {
          setCurrent("");
          setPassword("");
          setConfirm("");
          setCode("");
        }
      }}
    >
      <p className="text-sm text-muted-foreground">
        {hasPassword
          ? `Đã đặt mật khẩu${updatedAt ? ` · đổi lần cuối ${formatDateTime(updatedAt)}` : ""}. `
          : "Chưa đặt mật khẩu. "}
        Đăng nhập tại <span className="font-mono text-foreground">/dang-nhap/quan-tri</span> bằng email {email}
        {totpEnabled ? " và mã 2FA." : "."}
      </p>
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      {needCurrent ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pw-current">Mật khẩu hiện tại</Label>
          <Input
            id="pw-current"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pw-new">{hasPassword ? "Mật khẩu mới" : "Mật khẩu"}</Label>
        <Input
          id="pw-new"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={Boolean(weak)}
          aria-describedby="pw-hint"
        />
        <p id="pw-hint" className={`text-xs ${weak ? "text-destructive" : "text-muted-foreground"}`}>
          {weak ?? `Ít nhất ${PASSWORD_MIN} ký tự, có 3 trong 4 loại: chữ thường, chữ hoa, số, ký tự đặc biệt.`}
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pw-confirm">Nhập lại mật khẩu</Label>
        <Input
          id="pw-confirm"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-invalid={mismatch}
        />
        {mismatch ? <p className="text-xs text-destructive">Hai mật khẩu chưa khớp.</p> : null}
      </div>
      {totpEnabled ? (
        <div className="max-w-xs">
          <ReauthField value={code} onChange={setCode} />
        </div>
      ) : null}
      <Button type="submit" variant="outline" size="lg" className="self-start" disabled={pending || !ready}>
        {pending ? "Đang lưu..." : hasPassword ? "Đổi mật khẩu" : "Đặt mật khẩu"}
      </Button>
    </form>
  );
}
