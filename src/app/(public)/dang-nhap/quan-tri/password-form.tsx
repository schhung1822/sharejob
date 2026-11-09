"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminPasswordSignIn } from "@/server/auth/signup";

const MESSAGES: Record<string, string> = {
  invalid: "Email hoặc mật khẩu không đúng.",
  totp_required: "Tài khoản đã bật xác thực 2 bước. Nhập mã 6 số từ ứng dụng xác thực.",
  totp_invalid: "Mã xác thực không đúng hoặc đã hết hạn.",
  locked: "Nhập sai quá nhiều lần. Tài khoản tạm khoá 15 phút, bạn thử lại sau nhé.",
  rate_limited: "Có quá nhiều lần đăng nhập từ mạng của bạn. Bạn thử lại sau 15 phút nhé.",
};

export function AdminPasswordForm() {
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [code, setCode] = React.useState("");
  const [needCode, setNeedCode] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const codeRef = React.useRef<HTMLInputElement>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await adminPasswordSignIn({ email, password, code: needCode ? code : "" });
      if (r?.error) {
        if (r.error === "totp_required" || r.error === "totp_invalid") {
          setNeedCode(true);
          setCode("");
          setTimeout(() => codeRef.current?.focus(), 0);
        }
        if (r.error === "invalid" || r.error === "locked" || r.error === "rate_limited") setPassword("");
        setError(r.error);
      }
    });
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      {error ? (
        <p
          role="alert"
          className={`rounded-2xl px-4 py-3 text-sm ${error === "totp_required" ? "bg-muted" : "bg-destructive/10 text-destructive"}`}
        >
          {MESSAGES[error] ?? MESSAGES.invalid}
        </p>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="admin-email">Email</Label>
        <Input
          id="admin-email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="admin@noti.vn"
          readOnly={needCode}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="admin-password">Mật khẩu</Label>
        <Input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          readOnly={needCode}
        />
      </div>
      {needCode ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="admin-code">Mã xác thực 2 bước</Label>
          <Input
            id="admin-code"
            ref={codeRef}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="123456"
            className="font-mono tracking-widest"
          />
        </div>
      ) : null}
      <Button
        type="submit"
        variant="brand"
        size="lg"
        className="h-12 text-base"
        disabled={pending || !email || !password || (needCode && code.replace(/\s/g, "").length !== 6)}
      >
        {pending ? "Đang đăng nhập..." : "Đăng nhập"}
      </Button>
      {needCode ? (
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setNeedCode(false);
            setCode("");
            setPassword("");
            setError(null);
          }}
        >
          Dùng tài khoản khác
        </Button>
      ) : null}
    </form>
  );
}
