"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { InformationCircleIcon, LockIcon, SentIcon } from "@hugeicons/core-free-icons";
import { TextAreaField, useAction } from "@/app/admin/_components/client";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  APPLICATION_AI_NOTE,
  APPLICATION_MESSAGE_MAX,
  applicationShareNotes,
  buildApplicationConsent,
} from "@/lib/job-application";
import { cn } from "@/lib/utils";
import { applyToJobAction } from "@/server/jobapply/actions";

export type ApplyCvOption = { id: string; title: string; templateName: string | null; createdLabel: string };

/**
 * Form nộp hồ sơ: chọn một CV (không chọn sẵn), lời nhắn tuỳ chọn, và MỘT ô đồng ý chia sẻ với đúng câu do
 * `buildApplicationConsent` dựng. Câu này được gửi kèm để máy chủ đối chiếu với bản nó tự dựng từ dữ liệu trong DB.
 * Máy chủ kiểm tra lại tất cả (CV phải là của bạn và đã sẵn sàng, tin còn nhận hồ sơ, đã đồng ý).
 */
export function ApplyForm({
  slug,
  jobTitle,
  company,
  cvs,
  retentionDays,
  resubmit,
}: {
  slug: string;
  jobTitle: string;
  company: string;
  cvs: ApplyCvOption[];
  retentionDays: number;
  /** Ứng viên đã rút hồ sơ cho tin này trước đó */
  resubmit: boolean;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  // Không chọn sẵn CV nào: ứng viên phải tự chọn CV mình muốn chia sẻ
  const [cvId, setCvId] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [consent, setConsent] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const chosen = cvs.find((c) => c.id === cvId);
  const consentText = chosen
    ? buildApplicationConsent({ company, jobTitle, cvTitle: chosen.title, retentionDays })
    : null;
  const notes = applicationShareNotes({ company, retentionDays });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!consentText) return;
    const r = await run(() => applyToJobAction({ slug, cvId, message, consentShare: consent, consentText }), {
      refresh: false,
    });
    if (r.ok) {
      router.push("/app/ung-tuyen");
      router.refresh();
      return;
    }
    setErrors(r.fieldErrors ?? {});
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-5">
      {resubmit ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Bạn đã rút hồ sơ cho tin này trước đó. Nộp lại sẽ gửi một bản CV mới.
        </p>
      ) : null}

      <Panel title="Chọn CV để nộp" description="Bản PDF của CV được chụp ngay lúc bạn bấm nộp.">
        <div className="flex flex-col gap-2">
          <p role="note" className="rounded-2xl bg-muted/60 p-3 text-sm text-muted-foreground">
            {APPLICATION_AI_NOTE}
          </p>
          <RadioGroup
            value={cvId}
            onValueChange={(v) => {
              setCvId(v);
              // Câu đồng ý nêu tên CV: đổi CV thì phải đồng ý lại
              setConsent(false);
              setErrors(({ cvId: _fixed, ...rest }) => rest);
            }}
            aria-label="CV để nộp"
            className="gap-2"
          >
            {cvs.map((c) => (
              <div
                key={c.id}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-4 text-sm leading-relaxed",
                  cvId === c.id && "border-primary/40 bg-primary/5",
                )}
              >
                <RadioGroupItem id={`cv-${c.id}`} value={c.id} className="mt-0.5" />
                <label htmlFor={`cv-${c.id}`} className="min-w-0 flex-1 cursor-pointer">
                  <strong className="block break-words">{c.title}</strong>
                  <span className="text-muted-foreground">
                    {c.templateName ? `${c.templateName} · ` : ""}tạo {c.createdLabel}
                  </span>
                </label>
                <Link
                  href={`/app/cv/${c.id}`}
                  target="_blank"
                  className="shrink-0 text-sm font-medium text-primary hover:underline"
                >
                  Xem CV
                </Link>
              </div>
            ))}
          </RadioGroup>
          {errors.cvId ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.cvId}
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground">
            Muốn CV khớp hơn với tin này?{" "}
            <Link href={`/app/tao-cv?viec=${slug}`} className="font-medium text-primary hover:underline">
              Tạo CV theo việc này
            </Link>
            .
          </p>
        </div>
      </Panel>

      <Panel
        title="Lời nhắn cho nhà tuyển dụng"
        description="Không bắt buộc. Vài câu giới thiệu hoặc lý do bạn phù hợp."
      >
        <TextAreaField
          id="message"
          label="Lời nhắn"
          value={message}
          maxLength={APPLICATION_MESSAGE_MAX}
          error={errors.message}
          hint={`${message.length}/${APPLICATION_MESSAGE_MAX} ký tự. Không nhập số CCCD, hộ chiếu hay thông tin tài khoản ngân hàng.`}
          className="[&_textarea]:min-h-28"
          onChange={(e) => {
            setMessage(e.target.value);
            setErrors(({ message: _fixed, ...rest }) => rest);
          }}
        />
      </Panel>

      <section
        aria-labelledby="chia-se"
        className="flex flex-col gap-4 rounded-2xl border border-primary/30 bg-primary/5 p-5 md:p-6"
      >
        <div className="flex items-center gap-2.5">
          <Icon icon={LockIcon} size={20} className="text-primary" />
          <h2 id="chia-se" className="text-base font-semibold">
            Thông tin bạn sẽ chia sẻ
          </h2>
        </div>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed">
          {notes.map((n) => (
            <li key={n.label}>
              <strong className="font-semibold">{n.label}:</strong> {n.text}
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-start gap-2.5">
            <Checkbox
              id="consentShare"
              checked={consent}
              onCheckedChange={(v) => {
                setConsent(v === true);
                setErrors(({ consentShare: _fixed, ...rest }) => rest);
              }}
              aria-invalid={errors.consentShare ? true : undefined}
              aria-describedby={errors.consentShare ? "consentShare-error" : undefined}
              disabled={!consentText}
              className="mt-0.5"
            />
            <Label htmlFor="consentShare" className="block text-sm leading-relaxed font-normal">
              {consentText ?? "Chọn một CV ở trên để xem câu đồng ý chia sẻ."}
            </Label>
          </div>
          <p className="pl-6.5 text-sm text-muted-foreground">
            Trước khi nộp, bạn nên đọc{" "}
            <Link href="/bao-mat" target="_blank" className="font-medium text-primary hover:underline">
              Chính sách bảo mật
            </Link>{" "}
            và{" "}
            <Link href="/dieu-khoan" target="_blank" className="font-medium text-primary hover:underline">
              Điều khoản dịch vụ
            </Link>{" "}
            của sharejob.vn.
          </p>
          {errors.consentShare ? (
            <p id="consentShare-error" role="alert" className="text-xs text-destructive">
              {errors.consentShare}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <Icon icon={InformationCircleIcon} size={18} className="mt-0.5 shrink-0" />
            <span>
              Bạn không phải trả phí để ứng tuyển. Nhà tuyển dụng là bên quyết định, sharejob.vn không đảm bảo kết quả.
            </span>
          </p>
          <Button type="submit" variant="brand" size="lg" disabled={pending || !consent || !consentText}>
            <Icon icon={SentIcon} /> {pending ? "Đang nộp..." : "Nộp hồ sơ"}
          </Button>
        </div>
      </section>
    </form>
  );
}
