"use client";

import * as React from "react";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { Field, TextField, useAction } from "@/app/admin/_components/client";
import { ConfirmDialog, ResponsiveDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AGREED_BY_LABELS } from "@/lib/collaborator";
import { formatCurrency } from "@/lib/format";
import {
  closeReferralJobAction,
  confirmPlacementAction,
  dismissReplacementAction,
  markCollectedAction,
  markLeftAction,
  markPaidAction,
  openReferralJobAction,
  rejectCollaboratorAction,
  reviewCollaboratorAction,
} from "@/server/collaborator/admin";

export function ReviewButtons({ userId, name, status }: { userId: string; name: string; status: string }) {
  const { pending, run } = useAction();
  const [suspending, setSuspending] = React.useState(false);
  const [rejecting, setRejecting] = React.useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      {status !== "ACTIVE" ? (
        <Button
          size="sm"
          className="max-md:h-10"
          disabled={pending}
          aria-label={`Duyệt ${name}`}
          onClick={() => run(() => reviewCollaboratorAction({ userId, decision: "approve" }))}
        >
          <Icon icon={CheckmarkCircle02Icon} /> {status === "PENDING" ? "Duyệt" : "Mở lại"}
        </Button>
      ) : null}
      {status === "PENDING" ? (
        <Button
          size="sm"
          variant="outline"
          className="max-md:h-10"
          aria-label={`Từ chối ${name}`}
          onClick={() => setRejecting(true)}
        >
          Từ chối
        </Button>
      ) : null}
      {status === "ACTIVE" ? (
        <Button
          size="sm"
          variant="outline"
          className="max-md:h-10"
          aria-label={`Tạm khoá ${name}`}
          onClick={() => setSuspending(true)}
        >
          Tạm khoá
        </Button>
      ) : null}
      <ConfirmDialog
        open={rejecting}
        onOpenChange={setRejecting}
        title={`Từ chối đăng ký của ${name}?`}
        description="Đăng ký này bị xoá, kèm tài khoản nhận tiền và số CCCD nếu người này đã nhập. Họ đăng ký lại được."
        confirmLabel="Từ chối đăng ký"
        onConfirm={async () => (await run(() => rejectCollaboratorAction({ userId }))).ok}
      />
      <ConfirmDialog
        open={suspending}
        onOpenChange={setSuspending}
        destructive={false}
        title={`Tạm khoá ${name}?`}
        description="Link của người này ngừng ghi nhận giới thiệu mới. Khoản hoa hồng đã chốt vẫn giữ nguyên."
        confirmLabel="Tạm khoá"
        onConfirm={async () => (await run(() => reviewCollaboratorAction({ userId, decision: "suspend" }))).ok}
      />
    </div>
  );
}

