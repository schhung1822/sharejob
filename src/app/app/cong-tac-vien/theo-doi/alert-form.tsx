"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/app/admin/_components/client";
import { ConfirmDialog } from "@/components/dialogs";
import { CHIP, CHIP_OFF, CHIP_ON, ChipGroup, type ChipOption } from "@/components/chip-group";
import { CheckRow } from "@/components/form-fields";
import { NativeSelect } from "@/components/jobs/native-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { formatNumber } from "@/lib/format";
import { COMMISSION_STEPS, SALARY_STEPS } from "@/lib/headhunt-filter";
import {
  ALERT_CHANNELS,
  ALERT_MAX_FIELDS,
  ALERT_MAX_PROVINCES,
  type AlertEmailState,
  type JobAlertCriteria,
} from "@/lib/job-alert";
import { cn } from "@/lib/utils";
import {
  deleteJobAlertAction,
  saveJobAlertAction,
  stopJobAlertEmailAction,
} from "@/server/collaborator/job-alert-actions";

type Option = ChipOption;

/** Nút đang chờ máy chủ: vẫn giữ được focus (không dùng `disabled`) nhưng nhìn và bấm như nút khoá */
const BUSY = "aria-disabled:cursor-not-allowed aria-disabled:opacity-50";
/** Nút xoá: giữ màu đỏ cả khi rê chuột (variant mặc định đổi về màu chữ thường) */
const DANGER = "text-destructive hover:text-destructive";

const ALERT_PATH = "/app/cong-tac-vien/theo-doi";

/** Dòng nói rõ tình trạng email báo việc, đặt ngay dưới ô đồng ý. */
const EMAIL_NOTE: Record<AlertEmailState, string> = {
  off: "Không tích thì bạn vẫn xem được việc khớp ngay trên trang này.",
  on: "Đang bật. Bỏ tích rồi lưu, hoặc bấm Tắt email, để ngừng nhận.",
  paused: "Bạn đã bật, nhưng sharejob.vn đang tạm ngừng gửi email báo việc. Bạn vẫn tắt được.",
  reconsent:
    "Nội dung đồng ý đã thay đổi nên email báo việc đang tạm ngừng. Bạn đọc lại câu trên, tích rồi lưu để nhận tiếp; để trống rồi lưu là tắt.",
  optout:
    "Email báo việc đang tạm ngừng vì bạn đã huỷ nhận email từ sharejob.vn sau khi bật mục này. Bạn tích lại rồi lưu để nhận tiếp; để trống rồi lưu là tắt.",
  blocked:
    "Email báo việc đang ngừng vì email đăng nhập của bạn nằm trong danh sách không liên hệ (ví dụ bạn đã yêu cầu không liên hệ lại). Lưu tiêu chí lúc này sẽ tắt mục email. Bạn liên hệ hỗ trợ nếu muốn nhận lại.",
};

/**
 * Form tiêu chí theo dõi việc. Ô "nhận email" chính là ô đồng ý: nhãn của ô là nguyên văn câu đồng ý do máy chủ dựng, form
 * gửi kèm mã băm của câu đó; không tích sẵn khi người dùng chưa từng bật, và cũng không tích sẵn khi lần đồng ý cũ không
 * còn dùng được (câu đã đổi, hoặc người dùng đã huỷ nhận email sau đó).
 */
