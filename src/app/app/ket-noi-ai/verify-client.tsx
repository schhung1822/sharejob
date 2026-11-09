"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckmarkCircle02Icon, Mail01Icon, SentIcon, SmartPhone01Icon } from "@hugeicons/core-free-icons";
import { sendEmailOtp, sendPhoneOtp, verifyEmailOtp, verifyPhoneOtp } from "@/server/verification/actions";
import { toastResult } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";

/* ---------------- tiện ích ---------------- */

function useCountdown(initial: number) {
  const [left, setLeft] = React.useState(initial);
  React.useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [left]);
  return [left, setLeft] as const;
}

function VerifiedRow({ icon, value, action }: { icon: typeof Mail01Icon; value: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-success/5 px-4 py-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-success/15 text-success-foreground">
        <Icon icon={icon} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-mono text-sm font-medium">{value}</span>
        <span className="flex items-center gap-1 text-xs text-success-foreground">
          <Icon icon={CheckmarkCircle02Icon} size={12} /> Đã xác minh
        </span>
      </span>
      {action}
    </div>
  );
}

/** Ô nhập mã OTP + nút xác minh + đếm ngược gửi lại. */
function OtpForm({
  id,
  length,
  sentTo,
  resendIn,
  onResend,
  onVerify,
  extra,
}: {
  id: string;
  length: number;
  sentTo: React.ReactNode;
  resendIn: number;
  onResend: () => Promise<void>;
  onVerify: (code: string) => Promise<boolean>;
  extra?: React.ReactNode;
}) {
  const [code, setCode] = React.useState("");
  const [pending, setPending] = React.useState<"verify" | "resend" | null>(null);
  const ready = code.length === length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || pending) return;
    setPending("verify");
    const ok = await onVerify(code);
    setPending(null);
    if (!ok) setCode("");
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      <p className="text-sm text-muted-foreground">{sentTo}</p>
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>Mã xác minh</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id={id}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder={"0".repeat(length)}
            maxLength={length}
            autoFocus
            className="font-mono tracking-[0.3em] sm:max-w-48"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, length))}
          />
          <Button type="submit" variant="outline" size="lg" disabled={!ready || pending !== null}>
            {pending === "verify" ? "Đang kiểm tra..." : "Xác minh"}
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {resendIn > 0 ? (
          <span className="text-muted-foreground">
            Gửi lại mã sau <span className="font-mono tabular">{formatNumber(resendIn)}</span> giây
          </span>
        ) : (
          <Button
            type="button"
            variant="link"
            className="h-auto p-0"
            disabled={pending !== null}
            onClick={async () => {
              setPending("resend");
              await onResend();
              setPending(null);
            }}
          >
            {pending === "resend" ? "Đang gửi..." : "Gửi lại mã"}
          </Button>
        )}
        {extra}
      </div>
    </form>
  );
}

/* ---------------- Bước 1: Email ---------------- */

export function EmailStep({
  verified,
  masked,
  pending,
  otpLength,
}: {
  verified: boolean;
  masked: string;
  pending: { resendInSec: number } | null;
  otpLength: number;
}) {
  const router = useRouter();
  const [sent, setSent] = React.useState(Boolean(pending));
  const [sending, setSending] = React.useState(false);
  const [resendIn, setResendIn] = useCountdown(pending?.resendInSec ?? 0);

  if (verified) return <VerifiedRow icon={Mail01Icon} value={masked} />;

  const send = async () => {
    setSending(true);
    const r = await sendEmailOtp();
    setSending(false);
    if (toastResult(r)) {
      setSent(true);
      setResendIn(r.data.resendInSec);
    }
  };

  if (!sent) {
    return (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="flex min-w-0 flex-1 items-center gap-2 text-sm">
          <Icon icon={Mail01Icon} className="text-muted-foreground" />
          <span className="truncate font-mono">{masked}</span>
        </p>
        <Button variant="outline" size="lg" onClick={send} disabled={sending}>
          <Icon icon={SentIcon} /> {sending ? "Đang gửi..." : "Gửi mã"}
        </Button>
      </div>
    );
  }

  return (
    <OtpForm
      id="email-otp"
      length={otpLength}
      sentTo={
        <>
          Chúng tôi đã gửi mã {otpLength} số tới <span className="font-mono text-foreground">{masked}</span>. Bạn kiểm
          tra cả thư mục Spam nhé.
        </>
      }
      resendIn={resendIn}
      onResend={send}
      onVerify={async (code) => {
        const r = await verifyEmailOtp({ code });
        if (!toastResult(r)) return false;
        router.refresh();
        return true;
      }}
    />
  );
}