export function OpenReferralButton({
  postingId,
  title,
  plans,
}: {
  postingId: string;
  title: string;
  plans: { id: string; label: string; suggested: number }[];
}) {
  const { pending, run } = useAction();
  const [open, setOpen] = React.useState(false);
  const [plan, setPlan] = React.useState(plans[0]?.id ?? "");
  const [fee, setFee] = React.useState(String(plans[0]?.suggested ?? ""));
  const [agreedBy, setAgreedBy] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const submit = async () => {
    const r = await run(() => openReferralJobAction({ postingId, plan, feeMillion: Number(fee), agreedBy }));
    if (r.ok) setOpen(false);
    else setErrors(r.fieldErrors ?? {});
  };
  return (
    <>
      <Button size="sm" className="max-md:h-10" aria-label={`Mở tuyển hộ ${title}`} onClick={() => setOpen(true)}>
        Mở tuyển hộ
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title="Mở tuyển hộ"
        description={`${title}. Chỉ mở khi doanh nghiệp đã đồng ý trả phí cho tin này.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button onClick={submit} disabled={pending || !plan || !agreedBy || !Number(fee)}>
              {pending ? "Đang lưu..." : "Mở tuyển hộ"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 py-1">
          <Field id="plan" label="Nhóm phí" error={errors.plan}>
            <Select
              value={plan}
              onValueChange={(v) => {
                setPlan(v);
                setFee(String(plans.find((p) => p.id === v)?.suggested ?? ""));
              }}
            >
              <SelectTrigger id="plan" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <TextField
            id="feeMillion"
            label="Phí doanh nghiệp trả (triệu đồng)"
            hint="Số gợi ý lấy từ Cài đặt. Sửa theo đúng mức đã thoả thuận."
            type="number"
            min={0}
            step="0.5"
            value={fee}
            error={errors.feeMillion}
            onChange={(e) => setFee(e.target.value)}
          />
          <Field id="agreedBy" label="Doanh nghiệp đã đồng ý qua" error={errors.agreedBy}>
            <Select value={agreedBy} onValueChange={setAgreedBy}>
              <SelectTrigger id="agreedBy" className="w-full">
                <SelectValue placeholder="Chọn cách xác nhận" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(AGREED_BY_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </ResponsiveDialog>
    </>
  );
}

export function CloseReferralButton({ postingId, title }: { postingId: string; title: string }) {
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="max-md:h-10"
        aria-label={`Đóng tuyển hộ ${title}`}
        onClick={() => setOpen(true)}
      >
        Đóng tuyển hộ
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive={false}
        title={`Đóng tuyển hộ ${title}?`}
        description="Cộng tác viên không tạo thêm được link và không ghi nhận giới thiệu mới. Hồ sơ đã giới thiệu vẫn được tính."
        confirmLabel="Đóng tuyển hộ"
        onConfirm={async () => (await run(() => closeReferralJobAction(postingId))).ok}
      />
    </>
  );
}

export function DismissReplacementButton({
  placementId,
  title,
  leftAt,
}: {
  placementId: string;
  title: string;
  leftAt: string;
}) {
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="max-md:h-10"
        aria-label={`Không cần thay thế (nghỉ ${leftAt}): ${title}`}
        onClick={() => setOpen(true)}
      >
        Không cần thay thế (nghỉ {leftAt})
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive={false}
        title="Doanh nghiệp không cần người thay thế?"
        description={`Chỉ chọn khi doanh nghiệp đã chốt dừng các đợt phí còn lại. Áp dụng cho người nghỉ ngày ${leftAt} của tin ${title}. Không hoàn tác được.`}
        confirmLabel="Không cần thay thế"
        onConfirm={async () => (await run(() => dismissReplacementAction(placementId))).ok}
      />
    </>
  );
}

export function ConfirmPlacementButton({
  referralId,
  candidate,
  feeMillion,
  replacements,
  today,
}: {
  referralId: string;
  candidate: string;
  feeMillion: number;
  /** Lượt đã nghỉ của tin này đang chờ người thay thế */
  replacements: { placementId: string; leftAt: string; feeVnd: number; prepaidVnd: number }[];
  /** yyyy-mm-dd theo giờ Việt Nam */
  today: string;
}) {
  const { pending, run } = useAction();
  const [open, setOpen] = React.useState(false);
  const [fee, setFee] = React.useState(feeMillion ? String(feeMillion) : "");
  // Để trống: ngày đi làm quyết định cả lịch thu chi và không sửa lại được, quản trị viên phải tự chọn
  const [startDate, setStartDate] = React.useState("");
  // Tin đang chờ người thay thế thì phải chọn rõ: người thay thế trả ít phí hơn người tuyển thêm
  const [picked, setPicked] = React.useState("");
  // Danh sách chờ thay đổi sau mỗi lần chốt, nên lựa chọn tính lại theo danh sách hiện tại
  const kind = replacements.length ? picked : "new";
  const replaced = replacements.find((r) => r.placementId === kind);
  const openDialog = () => {
    setPicked("");
    setStartDate("");
    setFee(feeMillion ? String(feeMillion) : "");
    setErrors({});
    setOpen(true);
  };
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const submit = async () => {
    const r = await run(() =>
      confirmPlacementAction(
        replaced
          ? { referralId, replacesId: replaced.placementId, startDate }
          : { referralId, feeMillion: Number(fee), startDate },
      ),
    );
    if (r.ok) setOpen(false);
    else setErrors(r.fieldErrors ?? {});
  };
  return (
    <>
      <Button size="sm" className="max-md:h-10" aria-label={`Chốt đi làm ${candidate}`} onClick={openDialog}>
        Chốt đi làm
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={`Chốt đi làm: ${candidate}`}
        description="Hệ thống chụp hạng và tỉ lệ hoa hồng của cộng tác viên lúc này rồi lập lịch thu chi. Không sửa lại được."
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button
              onClick={submit}
              disabled={pending || !startDate || (!replaced && (kind !== "new" || !Number(fee)))}
            >
              {pending ? "Đang lưu..." : "Chốt đi làm"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 py-1">
          <TextField
            id="startDate"
            label="Ngày đi làm"
            type="date"
            max={today}
            value={startDate}
            error={errors.startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          {replacements.length ? (
            <Field label="Người này là" id="placementKind">
              <Select value={kind} onValueChange={setPicked}>
                <SelectTrigger id="placementKind" className="w-full">
                  <SelectValue placeholder="Chọn" />
                </SelectTrigger>
                <SelectContent>
                  {replacements.map((r) => (
                    <SelectItem key={r.placementId} value={r.placementId}>
                      Thay người nghỉ ngày {r.leftAt}
                    </SelectItem>
                  ))}
                  <SelectItem value="new">Người tuyển thêm</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          ) : null}
          {replaced ? (
            <p className="rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
              Phí của người thay thế: <strong className="font-semibold">{formatCurrency(replaced.feeVnd)}</strong>, bằng
              các đợt chưa tới mốc của người đã nghỉ. Hoa hồng tính trên mức này.
              {replaced.prepaidVnd
                ? ` Doanh nghiệp đã trả sớm ${formatCurrency(replaced.prepaidVnd)}, bạn trừ vào các đợt mới.`
                : ""}
            </p>
          ) : (
            <TextField
              id="placementFee"
              label="Phí doanh nghiệp trả (triệu đồng)"
              hint="Theo mức đã thoả thuận khi mở tuyển hộ."
              type="number"
              min={0}
              step="0.5"
              value={fee}
              error={errors.feeMillion}
              onChange={(e) => setFee(e.target.value)}
            />
          )}
        </div>
      </ResponsiveDialog>
    </>
  );
}

export function CollectButton({
  milestoneId,
  label,
  amount,
  who,
}: {
  milestoneId: string;
  label: string;
  amount: number;
  /** "ứng viên · công ty", để người bấm biết đang ghi cho lượt nào */
  who: string;
}) {
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="max-md:h-10"
        aria-label={`Doanh nghiệp đã trả mốc ${label} của ${who}`}
        onClick={() => setOpen(true)}
      >
        Đã thu
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive={false}
        title={`Đã thu ${formatCurrency(amount)}?`}
        description={`${who} · mốc ${label}. Chỉ bấm khi tiền phí của mốc này đã về tài khoản sharejob.vn. Không hoàn tác được.`}
        confirmLabel="Ghi nhận đã thu"
        onConfirm={async () => (await run(() => markCollectedAction(milestoneId))).ok}
      />
    </>
  );
}

export function PayButton({
  milestoneId,
  label,
  gross,
  tax,
  payee,
  who,
}: {
  milestoneId: string;
  label: string;
  gross: number;
  tax: number;
  /** Cộng tác viên nhận tiền */
  payee: string;
  who: string;
}) {
  const { run } = useAction();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button
        size="sm"
        className="max-md:h-10"
        aria-label={`Đã chi mốc ${label} cho ${payee} · ${who}`}
        onClick={() => setOpen(true)}
      >
        Đã chi
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive={false}
        reauth
        title={`Đã chi ${formatCurrency(gross)}?`}
        description={`Cho ${payee} · ${who} · mốc ${label}. Khấu trừ thuế ${formatCurrency(tax)}, số chuyển là ${formatCurrency(gross - tax)}. Chỉ bấm sau khi đã chuyển khoản.`}
        confirmLabel="Ghi nhận đã chi"
        onConfirm={async (code) => (await run(() => markPaidAction({ milestoneId, code: code ?? "" }))).ok}
      />
    </>
  );
}

export function LeftButton({
  placementId,
  candidate,
  guaranteed,
  today,
}: {
  placementId: string;
  candidate: string;
  /** Nhóm phí có bảo hành: hỏi doanh nghiệp muốn người thay thế hay dừng các đợt còn lại */
  guaranteed: boolean;
  today: string;
}) {
  const { pending, run } = useAction();
  const [open, setOpen] = React.useState(false);
  const [leftDate, setLeftDate] = React.useState(today);
  const [error, setError] = React.useState("");
  const [choice, setChoice] = React.useState(guaranteed ? "" : "stop");
  const submit = async () => {
    const r = await run(() => markLeftAction({ placementId, leftDate, replace: choice === "replace" }));
    if (r.ok) setOpen(false);
    else setError(r.fieldErrors?.leftDate ?? "");
  };
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        className="max-md:h-10"
        aria-label={`Ghi nhận ${candidate} nghỉ việc`}
        onClick={() => setOpen(true)}
      >
        Ghi nhận nghỉ việc
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={`Ghi nhận nghỉ việc: ${candidate}`}
        description="Các mốc chưa tới hạn vào ngày nghỉ sẽ bị huỷ. Khoản đã chi không thu hồi. Không hoàn tác được."
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button variant="destructive" onClick={submit} disabled={pending || !leftDate || !choice}>
              {pending ? "Đang lưu..." : "Ghi nhận"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 py-1">
          <TextField
            id="leftDate"
            label="Ngày nghỉ việc"
            type="date"
            max={today}
            value={leftDate}
            error={error}
            onChange={(e) => setLeftDate(e.target.value)}
          />
          {guaranteed ? (
            <Field label="Doanh nghiệp chọn" id="leftChoice">
              <Select value={choice} onValueChange={setChoice}>
                <SelectTrigger id="leftChoice" className="w-full">
                  <SelectValue placeholder="Hỏi doanh nghiệp rồi chọn" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="replace">Tìm người thay thế</SelectItem>
                  <SelectItem value="stop">Dừng các đợt phí còn lại</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          ) : null}
        </div>
      </ResponsiveDialog>
    </>
  );
}
