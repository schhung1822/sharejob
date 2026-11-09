"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/dialogs";
import { formatDate, formatNumber, toDateInputValue } from "@/lib/format";
import { setKeyLimits } from "@/server/mcp/admin";
import { TextField, useAction } from "../../_components/client";

/** Hạn mức riêng của 1 khoá. Để trống = theo Cài đặt MCP. */
export function KeyLimitsForm({
  id,
  initial,
  defaults,
  today,
}: {
  id: string;
  /** Ngày hôm nay (yyyy-MM-dd, giờ VN) do server tính - tránh lệch khi hydrate. */
  today: string;
  initial: { dailyLimit: number | null; perMinuteLimit: number | null; expiresAt: string | null };
  defaults: { dailyLimit: number; perMinuteLimit: number };
}) {
  const start = React.useMemo(
    () => ({
      dailyLimit: initial.dailyLimit === null ? "" : String(initial.dailyLimit),
      perMinuteLimit: initial.perMinuteLimit === null ? "" : String(initial.perMinuteLimit),
      expiresAt: initial.expiresAt ? toDateInputValue(initial.expiresAt) : "",
    }),
    [initial],
  );
  const [v, setV] = React.useState(start);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const { pending, run } = useAction();
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const expiresToday = Boolean(v.expiresAt) && v.expiresAt <= today;
  const dirty = JSON.stringify(v) !== JSON.stringify(start);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setV((s) => ({ ...s, [k]: e.target.value }));
    setErrors((s) => ({ ...s, [k]: "" }));
  };

  return (
    <>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (v.expiresAt && v.expiresAt < today) {
            setErrors((s) => ({ ...s, expiresAt: "Ngày hết hạn phải từ hôm nay trở đi." }));
            return;
          }
          setConfirmOpen(true);
        }}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            id="lim-daily"
            label="Lượt gọi công cụ/ngày"
            type="number"
            inputMode="numeric"
            min={1}
            placeholder={`Theo cài đặt: ${formatNumber(defaults.dailyLimit)}`}
            value={v.dailyLimit}
            onChange={set("dailyLimit")}
            error={errors.dailyLimit || undefined}
          />
          <TextField
            id="lim-minute"
            label="Lượt/phút"
            type="number"
            inputMode="numeric"
            min={1}
            placeholder={`Theo cài đặt: ${formatNumber(defaults.perMinuteLimit)}`}
            value={v.perMinuteLimit}
            onChange={set("perMinuteLimit")}
            error={errors.perMinuteLimit || undefined}
          />
          <TextField
            id="lim-exp"
            label="Hết hạn vào ngày"
            type="date"
            min={today}
            value={v.expiresAt}
            onChange={set("expiresAt")}
            error={errors.expiresAt || undefined}
            hint="Để trống = không hết hạn. Khoá hết hiệu lực sau 23:59 ngày này."
            className="sm:col-span-2"
          />
        </div>
        <p className="text-xs text-muted-foreground">Để trống ô hạn mức để dùng mức chung trong Cài đặt MCP.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="brand" size="lg" disabled={pending || !dirty}>
            Lưu hạn mức
          </Button>
          {dirty ? (
            <Button type="button" variant="ghost" size="lg" onClick={() => setV(start)}>
              Hoàn tác
            </Button>
          ) : null}
        </div>
      </form>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={expiresToday ? "Khoá sẽ hết hạn ngay hôm nay?" : "Lưu hạn mức riêng?"}
        description={
          expiresToday
            ? `Khoá ngừng hoạt động sau 23:59 hôm nay (${formatDate(new Date(`${v.expiresAt}T12:00:00+07:00`))}). Ứng viên sẽ phải tạo khoá mới.`
            : "Thay đổi hạn mức hoặc hạn dùng của khoá cần xác thực 2 bước."
        }
        confirmLabel="Lưu hạn mức"
        destructive={expiresToday}
        reauth
        onConfirm={async (code) => {
          const r = await run(() =>
            setKeyLimits({
              id,
              dailyLimit: v.dailyLimit,
              perMinuteLimit: v.perMinuteLimit,
              expiresAt: v.expiresAt || null,
              code: code ?? "",
            }),
          );
          if (r.ok) {
            setErrors({});
            return true;
          }
          // Lỗi trường: đóng hộp để thấy lỗi; sai mã 2FA: giữ hộp để nhập lại
          if (r.fieldErrors && Object.keys(r.fieldErrors).length) {
            setErrors(r.fieldErrors);
            return true;
          }
          return false;
        }}
      />
    </>
  );
}
