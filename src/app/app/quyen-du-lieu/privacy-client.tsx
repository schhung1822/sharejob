"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { ConfirmDialog, toastResult } from "@/components/dialogs";
import type { AccountRole } from "@/lib/account-role";
import { setPartnerConsentAction } from "@/server/partners/consent-actions";
import { deleteMySurveysAction } from "@/server/survey/actions";
import {
  deleteMyAccount,
  setJobInterestTracking,
  submitDataRequest,
  withdrawMarketing,
} from "@/server/privacy/actions";

/** Lỗi mạng khi gọi server action (không để promise bị từ chối không xử lý). */
const NET_ERROR = { ok: false as const, error: "Không kết nối được máy chủ. Bạn thử lại nhé.", fieldErrors: undefined };

export function PrivacyActions({ marketingEmail, marketingZns }: { marketingEmail: boolean; marketingZns: boolean }) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const withdraw = async (channel: "EMAIL" | "ZNS" | "ALL") => {
    setPending(true);
    const r = await withdrawMarketing({ channel }).catch(() => NET_ERROR);
    setPending(false);
    if (toastResult(r)) router.refresh();
  };
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
        <span>
          Email giới thiệu: <strong>{marketingEmail ? "Đang nhận" : "Không nhận"}</strong>
        </span>
        {marketingEmail ? (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => withdraw("EMAIL")}>
            Rút đồng ý
          </Button>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
        <span>
          Tin Zalo (ZNS): <strong>{marketingZns ? "Đang nhận" : "Không nhận"}</strong>
        </span>
        {marketingZns ? (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => withdraw("ZNS")}>
            Rút đồng ý
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Muốn đăng ký lại hoặc chỉnh chi tiết? Vào{" "}
        <Link href="/app/thong-bao" className="font-medium text-primary">
          Thông báo
        </Link>
        .
      </p>
    </div>
  );
}

/** Nút "Xoá và ngừng ghi nhận" / "Bật lại" cho nhu cầu tìm việc (từ Kết nối AI). */
export function InterestTracking({ stopped, count }: { stopped: boolean; count: number }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const set = async (enabled: boolean) => {
    setPending(true);
    const r = await setJobInterestTracking({ enabled }).catch(() => NET_ERROR);
    setPending(false);
    if (toastResult(r)) router.refresh();
    return r.ok;
  };
  if (stopped)
    return (
      <Button size="sm" variant="outline" disabled={pending} onClick={() => void set(true)}>
        Bật lại
      </Button>
    );
  return (
    <>
      <Button size="sm" variant="outline" disabled={pending} onClick={() => setOpen(true)}>
        Xoá và ngừng ghi nhận
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Xoá và ngừng ghi nhận nhu cầu tìm việc?"
        description={`Xoá ${count} mục ngành, vị trí, công ty, khu vực, cấp bậc đã ghi nhận từ Kết nối AI và ngừng ghi nhận từ nay. Kết nối AI vẫn dùng bình thường. Bạn bật lại lúc nào cũng được.`}
        confirmLabel="Xoá và ngừng ghi nhận"
        onConfirm={() => set(false)}
      />
    </>
  );
}

/** Đồng ý hoặc rút đồng ý được tính vào số liệu gửi đối tác. Ô đồng ý không tích sẵn. */
export function PartnerConsent({ agreed, offer }: { agreed: boolean; offer: { text: string; hash: string } | null }) {
  const router = useRouter();
  const [ticked, setTicked] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const set = async (agree: boolean) => {
    setPending(true);
    const r = await setPartnerConsentAction({ agree, hash: agree ? offer?.hash : undefined }).catch(() => NET_ERROR);
    setPending(false);
    setTicked(false);
    if (toastResult(r)) router.refresh();
  };
  if (agreed)
    return (
      <Button size="sm" variant="outline" className="max-md:h-10" disabled={pending} onClick={() => void set(false)}>
        Rút đồng ý
      </Button>
    );
  if (!offer) return null;
  return (
    <div className="flex w-full flex-col items-start gap-2">
      <Label htmlFor="doi-tac-dong-y" className="items-start gap-2.5 text-sm leading-relaxed font-normal">
        <Checkbox
          id="doi-tac-dong-y"
          className="mt-0.5"
          checked={ticked}
          onCheckedChange={(v) => setTicked(v === true)}
        />
        <span>{offer.text}</span>
      </Label>
      <Button
        size="sm"
        variant="outline"
        className="max-md:h-10"
        disabled={!ticked || pending}
        onClick={() => void set(true)}
      >
        Lưu lựa chọn
      </Button>
    </div>
  );
}

