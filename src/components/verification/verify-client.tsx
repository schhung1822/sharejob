"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckmarkCircle02Icon, Mail01Icon, SentIcon, SmartPhone01Icon } from "@hugeicons/core-free-icons";
import {
  removeVerifiedPhone,
  sendEmailOtp,
  sendPhoneOtp,
  verifyEmailOtp,
  verifyPhoneOtp,
} from "@/server/verification/actions";
import { ConfirmDialog, toastResult } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";
import type { PhonePurpose } from "@/lib/phone-verify";
import { cn } from "@/lib/utils";
import { safeCall } from "@/lib/safe-call";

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

/** Ô nhập mã OTP + nút xác minh + lỗi tại chỗ + đếm ngược gửi lại. */
function OtpForm({
  id,
  length,
  sentTo,
  resendIn,
  onResend,
  onVerify,
  autoFocus,
  extra,
  primary,
}: {
  id: string;
  length: number;
  sentTo: React.ReactNode;
  resendIn: number;
  onResend: () => Promise<void>;
  /** Trả null khi xác minh thành công, hoặc thông báo lỗi để hiện ngay dưới ô nhập. */
  onVerify: (code: string) => Promise<string | null>;
  /** Chỉ focus ngay sau khi vừa gửi mã (không focus khi mở trang). */
  autoFocus?: boolean;
  extra?: React.ReactNode;
  /** true = nút xác minh là nút chính của trang (trang xác minh tài khoản); trang Kết nối AI có nút chính ở chỗ khác */
  primary?: boolean;
}) {
  const [code, setCode] = React.useState("");
  const [pending, setPending] = React.useState<"verify" | "resend" | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const ready = code.length === length;
  const errorId = `${id}-error`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || pending) return;
    setPending("verify");
    setError(null);
    try {
      const err = await onVerify(code);
      if (err) {
        setError(err);
        setCode("");
      }
    } finally {
      setPending(null);
    }
  };

  const resend = async () => {
    setPending("resend");
    setError(null);
    try {
      await onResend();
    } finally {
      setPending(null);
    }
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
            autoFocus={autoFocus}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="font-mono tracking-[0.3em] sm:max-w-48"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, "").slice(0, length));
              if (error) setError(null);
            }}
          />
          <Button type="submit" variant={primary ? "brand" : "outline"} size="lg" disabled={!ready || pending !== null}>
            {pending === "verify" ? "Đang kiểm tra..." : "Xác minh"}
          </Button>
        </div>
        {error ? (
          <p id={errorId} role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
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
            className="h-auto p-0 max-md:min-h-10"
            disabled={pending !== null}
            onClick={resend}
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
  const [justSent, setJustSent] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [resendIn, setResendIn] = useCountdown(pending?.resendInSec ?? 0);

  if (verified) return <VerifiedRow icon={Mail01Icon} value={masked} />;

  const send = async () => {
    setSending(true);
    const r = await safeCall(() => sendEmailOtp());
    setSending(false);
    if (toastResult(r)) {
      setSent(true);
      setJustSent(true);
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
      autoFocus={justSent}
      onVerify={async (code) => {
        const r = await safeCall(() => verifyEmailOtp({ code }));
        if (!r.ok) return r.error;
        toastResult(r);
        router.refresh();
        return null;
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
  companyName,
  requirePhone,
  purpose = "mcp",
  consentText,
  consentHash,
  onVerified,
  canChange = true,
}: {
  verified: boolean;
  masked: string | null;
  pending: { resendInSec: number; phoneMasked: string } | null;
  suggestedPhone: string | null;
  otpLength: number;
  companyName: string;
  /** true = khoá MCP của bạn cần số này (chỉ để nói đúng hậu quả khi gỡ số) */
  requirePhone: boolean;
  /** "mcp" = trang Kết nối AI (câu đồng ý gốc); "account" = trang xác minh tài khoản (cần consentText + consentHash) */
  purpose?: PhonePurpose;
  consentText?: string;
  consentHash?: string;
  /** Gọi sau khi xác minh thành công (vd đi tiếp bước sau); không có thì chỉ làm mới trang. */
  onVerified?: () => void;
  /** false = chỉ cho gỡ số đã xác minh, không cho đổi sang số khác (vd khi xác minh tài khoản đang đóng). */
  canChange?: boolean;
}) {
  const router = useRouter();
  const [changing, setChanging] = React.useState(false);
  const [phone, setPhone] = React.useState(verified ? "" : (suggestedPhone ?? ""));
  // Số vừa gửi mã thành công (để "Gửi lại mã" gửi đúng số). Sau khi tải lại trang chỉ còn số đã che → null.
  const [lastPhone, setLastPhone] = React.useState<string | null>(null);
  const [consent, setConsent] = React.useState(false);
  const [sentTo, setSentTo] = React.useState<string | null>(pending?.phoneMasked ?? null);
  const [justSent, setJustSent] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [confirmRemove, setConfirmRemove] = React.useState(false);
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  // Vừa nhập đúng mã nhưng trang chưa trả dữ liệu mới: giữ hàng "Đã xác minh" thay vì chớp lại form nhập số trống.
  const [justVerified, setJustVerified] = React.useState(false);
  const [resendIn, setResendIn] = useCountdown(pending?.resendInSec ?? 0);

  // Mã đang chờ nhưng người dùng đã xác minh xong số khác → chỉ hiện khi đang đổi số.
  const showForm = !verified || changing;

  const send = async (target: string) => {
    setSending(true);
    setFieldError(null);
    const r = await safeCall(() => sendPhoneOtp({ phone: target, consent: true, purpose, consentHash }));
    setSending(false);
    if (!r.ok) setFieldError(r.fieldErrors?.phone ?? r.fieldErrors?.consent ?? null);
    if (toastResult(r)) {
      setLastPhone(target);
      setSentTo(r.data.target);
      setJustSent(true);
      setResendIn(r.data.resendInSec);
    }
  };

  const resend = async () => {
    if (lastPhone && consent) return send(lastPhone);
    // Sau khi tải lại trang không còn số gốc → quay về ô nhập số (và ô đồng ý).
    setSentTo(null);
    toast.info("Bạn nhập lại số điện thoại để nhận mã mới.");
  };

  const remove = async () => {
    const r = await safeCall(() => removeVerifiedPhone());
    if (!toastResult(r)) return false;
    setChanging(false);
    setSentTo(null);
    setConsent(false);
    setJustVerified(false);
    router.refresh();
    return true;
  };

  if (justVerified && !verified) {
    return <VerifiedRow icon={SmartPhone01Icon} value="Số điện thoại của bạn" />;
  }

  if (!showForm && masked) {
    return (
      <>
        <VerifiedRow
          icon={SmartPhone01Icon}
          value={masked}
          action={
            <div className="flex flex-wrap gap-1">
              {canChange ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="max-md:h-10"
                  onClick={() => {
                    setChanging(true);
                    setSentTo(null);
                    setJustVerified(false);
                  }}
                >
                  Đổi số
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive max-md:h-10"
                onClick={() => setConfirmRemove(true)}
              >
                Gỡ số đã xác minh
              </Button>
            </div>
          }
        />
        <ConfirmDialog
          open={confirmRemove}
          onOpenChange={setConfirmRemove}
          title="Gỡ số điện thoại đã xác minh?"
          description={
            (requirePhone
              ? "Chúng tôi xoá số này khỏi tài khoản và ghi nhận bạn rút đồng ý. Khoá MCP của bạn sẽ ngừng hoạt động cho tới khi bạn xác minh lại một số điện thoại."
              : canChange
                ? "Chúng tôi xoá số này khỏi tài khoản và ghi nhận bạn rút đồng ý. Bạn có thể xác minh lại bất cứ lúc nào."
                : "Chúng tôi xoá số này khỏi tài khoản và ghi nhận bạn rút đồng ý. Xác minh số điện thoại đang đóng nên bạn chưa xác minh lại ngay được; khi mở lại, bạn làm ở trang này.") +
            " Số trong Hồ sơ CV của bạn không bị xoá. Nhật ký mã đã gửi tự xoá sau 7 ngày."
          }
          confirmLabel="Gỡ số"
          onConfirm={remove}
        />
      </>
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
        onResend={resend}
        autoFocus={justSent}
        onVerify={async (code) => {
          const r = await safeCall(() => verifyPhoneOtp({ code }));
          if (!r.ok) return r.error;
          toastResult(r);
          setJustVerified(true);
          setChanging(false);
          setSentTo(null);
          setPhone("");
          if (onVerified) onVerified();
          else router.refresh();
          return null;
        }}
        primary={purpose === "account"}
        extra={
          <Button type="button" variant="link" className="h-auto p-0 max-md:min-h-10" onClick={() => setSentTo(null)}>
            Đổi số khác
          </Button>
        }
      />
    );
  }

  const canSend = !sending && Boolean(phone.trim()) && consent && resendIn <= 0;

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (canSend) void send(phone);
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="verify-phone">Số điện thoại dùng Zalo</Label>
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
          onChange={(e) => {
            setPhone(e.target.value.slice(0, 20));
            if (fieldError) setFieldError(null);
          }}
        />
        <p
          id="verify-phone-hint"
          role={fieldError ? "alert" : undefined}
          className={cn("text-xs", fieldError ? "text-destructive" : "text-muted-foreground")}
        >
          {fieldError ?? (
            <>
              {suggestedPhone && phone === suggestedPhone && !verified ? "Đã điền sẵn số trong hồ sơ của bạn. " : ""}
              Số cần đã đăng ký Zalo. Mỗi số chỉ xác minh cho 1 tài khoản.
            </>
          )}
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border p-3">
        <Checkbox
          id="phone-consent"
          checked={consent}
          onCheckedChange={(v) => setConsent(v === true)}
          className="mt-0.5"
        />
        <Label htmlFor="phone-consent" className="block text-sm leading-relaxed font-normal">
          {purpose === "account" ? (
            <>
              {consentText}{" "}
              <Link
                href="/bao-mat"
                target="_blank"
                className="font-semibold text-primary underline-offset-2 hover:underline"
              >
                Xem Chính sách bảo mật
              </Link>{" "}
              (mục 2, 3, 5, 7, 8).
            </>
          ) : (
            <>
              Tôi đồng ý để {companyName} xử lý số điện thoại này nhằm xác minh tài khoản và bảo đảm mỗi số chỉ dùng cho
              một tài khoản Kết nối AI. Mã xác minh được gửi qua Zalo (Công ty Cổ phần VNG). Số này không hiện trên CV,
              không gửi cho AI và không dùng để gửi tin quảng cáo. Xem{" "}
              <Link href="/bao-mat" target="_blank" className="font-semibold text-primary">
                Chính sách bảo mật
              </Link>{" "}
              (mục 3, 4).
            </>
          )}
        </Label>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" variant={purpose === "account" ? "brand" : "outline"} size="lg" disabled={!canSend}>
          <Icon icon={SentIcon} />
          {sending ? "Đang gửi..." : resendIn > 0 ? `Gửi lại sau ${formatNumber(resendIn)} giây` : "Gửi mã qua Zalo"}
        </Button>
        {changing ? (
          <Button type="button" variant="ghost" size="lg" onClick={() => setChanging(false)}>
            Huỷ
          </Button>
        ) : null}
      </div>
    </form>
  );
}
