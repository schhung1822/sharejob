"use client";

import * as React from "react";
import Link from "next/link";
import { useAction } from "@/app/admin/_components/client";
import { CHIP, CHIP_ON, ChipGroup, type ChipOption } from "@/components/chip-group";
import { ConfirmDialog } from "@/components/dialogs";
import { CheckRow } from "@/components/form-fields";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { formatNumber } from "@/lib/format";
import { POOL_MAX_FIELDS, POOL_MAX_PROVINCES, SEEKING_OPTIONS, type SeekingKey } from "@/lib/talent-pool";
import { cn } from "@/lib/utils";
import { leaveTalentPoolAction, saveTalentPoolAction } from "@/server/talentpool/actions";

/** Nút đang chờ máy chủ: vẫn giữ được focus (không dùng `disabled`) nhưng nhìn và bấm như nút khoá */
const BUSY = "aria-disabled:cursor-not-allowed aria-disabled:opacity-50";
/** Nút rời kho: giữ màu đỏ cả khi rê chuột */
const DANGER = "text-destructive hover:text-destructive";

/**
 * Sau khi tham gia hoặc rời kho, khối đang giữ con trỏ (nút gửi, nút rời) có thể bị thay bằng nội dung khác. Đưa con trỏ
 * về một đích cố định: khối tình trạng nếu có, không thì đầu form.
 */
function focusPoolStatus() {
  const go = () => (document.getElementById("pool-status") ?? document.getElementById("pool-form"))?.focus();
  window.setTimeout(go, 400);
  // Trang tải lại chậm hơn thì đích vừa nhận con trỏ có thể đã bị dựng lại: thử thêm một lần khi con trỏ rơi về trang
  window.setTimeout(() => {
    if (!document.activeElement || document.activeElement === document.body) go();
  }, 1500);
}

export type PoolFormMember = {
  seeking: SeekingKey;
  fields: string[];
  provinces: string[];
  /** Lần đồng ý còn dùng được (chưa hết hạn, đúng phạm vi hiện tại) */
  valid: boolean;
};

/**
 * Form tham gia kho ứng viên. Ô đồng ý là một ô riêng, không tích sẵn; nhãn của ô là nguyên văn câu đồng ý do máy chủ
 * dựng và form gửi kèm mã băm của câu đó. Người đang tham gia sửa lựa chọn không cần tích lại; tích lại là gia hạn.
 */