/** Nút xoá mọi câu trả lời khảo sát (rút đồng ý lưu và dùng câu trả lời). */
export function DeleteSurveys({ role, label }: { role: AccountRole; label: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const run = async () => {
    setPending(true);
    const r = await deleteMySurveysAction({ role }).catch(() => NET_ERROR);
    setPending(false);
    if (toastResult(r, "Đã xoá câu trả lời khảo sát.")) router.refresh();
    return r.ok;
  };
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        aria-label={`Xoá câu trả lời khảo sát ${label}`}
        onClick={() => setOpen(true)}
      >
        Xoá câu trả lời
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Xoá câu trả lời khảo sát?"
        description={`Xoá câu trả lời khảo sát vai trò ${label} và ghi nhận việc bạn rút đồng ý. Khảo sát của vai trò khác và các dữ liệu khác của tài khoản không đổi.`}
        confirmLabel="Xoá câu trả lời"
        onConfirm={run}
      />
    </>
  );
}

const TYPES = [
  { id: "RECTIFY", label: "Chỉnh sửa dữ liệu", hint: "Phần lớn thông tin bạn có thể tự sửa tại Hồ sơ." },
  {
    id: "ACCESS",
    label: "Hỏi về dữ liệu đang được xử lý",
    hint: "Bạn cũng có thể tải toàn bộ dữ liệu bằng nút ở đầu trang.",
  },
  { id: "RESTRICT", label: "Hạn chế xử lý", hint: "Tạm dừng một hoạt động xử lý cụ thể." },
  { id: "OBJECT", label: "Phản đối xử lý", hint: "Phản đối một mục đích xử lý dữ liệu." },
  {
    id: "WITHDRAW",
    label: "Rút lại đồng ý khác",
    hint: "Rút đồng ý xử lý dữ liệu hồ sơ - chúng tôi sẽ không tạo CV được nữa.",
  },
] as const;

export function RequestForm() {
  const router = useRouter();
  const [type, setType] = React.useState<(typeof TYPES)[number]["id"]>("RECTIFY");
  const [details, setDetails] = React.useState("");
  const [err, setErr] = React.useState<string>();
  const [pending, setPending] = React.useState(false);
  const hint = TYPES.find((t) => t.id === type)?.hint;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setPending(true);
        const r = await submitDataRequest({ type, details }).catch(() => NET_ERROR);
        setPending(false);
        if (toastResult(r)) {
          setDetails("");
          setErr(undefined);
          router.refresh();
        } else setErr(r.fieldErrors?.details);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="dsr-type">Loại yêu cầu</Label>
        <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
          <SelectTrigger id="dsr-type" className="h-10 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TYPES.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="dsr-details">Mô tả yêu cầu</Label>
        <Textarea
          id="dsr-details"
          rows={4}
          maxLength={2000}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          aria-invalid={err ? true : undefined}
        />
        {err ? (
          <p className="text-xs text-destructive">{err}</p>
        ) : (
          <p className="text-xs text-muted-foreground">Không ghi số CCCD hay thông tin nhạy cảm vào đây.</p>
        )}
      </div>
      <Button
        type="submit"
        variant="outline"
        size="lg"
        className="self-start"
        disabled={pending || details.trim().length < 10}
      >
        Gửi yêu cầu
      </Button>
    </form>
  );
}

export function DeleteAccount() {
  const [open, setOpen] = React.useState(false);
  const [dnc, setDnc] = React.useState(false);
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-destructive/30 bg-card p-5 md:p-6">
      <h2 className="font-semibold text-destructive">Xoá tài khoản</h2>
      <p className="text-sm text-muted-foreground">
        Toàn bộ hồ sơ, CV và JD bị xoá vĩnh viễn ngay, không khôi phục được. Bản sao lưu tự hết hạn theo chu kỳ trong
        Chính sách bảo mật. Bằng chứng đồng ý được giữ ở dạng đã tách danh tính theo quy định. Bạn nên tải dữ liệu về
        trước.
      </p>
      <Button variant="destructive" size="lg" className="self-start" onClick={() => setOpen(true)}>
        <Icon icon={Delete02Icon} /> Xoá tài khoản
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Xoá tài khoản vĩnh viễn?"
        description="Bạn sẽ bị đăng xuất và dữ liệu bị xoá ngay. Bạn có thể đăng ký lại sau bằng cùng email."
        confirmLabel="Xoá tài khoản"
        confirmText="XOA TAI KHOAN"
        onConfirm={async () => {
          const r = await deleteMyAccount({ confirm: "XOA TAI KHOAN", doNotContact: dnc });
          if (!r.ok) {
            toast.error(r.error);
            return false;
          }
          toast.success(r.message ?? "Đã xoá tài khoản.");
          window.location.assign(r.data.redirectTo);
          return true;
        }}
      >
        <label htmlFor="dnc" className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm">
          <Checkbox id="dnc" checked={dnc} onCheckedChange={(v) => setDnc(v === true)} className="mt-0.5" />
          <span>Không liên hệ lại tôi qua email và số điện thoại này (kể cả khi tôi đăng ký lại sau này).</span>
        </label>
      </ConfirmDialog>
    </section>
  );
}
