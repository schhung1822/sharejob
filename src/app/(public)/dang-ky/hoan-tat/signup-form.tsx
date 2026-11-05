"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { completeSignup } from "@/server/auth/signup";
import { firePixels } from "@/components/tracking/track";

function CheckRow({
  id,
  checked,
  onChange,
  required,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-3 rounded-2xl border bg-card p-4 text-sm leading-relaxed has-[[data-state=checked]]:border-primary/40"
    >
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} className="mt-0.5" />
      <span>
        <span className={required ? "font-semibold text-primary" : "font-semibold text-muted-foreground"}>
          {required ? "Bắt buộc · " : "Tuỳ chọn · "}
        </span>
        {children}
      </span>
    </label>
  );
}

export function SignupForm({ termsVersion, privacyVersion }: { termsVersion: string; privacyVersion: string }) {
  const router = useRouter();
  const [terms, setTerms] = React.useState(false);
  const [age, setAge] = React.useState(false);
  const [mEmail, setMEmail] = React.useState(false);
  const [mZns, setMZns] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const ready = terms && age;

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ready) return;
        setPending(true);
        const r = await completeSignup({
          acceptTerms: terms,
          confirmAge: age,
          marketingEmail: mEmail,
          marketingZns: mZns,
        });
        if (r.ok) {
          firePixels("sign_up", r.data.eventId);
          toast.success("Tạo tài khoản thành công.");
          router.replace(r.data.redirectTo);
          router.refresh();
        } else {
          toast.error(r.error);
          setPending(false);
        }
      }}
    >
      <CheckRow id="terms" checked={terms} onChange={setTerms} required>
        Tôi đã đọc và đồng ý với{" "}
        <Link
          href="/dieu-khoan"
          target="_blank"
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Điều khoản dịch vụ
        </Link>{" "}
        và{" "}
        <Link href="/bao-mat" target="_blank" className="font-semibold text-primary underline-offset-4 hover:underline">
          Chính sách bảo mật
        </Link>
        , bao gồm việc xử lý dữ liệu hồ sơ của tôi để tạo CV.
      </CheckRow>
      <CheckRow id="age" checked={age} onChange={setAge} required>
        Tôi xác nhận tôi từ đủ 16 tuổi.
      </CheckRow>
      <CheckRow id="m-email" checked={mEmail} onChange={setMEmail}>
        Tôi đồng ý nhận <strong>email</strong> về cơ hội việc làm, mẹo viết CV và tính năng mới. Tôi có thể huỷ bất cứ
        lúc nào.
      </CheckRow>
      <CheckRow id="m-zns" checked={mZns} onChange={setMZns}>
        Tôi đồng ý nhận <strong>tin nhắn Zalo (ZNS)</strong> về cơ hội việc làm và tính năng mới. Tôi có thể huỷ bất cứ
        lúc nào.
      </CheckRow>
      <Button type="submit" variant="brand" size="lg" className="mt-2 h-12 text-base" disabled={!ready || pending}>
        {pending ? "Đang tạo tài khoản..." : "Tạo tài khoản"}
      </Button>
      {!ready ? <p className="text-center text-xs text-muted-foreground">Tích 2 ô bắt buộc để tiếp tục.</p> : null}
      <Button type="button" variant="ghost" size="lg" onClick={() => signOut({ callbackUrl: "/" })} disabled={pending}>
        Huỷ
      </Button>
      <p className="text-center text-xs leading-relaxed text-muted-foreground">
        Chúng tôi lưu thời điểm và phiên bản văn bản bạn đồng ý (Điều khoản v{termsVersion} · Bảo mật v{privacyVersion})
        làm bằng chứng theo Nghị định 356/2025/NĐ-CP.
      </p>
    </form>
  );
}