export function TalentPoolForm({
  member,
  fields,
  provinces,
  consent,
  months,
  primary = false,
}: {
  member: PoolFormMember | null;
  fields: readonly ChipOption[];
  provinces: readonly ChipOption[];
  consent: { text: string; hash: string };
  months: number;
  /** Nút gửi là nút chính của trang (trang Kho ứng viên); ở trang khác dùng nút viền */
  primary?: boolean;
}) {
  const { pending, run } = useAction();
  const [seeking, setSeeking] = React.useState<SeekingKey | "">(member?.seeking ?? "");
  const [pickedFields, setPickedFields] = React.useState<string[]>(member?.fields ?? []);
  const [pickedProvinces, setPickedProvinces] = React.useState<string[]>(member?.provinces ?? []);
  const [agree, setAgree] = React.useState(false);
  const [errors, setErrors] = React.useState<{ seeking?: string; fields?: string; agree?: string }>({});
  const [confirm, setConfirm] = React.useState(false);
  const valid = member?.valid ?? false;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    const next: typeof errors = {};
    if (!seeking) next.seeking = "Bạn chọn một tình trạng nhé.";
    if (pickedFields.length === 0) next.fields = "Bạn chọn ít nhất một ngành.";
    if (!valid && !agree)
      next.agree = "Bạn tích ô này để tham gia kho ứng viên. Không tham gia thì bạn bỏ qua form này.";
    setErrors(next);
    if (next.seeking) return document.getElementById(`pool-seeking-${SEEKING_OPTIONS[0].key}`)?.focus();
    if (next.fields) return document.getElementById(`pool-fields-${fields[0]?.slug}`)?.focus();
    if (next.agree) return document.getElementById("pool-agree")?.focus();
    const r = await run(() =>
      saveTalentPoolAction({
        seeking,
        fields: pickedFields,
        provinces: pickedProvinces,
        agree,
        consentHash: agree ? consent.hash : undefined,
      }),
    );
    if (r.ok) {
      setAgree(false);
      // Vừa tham gia (hoặc đồng ý lại): giao diện đổi sang trạng thái thành viên
      if (!valid) focusPoolStatus();
    }
  };

  return (
    <form id="pool-form" tabIndex={-1} onSubmit={submit} noValidate className="flex flex-col gap-6 outline-none">
      <div className="flex min-w-0 flex-col gap-2">
        <span id="pool-seeking-label" className="text-sm font-semibold">
          Tình trạng tìm việc
        </span>
        <RadioGroup
          value={seeking}
          onValueChange={(v) => {
            setSeeking(v as SeekingKey);
            setErrors((x) => ({ ...x, seeking: undefined }));
          }}
          aria-labelledby="pool-seeking-label"
          aria-describedby={errors.seeking ? "pool-seeking-error" : undefined}
          aria-invalid={errors.seeking ? true : undefined}
          className="flex flex-wrap gap-2"
        >
          {SEEKING_OPTIONS.map((o) => (
            <label
              key={o.key}
              htmlFor={`pool-seeking-${o.key}`}
              className={cn(CHIP, "cursor-pointer", seeking === o.key ? CHIP_ON : "hover:bg-muted/60")}
            >
              <RadioGroupItem id={`pool-seeking-${o.key}`} value={o.key} />
              <span className="flex min-w-0 flex-col">
                <span className="break-words">{o.label}</span>
                <span className="text-xs break-words text-muted-foreground">{o.hint}</span>
              </span>
            </label>
          ))}
        </RadioGroup>
        {errors.seeking ? (
          <p id="pool-seeking-error" role="alert" className="text-xs text-destructive">
            {errors.seeking}
          </p>
        ) : null}
      </div>

      <ChipGroup
        id="pool-fields"
        legend="Ngành bạn muốn làm"
        hint={`Chọn 1 đến ${formatNumber(POOL_MAX_FIELDS)} ngành.`}
        options={fields}
        value={pickedFields}
        max={POOL_MAX_FIELDS}
        onChange={(v) => {
          setPickedFields(v);
          setErrors((x) => ({ ...x, fields: undefined }));
        }}
        error={errors.fields}
      />

      <ChipGroup
        id="pool-provinces"
        legend="Nơi bạn muốn làm việc (không bắt buộc)"
        hint={`Chọn tối đa ${formatNumber(POOL_MAX_PROVINCES)} nơi. Để trống nghĩa là ở đâu cũng được.`}
        options={provinces}
        value={pickedProvinces}
        max={POOL_MAX_PROVINCES}
        onChange={setPickedProvinces}
        scroll
      />

      <div
        role="group"
        aria-labelledby="pool-agree-legend"
        className="flex min-w-0 flex-col gap-2 rounded-xl border p-3 sm:p-4"
      >
        <span id="pool-agree-legend" className="text-sm font-semibold">
          {valid ? `Gia hạn thêm ${formatNumber(months)} tháng (không bắt buộc)` : "Đồng ý tham gia kho ứng viên"}
        </span>
        <CheckRow
          id="pool-agree"
          checked={agree}
          onChange={(v) => {
            setAgree(v);
            setErrors((x) => ({ ...x, agree: undefined }));
          }}
          error={errors.agree}
        >
          {consent.text}
        </CheckRow>
        <p className="text-sm text-muted-foreground">
          {valid
            ? "Không tích thì chỉ lưu lựa chọn ở trên, hạn tham gia giữ nguyên."
            : "Việc tham gia là tự nguyện. Không tham gia thì bạn vẫn tạo CV, chấm CV và ứng tuyển như thường."}{" "}
          Cách chúng tôi dùng và xoá dữ liệu này có ở{" "}
          <Link href="/bao-mat" className="font-medium text-primary hover:underline">
            Chính sách bảo mật
          </Link>
          .
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          variant={primary ? "brand" : "outline"}
          size="lg"
          className={BUSY}
          aria-disabled={pending || undefined}
        >
          {pending ? "Đang lưu..." : valid ? "Lưu thay đổi" : member ? "Đồng ý lại và lưu" : "Tham gia kho ứng viên"}
        </Button>
        {member ? (
          <Button type="button" variant="ghost" size="lg" className={DANGER} onClick={() => setConfirm(true)}>
            Rời kho ứng viên
          </Button>
        ) : null}
      </div>
      <LeaveDialog open={confirm} onOpenChange={setConfirm} />
    </form>
  );
}

function LeaveDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { run } = useAction();
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Rời kho ứng viên?"
      description="Hồ sơ của bạn ra khỏi kho ngay: chuyên viên tuyển dụng của sharejob.vn không xem được nữa. Hồ sơ, CV và các lần ứng tuyển của bạn không bị ảnh hưởng. Bạn tham gia lại được bất cứ lúc nào."
      confirmLabel="Rời kho ứng viên"
      onConfirm={async () => {
        const r = await run(() => leaveTalentPoolAction());
        if (!r.ok) return false;
        focusPoolStatus();
      }}
    />
  );
}

/**
 * Rời kho bằng một nút: trang Quyền dữ liệu, trang đồng ý lại văn bản, và trang Kho ứng viên khi tính năng đang đóng.
 * Rút đồng ý luôn làm được.
 */
export function LeavePoolButton({ className, size = "lg" }: { className?: string; size?: "default" | "lg" }) {
  const [confirm, setConfirm] = React.useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size={size}
        className={cn(DANGER, className)}
        onClick={() => setConfirm(true)}
      >
        Rời kho ứng viên
      </Button>
      <LeaveDialog open={confirm} onOpenChange={setConfirm} />
    </>
  );
}