/* ---------------- Bước 2: Số điện thoại ---------------- */

export function PhoneStep({
  verified,
  masked,
  pending,
  suggestedPhone,
  otpLength,
}: {
  verified: boolean;
  masked: string | null;
  pending: { resendInSec: number; phoneMasked: string } | null;
  suggestedPhone: string | null;
  otpLength: number;
}) {
  const router = useRouter();
  const [changing, setChanging] = React.useState(false);
  const [phone, setPhone] = React.useState(verified ? "" : (suggestedPhone ?? ""));
  const [sentTo, setSentTo] = React.useState<string | null>(pending?.phoneMasked ?? null);
  const [sending, setSending] = React.useState(false);
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [resendIn, setResendIn] = useCountdown(pending?.resendInSec ?? 0);

  // Mã đang chờ nhưng người dùng đã xác minh xong số khác → chỉ hiện khi đang đổi số.
  const showForm = !verified || changing;

  const send = async () => {
    setSending(true);
    setFieldError(null);
    const r = await sendPhoneOtp({ phone });
    setSending(false);
    if (!r.ok) setFieldError(r.fieldErrors?.phone ?? null);
    if (toastResult(r)) {
      setSentTo(r.data.target);
      setResendIn(r.data.resendInSec);
    }
  };

  if (!showForm && masked) {
    return (
      <VerifiedRow
        icon={SmartPhone01Icon}
        value={masked}
        action={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setChanging(true);
              setSentTo(null);
            }}
          >
            Đổi số
          </Button>
        }
      />
    );
  }

  if (sentTo) {
    return (
      <OtpForm
        id="phone-otp"
        length={otpLength}
        sentTo={
          <>
            Chúng tôi đã gửi mã {otpLength} số qua Zalo tới <span className="font-mono text-foreground">{sentTo}</span>.
          </>
        }
        resendIn={resendIn}
        onResend={send}
        onVerify={async (code) => {
          const r = await verifyPhoneOtp({ code });
          if (!toastResult(r)) return false;
          setChanging(false);
          setSentTo(null);
          setPhone("");
          router.refresh();
          return true;
        }}
        extra={
          <Button type="button" variant="link" className="h-auto p-0" onClick={() => setSentTo(null)}>
            Đổi số khác
          </Button>
        }
      />
    );
  }

  return (
    <form
      className="flex flex-col gap-2"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!sending && phone.trim()) void send();
      }}
    >
      <Label htmlFor="verify-phone">Số điện thoại dùng Zalo</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="verify-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="0901234567"
          className="font-mono sm:max-w-56"
          aria-invalid={fieldError ? true : undefined}
          aria-describedby="verify-phone-hint"
          value={phone}
          onChange={(e) => setPhone(e.target.value.slice(0, 20))}
        />
        <Button type="submit" variant="outline" size="lg" disabled={sending || !phone.trim() || resendIn > 0}>
          <Icon icon={SentIcon} />
          {sending ? "Đang gửi..." : resendIn > 0 ? `Gửi lại sau ${formatNumber(resendIn)} giây` : "Gửi mã qua Zalo"}
        </Button>
        {changing ? (
          <Button type="button" variant="ghost" size="lg" onClick={() => setChanging(false)}>
            Huỷ
          </Button>
        ) : null}
      </div>
      {fieldError ? (
        <p className="text-xs text-destructive">{fieldError}</p>
      ) : (
        <p id="verify-phone-hint" className="text-xs text-muted-foreground">
          {suggestedPhone && phone === suggestedPhone && !verified ? "Đã điền sẵn số trong hồ sơ của bạn. " : ""}
          Mã gửi qua Zalo nên số cần đã đăng ký Zalo. Mỗi số chỉ xác minh cho 1 tài khoản.
        </p>
      )}
    </form>
  );
}