export function JobAlertForm({
  initial,
  exists,
  emailState,
  emailOpen,
  prefilled,
  fields,
  provinces,
  headhuntOpen,
  consent,
}: {
  initial: JobAlertCriteria;
  /** Đã có tiêu chí lưu trong tài khoản */
  exists: boolean;
  emailState: AlertEmailState;
  /** Phần email báo việc đang mở (đóng thì không nhận đồng ý mới) */
  emailOpen: boolean;
  /** Form đang điền sẵn theo bộ lọc trên URL: lưu xong thì bỏ tham số để trang hiện đúng tiêu chí đã lưu */
  prefilled: boolean;
  fields: readonly Option[];
  provinces: readonly Option[];
  headhuntOpen: boolean;
  consent: { text: string; hash: string };
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [value, setValue] = React.useState({
    ...initial,
    fields: [...initial.fields],
    provinces: [...initial.provinces],
  });
  const [email, setEmail] = React.useState(emailState === "on" || emailState === "paused");
  const [error, setError] = React.useState("");
  const [confirm, setConfirm] = React.useState(false);
  const set = (patch: Partial<typeof value>) => {
    setValue((v) => ({ ...v, ...patch }));
    setError("");
  };
  /** Email đang được ghi nhận là bật trong tài khoản (kể cả khi đang tạm ngừng): còn nút Tắt email */
  const emailStored = emailState !== "off";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    if (!(value.headhunt && headhuntOpen) && !value.affiliate) {
      setError("Bạn chọn ít nhất một kênh.");
      document.getElementById("alert-channel-affiliate")?.focus();
      return;
    }
    const r = await run(
      () =>
        saveJobAlertAction({
          fields: value.fields,
          provinces: value.provinces,
          minCommission: value.minCommission,
          minSalary: value.minSalary,
          headhunt: value.headhunt && headhuntOpen,
          affiliate: value.affiliate,
          email,
          consentHash: email ? consent.hash : undefined,
        }),
      { refresh: !prefilled },
    );
    if (!r.ok) return;
    if (prefilled) router.replace(ALERT_PATH);
    // Danh sách việc khớp nằm phía trên form: đưa focus tới đó để người dùng thấy kết quả vừa lưu
    window.setTimeout(() => document.getElementById("alert-jobs")?.focus(), 400);
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <div role="group" aria-labelledby="alert-channel-legend" className="flex min-w-0 flex-col gap-2">
        <span id="alert-channel-legend" className="text-sm font-semibold">
          Kênh
        </span>
        <ul className="flex flex-wrap gap-2">
          {ALERT_CHANNELS.map((ch) => {
            const off = ch.key === "headhunt" && !headhuntOpen;
            const checked = value[ch.key] && !off;
            return (
              <li key={ch.key} className="max-w-full">
                <label
                  htmlFor={`alert-channel-${ch.key}`}
                  className={cn(
                    CHIP,
                    off ? CHIP_OFF : "cursor-pointer",
                    checked ? CHIP_ON : !off && "hover:bg-muted/60",
                  )}
                >
                  <Checkbox
                    id={`alert-channel-${ch.key}`}
                    checked={checked}
                    disabled={off}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? "alert-channel-error" : undefined}
                    onCheckedChange={(v) => set({ [ch.key]: v === true })}
                  />
                  <span className="min-w-0 break-words">
                    {ch.label}
                    <span className="text-muted-foreground"> · {off ? "kênh đang tạm đóng" : ch.hint}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {error ? (
          <p id="alert-channel-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>

      <ChipGroup
        id="alert-field"
        legend="Ngành"
        hint="Để trống là mọi ngành."
        options={fields}
        value={value.fields}
        max={ALERT_MAX_FIELDS}
        onChange={(next) => set({ fields: next })}
      />
      <ChipGroup
        id="alert-province"
        legend="Nơi làm việc"
        hint="Để trống là mọi nơi. Tin tuyển toàn quốc luôn khớp."
        options={provinces}
        value={value.provinces}
        max={ALERT_MAX_PROVINCES}
        onChange={(next) => set({ provinces: next })}
        scroll
      />

      <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5 text-sm">
          <label htmlFor="alert-commission" className="font-semibold">
            Hoa hồng dự kiến
          </label>
          <NativeSelect
            id="alert-commission"
            aria-describedby="alert-commission-hint"
            value={value.minCommission || ""}
            onChange={(e) => set({ minCommission: Number(e.target.value) })}
          >
            <option value="">Mọi mức</option>
            {COMMISSION_STEPS.map((v) => (
              <option key={v} value={v}>
                Từ {formatNumber(v)} triệu
              </option>
            ))}
          </NativeSelect>
          <span id="alert-commission-hint" className="text-muted-foreground">
            Tính theo hạng hiện tại của bạn.
          </span>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 text-sm">
          <label htmlFor="alert-salary" className="font-semibold">
            Lương của việc
          </label>
          <NativeSelect
            id="alert-salary"
            aria-describedby="alert-salary-hint"
            value={value.minSalary || ""}
            onChange={(e) => set({ minSalary: Number(e.target.value) })}
          >
            <option value="">Mọi mức</option>
            {SALARY_STEPS.map((v) => (
              <option key={v} value={v}>
                Từ {formatNumber(v)} triệu/tháng
              </option>
            ))}
          </NativeSelect>
          <span id="alert-salary-hint" className="text-muted-foreground">
            Tin lương thoả thuận không khớp khi bạn đặt mức.
          </span>
        </div>
      </div>

      {emailOpen || emailStored ? (
        <div
          role="group"
          aria-labelledby="alert-email-legend"
          className="flex min-w-0 flex-col gap-2 rounded-xl border p-4"
        >
          <span id="alert-email-legend" className="text-sm font-semibold">
            Email báo việc mới (không bắt buộc)
          </span>
          {emailOpen && emailState !== "blocked" ? (
            <CheckRow id="alert-email" checked={email} onChange={setEmail}>
              {consent.text}
            </CheckRow>
          ) : null}
          <p className="text-sm text-muted-foreground">
            {emailOpen ? EMAIL_NOTE[emailState] : EMAIL_NOTE.paused}
            {emailOpen && emailState !== "blocked" ? " Email gửi khoảng 9 giờ sáng, chỉ khi có việc mới." : ""}
          </p>
          {emailStored ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className={cn("self-start", BUSY)}
              aria-disabled={pending || undefined}
              onClick={async () => {
                if (pending) return;
                // Chỉ tắt email: các lựa chọn đang sửa dở trong form được giữ nguyên
                const r = await run(() => stopJobAlertEmailAction());
                if (r.ok) setEmail(false);
              }}
            >
              {pending ? "Đang xử lý..." : "Tắt email"}
            </Button>
          ) : null}
        </div>
      ) : (
        <p role="note" className="rounded-xl border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          Email báo việc mới chưa mở. Bạn xem việc khớp ngay trên trang này.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="outline" size="lg" className={BUSY} aria-disabled={pending || undefined}>
          {pending ? "Đang lưu..." : exists ? "Lưu thay đổi" : "Lưu tiêu chí"}
        </Button>
        {exists ? (
          <Button type="button" variant="ghost" size="lg" className={DANGER} onClick={() => setConfirm(true)}>
            Xoá tiêu chí
          </Button>
        ) : null}
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Xoá tiêu chí theo dõi?"
        description="Tiêu chí bị xoá và email báo việc (nếu đang bật) dừng ngay. Việc bạn đã lưu không bị ảnh hưởng."
        confirmLabel="Xoá tiêu chí"
        onConfirm={async () => {
          const r = await run(() => deleteJobAlertAction(), { refresh: false });
          if (!r.ok) return false;
          if (prefilled) router.replace(ALERT_PATH);
          else router.refresh();
          window.setTimeout(() => document.getElementById("tieu-chi")?.focus(), 400);
        }}
      />
    </form>
  );
}

/** Tắt email báo việc bằng một nút (trang Thông báo, và khi tính năng đang đóng). Rút đồng ý luôn làm được. */
export function StopAlertEmailButton({ className }: { className?: string }) {
  const { pending, run } = useAction();
  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className={cn(BUSY, className)}
      aria-disabled={pending || undefined}
      onClick={() => {
        if (!pending) void run(() => stopJobAlertEmailAction());
      }}
    >
      {pending ? "Đang xử lý..." : "Tắt email báo việc"}
    </Button>
  );
}

/** Khi tính năng đang đóng: người dùng vẫn tắt email và xoá tiêu chí được (rút đồng ý luôn làm được). */
export function ClosedAlertActions({ emailOn }: { emailOn: boolean }) {
  const { pending, run } = useAction();
  const [confirm, setConfirm] = React.useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      {emailOn ? <StopAlertEmailButton /> : null}
      <Button
        type="button"
        variant="outline"
        size="lg"
        className={cn(DANGER, BUSY)}
        aria-disabled={pending || undefined}
        onClick={() => {
          if (!pending) setConfirm(true);
        }}
      >
        Xoá tiêu chí
      </Button>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Xoá tiêu chí theo dõi?"
        description="Tiêu chí bị xoá và email báo việc (nếu đang bật) dừng ngay. Bạn chỉ đặt lại được khi tính năng mở lại."
        confirmLabel="Xoá tiêu chí"
        onConfirm={async () => {
          const r = await run(() => deleteJobAlertAction());
          if (!r.ok) return false;
        }}
      />
    </div>
  );
}
