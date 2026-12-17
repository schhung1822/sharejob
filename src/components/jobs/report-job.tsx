"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckmarkCircle02Icon, Flag02Icon, Mail01Icon, SentIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { Icon } from "@/components/icon";
import {
  JOB_REPORT_DETAIL_MAX,
  JOB_REPORT_REASONS,
  checkReportDetails,
  reportMailto,
  type JobReportReason,
} from "@/lib/job-report";
import { reportJobAction } from "@/server/jobposting/report";

/**
 * Báo cáo tin tuyển dụng vi phạm. Người xem chọn lý do và mô tả ngay trên trang, bấm gửi thì máy chủ gửi email tới
 * hộp thư hỗ trợ của sharejob.vn (`reportJobAction`); không cần đăng nhập, không thu thông tin người báo cáo.
 * Gửi lỗi (chưa cấu hình email, mất mạng...) thì có đường lui: mở email soạn sẵn từ hộp thư của chính người xem.
 * `variant="link"` là liên kết nhỏ nằm trong câu lưu ý, `variant="button"` là nút riêng.
 */
export function ReportJobDialog({
  slug,
  title,
  email,
  variant = "button",
}: {
  slug: string;
  title: string;
  /** Hộp thư hỗ trợ nhận báo cáo (dùng cho đường lui mailto) */
  email: string;
  variant?: "button" | "link";
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<JobReportReason | "">("");
  const [details, setDetails] = useState("");
  const [touched, setTouched] = useState(false);
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const detailError = checkReportDetails(details);
  const reasonError = touched && !reason ? "Bạn chọn một lý do nhé." : null;

  function onOpenChange(next: boolean) {
    setOpen(next);
    // Đóng hộp xong thì làm mới, lần mở sau (hay báo một tin khác) không còn chữ cũ
    if (!next && !pending) {
      setSent(false);
      setServerError(null);
      setTouched(false);
      if (sent) {
        setReason("");
        setDetails("");
      }
    }
  }

  function send() {
    setTouched(true);
    setServerError(null);
    if (!reason || detailError) return;
    startTransition(async () => {
      const result = await reportJobAction({ slug, reason, details });
      if (result.ok) {
        setSent(true);
        toast.success(result.message ?? "Đã gửi báo cáo");
      } else {
        setServerError(result.fieldErrors?.details ?? result.error);
      }
    });
  }

  function viaMyEmail() {
    if (!reason) {
      setTouched(true);
      return;
    }
    window.location.href = reportMailto(email, {
      slug,
      title,
      url: window.location.origin + window.location.pathname,
      reason,
      details,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        {variant === "link" ? (
          <button type="button" className="font-medium text-primary hover:underline">
            Báo cáo tin này
          </button>
        ) : (
          <Button type="button" variant="outline" className="w-full">
            <Icon icon={Flag02Icon} /> Báo cáo tin này
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {sent ? (
          <>
            <DialogHeader>
              <DialogTitle>Đã gửi báo cáo</DialogTitle>
              <DialogDescription>Cảm ơn bạn. sharejob.vn sẽ xem xét tin này và gỡ nếu đúng vi phạm.</DialogDescription>
            </DialogHeader>
            <p role="status" className="flex items-start gap-2.5 rounded-2xl bg-primary/5 p-3 text-sm">
              <Icon icon={CheckmarkCircle02Icon} size={18} className="mt-0.5 shrink-0 text-primary" />
              <span>
                Báo cáo của bạn đã tới hộp thư hỗ trợ. Chúng tôi không có thông tin của bạn nên sẽ không liên hệ lại.
              </span>
            </p>
            <DialogFooter>
              <Button type="button" variant="brand" onClick={() => onOpenChange(false)}>
                Đóng
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Báo cáo tin này</DialogTitle>
              <DialogDescription>
                Tin có dấu hiệu vi phạm? Cho sharejob.vn biết để xem xét và gỡ nếu đúng. Báo cáo không cần tên hay số
                điện thoại của bạn.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-4">
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-medium">Lý do</legend>
                <RadioGroup
                  value={reason}
                  onValueChange={(v) => setReason(v as JobReportReason)}
                  aria-invalid={reasonError ? true : undefined}
                  className="gap-2"
                >
                  {JOB_REPORT_REASONS.map((r) => (
                    <Label
                      key={r.value}
                      htmlFor={`report-${r.value}`}
                      className="flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm font-normal has-data-checked:border-primary has-data-checked:bg-primary/5"
                    >
                      <RadioGroupItem id={`report-${r.value}`} value={r.value} className="mt-0.5" />
                      <span className="flex flex-col gap-0.5">
                        <span className="font-medium">{r.label}</span>
                        {r.hint ? <span className="text-xs text-muted-foreground">{r.hint}</span> : null}
                      </span>
                    </Label>
                  ))}
                </RadioGroup>
                {reasonError ? (
                  <p role="alert" className="text-sm text-destructive">
                    {reasonError}
                  </p>
                ) : null}
              </fieldset>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="report-details" className="text-sm font-medium">
                  Mô tả thêm (không bắt buộc)
                </Label>
                <Textarea
                  id="report-details"
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  rows={4}
                  maxLength={JOB_REPORT_DETAIL_MAX + 50}
                  aria-invalid={detailError ? true : undefined}
                  aria-describedby="report-details-hint"
                  placeholder="Ví dụ: nhà tuyển dụng yêu cầu chuyển 500.000đ phí giữ chỗ qua Zalo."
                />
                <p
                  id="report-details-hint"
                  role={detailError ? "alert" : undefined}
                  className={detailError ? "text-sm text-destructive" : "text-xs text-muted-foreground"}
                >
                  {detailError ??
                    `${details.length}/${JOB_REPORT_DETAIL_MAX} ký tự. Chỉ nêu thông tin cần để kiểm tra tin, đừng nhập số CCCD hay thông tin cá nhân của bạn hoặc của người khác.`}
                </p>
              </div>
            </div>
            {serverError ? (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-3 text-sm"
              >
                <span className="text-destructive">{serverError}</span>
                <Button type="button" variant="outline" size="sm" className="self-start" onClick={viaMyEmail}>
                  <Icon icon={Mail01Icon} /> Gửi bằng email của bạn
                </Button>
              </div>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="brand" onClick={send} disabled={pending}>
                <Icon icon={SentIcon} /> {pending ? "Đang gửi..." : "Gửi báo cáo"}
              </Button>
            </DialogFooter>
            <p className="text-xs text-muted-foreground">
              Báo cáo gửi thẳng tới hộp thư hỗ trợ của sharejob.vn qua nhà cung cấp email của chúng tôi, không chuyển
              cho nhà tuyển dụng và không lưu trong cơ sở dữ liệu. Để chống gửi hàng loạt, hệ thống đếm số lần gửi theo
              địa chỉ IP đã băm một chiều và tự xoá sau tối đa 2 ngày. Xem thêm{" "}
              <a
                href="/bao-mat"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary hover:underline"
              >
                Chính sách bảo mật
              </a>
              .
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
