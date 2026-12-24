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
  CV_UPLOAD_MAX_BYTES,
  CV_UPLOAD_MAX_PAGES,
  applicationShareNotes,
  buildApplicationConsent,
  buildUploadConsent,
  uploadFileTitle,
} from "@/lib/job-application";
import { referralConsentFor, type ReferrerView } from "@/lib/headhunt";
import { SCREENING_ANSWER_MAX } from "@/lib/hiring";
import { cn } from "@/lib/utils";
import { applyToJobAction, applyWithFileAction } from "@/server/jobapply/actions";
import { firePixelsAt } from "@/components/tracking/track";

export type ApplyCvOption = { id: string; title: string; templateName: string | null; createdLabel: string };

/** Giá trị của lựa chọn "tải tệp" trong nhóm chọn CV (mã CV thật là cuid nên không trùng). */
const UPLOAD = "upload";

/**
 * Form nộp hồ sơ: chọn một CV đã tạo hoặc tải tệp PDF (không chọn sẵn, trừ khi đi từ trang của một CV sang hoặc chỉ
 * có một cách nộp), lời nhắn tuỳ chọn, và MỘT ô đồng ý chia sẻ với đúng câu do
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
  uploadEnabled = false,
  initialCvId,
  questions = [],
  referrer,
  inviteCode,
  reviewHours,
  viaPlatform = false,
}: {
  slug: string;
  jobTitle: string;
  company: string;
  cvs: ApplyCvOption[];
  retentionDays: number;
  /** Ứng viên đã rút hồ sơ cho tin này trước đó */
  resubmit: boolean;
  /** Được nộp bằng tệp PDF có sẵn (công tắc bật và văn bản pháp lý đã công bố) */
  uploadEnabled?: boolean;
  /** CV chọn sẵn khi ứng viên bấm "Ứng tuyển việc này" ở trang của CV đó */
  initialCvId?: string;
  /** Câu hỏi sàng lọc của tin: phải trả lời hết mới nộp được */
  questions?: string[];
  /** Cộng tác viên đã gửi link hoặc lời mời riêng: có thì hiện thêm ô đồng ý ghi nhận giới thiệu (không bắt buộc) */
  referrer?: ReferrerView;
  /** Mã lời mời riêng, gửi kèm để máy chủ tra lại */
  inviteCode?: string;
  /** Mục tiêu duyệt hồ sơ tuyển hộ (giờ), chỉ dùng khi `referrer.review` */
  reviewHours?: number;
  /** sharejob.vn nhận hồ sơ thay doanh nghiệp: câu đồng ý và phần thông tin chia sẻ nói rõ việc này */
  viaPlatform?: boolean;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  // Không chọn sẵn CV nào: ứng viên phải tự chọn CV mình muốn chia sẻ. Ô đồng ý luôn để trống.
  const [cvId, setCvId] = React.useState(initialCvId ?? (cvs.length === 0 && uploadEnabled ? UPLOAD : ""));
  const [file, setFile] = React.useState<File | null>(null);
  const [message, setMessage] = React.useState("");
  const [answers, setAnswers] = React.useState<string[]>(() => questions.map(() => ""));
  const screening = questions.map((question, i) => ({ question, answer: answers[i] ?? "" }));
  const missing = screening.filter((s) => !s.answer.trim()).length;
  const unanswered = missing > 0;
  const [consent, setConsent] = React.useState(false);
  const [share, setShare] = React.useState(false);
  const referralConsent = referrer ? referralConsentFor(referrer, { company, jobTitle, viaPlatform }) : null;
  const referralText = share && referralConsent ? referralConsent : undefined;
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const uploading = cvId === UPLOAD;
  const chosen = cvs.find((c) => c.id === cvId);
  const consentText = chosen
    ? buildApplicationConsent({
        company,
        jobTitle,
        cvTitle: chosen.title,
        retentionDays,
        questionCount: questions.length,
        viaPlatform,
      })
    : uploading && file
      ? buildUploadConsent({
          company,
          jobTitle,
          fileName: uploadFileTitle(file.name),
          retentionDays,
          questionCount: questions.length,
          viaPlatform,
        })
      : null;
  const notes = applicationShareNotes({
    company,
    retentionDays,
    upload: uploading,
    questions: questions.length > 0,
    viaPlatform,
  });

  function pickFile(next: File | null) {
    // Câu đồng ý nêu tên tệp: đổi tệp thì phải đồng ý lại
    setConsent(false);
    setErrors(({ file: _fixed, ...rest }) => rest);
    const problem = !next
      ? null
      : next.size > CV_UPLOAD_MAX_BYTES
        ? "Tệp CV tối đa 5 MB."
        : !/\.pdf$/i.test(next.name) && next.type !== "application/pdf"
          ? "Chỉ nhận tệp PDF."
          : null;
    setFile(problem ? null : next);
    if (problem) setErrors((e) => ({ ...e, file: problem }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!consentText) return;
    const r = await run(
      () => {
        if (!uploading)
          return applyToJobAction({
            slug,
            cvId,
            message,
            consentShare: consent,
            consentText,
            ...(questions.length ? { screening } : {}),
            ...(referralText ? { referralText } : {}),
            ...(inviteCode ? { inviteCode } : {}),
          });
        const data = new FormData();
        data.set("slug", slug);
        data.set("message", message);
        data.set("consentShare", String(consent));
        data.set("consentText", consentText);
        if (questions.length) data.set("screening", JSON.stringify(screening));
        if (referralText) data.set("referralText", referralText);
        if (inviteCode) data.set("inviteCode", inviteCode);
        if (file) data.set("file", file);
        return applyWithFileAction(data);
      },
      { refresh: false },
    );
    if (r.ok) {
      // Máy chủ chỉ trả mã sự kiện khi sự kiện được phép gửi cho nền tảng đo lường. Bắn sau khi đã sang trang
      // danh sách: trang này có đường dẫn của tin, bên nhận không cần biết bạn nộp cho tin nào
      if (r.data?.eventId) firePixelsAt("/app/ung-tuyen", "application_submitted", r.data.eventId);
      router.push("/app/ung-tuyen");
      router.refresh();
      return;
    }
    const fieldErrors = r.fieldErrors ?? {};
    // Lỗi của câu trả lời từ schema có dạng "screening.0.answer": gom về ô của câu đó
    setErrors(Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [k.replace(/\.answer$/, ""), v])));
    const first = Object.keys(fieldErrors).find((k) => k.startsWith("screening."));
    if (first) window.setTimeout(() => document.getElementById(`answer-${first.split(".")[1]}`)?.focus(), 0);
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-5">
      {resubmit ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Bạn đã rút hồ sơ cho tin này trước đó. Nộp lại sẽ gửi một bản CV mới.
        </p>
      ) : null}

      <Panel
        title="Chọn CV để nộp"
        description={
          uploadEnabled
            ? "Chọn một CV đã tạo ở đây (bản PDF chụp lúc nộp) hoặc tải tệp PDF của bạn."
            : "Bản PDF của CV được chụp ngay lúc bạn bấm nộp."
        }
      >
        <div className="flex flex-col gap-2">
          {cvs.length ? (
            <p role="note" className="rounded-2xl bg-muted/60 p-3 text-sm text-muted-foreground">
              {APPLICATION_AI_NOTE}
            </p>
          ) : null}
          <RadioGroup
            value={cvId}
            onValueChange={(v) => {
              setCvId(v);
              // Câu đồng ý nêu tên CV: đổi CV thì phải đồng ý lại
              setConsent(false);
              // Ô chọn tệp bị gỡ khỏi trang khi đổi lựa chọn: bỏ luôn tệp đã chọn để không gửi tệp người dùng không thấy
              setFile(null);
              setErrors(({ cvId: _fixed, file: _file, ...rest }) => rest);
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
            {uploadEnabled ? (
              <div
                className={cn(
                  "flex flex-col gap-3 rounded-2xl border p-4 text-sm leading-relaxed",
                  uploading && "border-primary/40 bg-primary/5",
                )}
              >
                <div className="flex items-start gap-3">
                  <RadioGroupItem id="cv-upload" value={UPLOAD} className="mt-0.5" />
                  <label htmlFor="cv-upload" className="min-w-0 flex-1 cursor-pointer">
                    <strong className="block">Tải tệp CV có sẵn</strong>
                    <span className="text-muted-foreground">
                      PDF có chữ chọn được, tối đa 5 MB và {CV_UPLOAD_MAX_PAGES} trang. Xoá ảnh giấy tờ, số CCCD, hộ
                      chiếu, thông tin sức khoẻ, tài khoản ngân hàng trước khi tải.
                    </span>
                  </label>
                </div>
                {uploading ? (
                  <div className="flex flex-col gap-1.5 pl-7">
                    <label htmlFor="cv-file" className="font-medium">
                      Tệp PDF
                    </label>
                    <input
                      id="cv-file"
                      type="file"
                      accept="application/pdf,.pdf"
                      aria-invalid={errors.file ? true : undefined}
                      aria-describedby={errors.file ? "cv-file-error" : undefined}
                      onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
                      className="w-full min-w-0 text-sm file:mr-3 file:rounded-4xl file:border file:border-input file:bg-card file:px-4 file:py-2 file:text-sm file:font-medium"
                    />
                    {errors.file ? (
                      <p id="cv-file-error" role="alert" className="text-xs text-destructive">
                        {errors.file}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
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

      {questions.length ? (
        <Panel
          title="Câu hỏi của nhà tuyển dụng"
          description="Trả lời hết rồi mới nộp được. Câu trả lời được gửi cùng hồ sơ cho nhà tuyển dụng."
        >
          <div className="flex flex-col gap-4">
            <p role="note" className="text-sm text-muted-foreground">
              Không ghi số CCCD, hộ chiếu, thông tin sức khoẻ, tài khoản ngân hàng hay thông tin cá nhân của người khác.
              Gặp câu hỏi không liên quan tới công việc, bạn có thể không nộp và bấm Báo cáo tin này ở{" "}
              <Link href={`/viec-lam/${slug}`} target="_blank" className="font-medium text-primary hover:underline">
                trang tin
              </Link>
              .
            </p>
            {questions.map((q, i) => (
              <TextAreaField
                key={i}
                id={`answer-${i}`}
                label={q}
                required
                value={answers[i] ?? ""}
                maxLength={SCREENING_ANSWER_MAX}
                error={errors[`screening.${i}`]}
                hint={`${(answers[i] ?? "").length}/${SCREENING_ANSWER_MAX} ký tự.`}
                className="[&_label]:leading-snug [&_label]:break-words [&_textarea]:min-h-20"
                onChange={(e) => {
                  setAnswers((all) => all.map((a, j) => (j === i ? e.target.value : a)));
                  setErrors(({ [`screening.${i}`]: _fixed, ...rest }) => rest);
                }}
              />
            ))}
          </div>
        </Panel>
      ) : null}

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
            <Label htmlFor="consentShare" className="block min-w-0 text-sm leading-relaxed font-normal wrap-anywhere">
              {consentText ??
                (uploading
                  ? "Chọn tệp PDF ở trên để xem câu đồng ý chia sẻ."
                  : "Chọn một CV ở trên để xem câu đồng ý chia sẻ.")}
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
        {referralConsent ? (
          <div className="flex flex-col gap-1.5 rounded-xl border border-dashed bg-card p-3">
            <p className="text-sm font-semibold">Người giới thiệu (không bắt buộc)</p>
            {referrer?.pitch ? (
              <div className="flex flex-col gap-1 pb-1.5 text-sm">
                <p className="text-muted-foreground">{referrer.name} viết về bạn:</p>
                <blockquote className="rounded-xl bg-muted/60 px-3 py-2.5 leading-relaxed break-words whitespace-pre-line">
                  {referrer.pitch}
                </blockquote>
              </div>
            ) : null}
            <div className="flex items-start gap-2.5">
              <Checkbox
                id="referral"
                checked={share}
                onCheckedChange={(v) => setShare(v === true)}
                className="mt-0.5"
              />
              <Label htmlFor="referral" className="block min-w-0 text-sm leading-relaxed font-normal wrap-anywhere">
                {referralConsent}
              </Label>
            </div>
            {referrer?.review ? (
              <p className="text-sm text-muted-foreground">
                Tích ô này thì sharejob.vn duyệt trước rồi mới chuyển hồ sơ, mục tiêu trong {reviewHours} giờ. Không
                tích thì hồ sơ tới thẳng nhà tuyển dụng và nhận xét này bị xoá.
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <Icon icon={InformationCircleIcon} size={18} className="mt-0.5 shrink-0" />
            <span>
              Bạn không phải trả phí để ứng tuyển. Nhà tuyển dụng là bên quyết định, sharejob.vn không đảm bảo kết quả.
            </span>
          </p>
          <Button
            type="submit"
            variant="brand"
            size="lg"
            aria-describedby={unanswered ? "unanswered" : undefined}
            disabled={pending || !consent || !consentText || unanswered}
          >
            <Icon icon={SentIcon} /> {pending ? "Đang nộp..." : "Nộp hồ sơ"}
          </Button>
        </div>
        {unanswered ? (
          <p id="unanswered" className="text-sm text-muted-foreground sm:text-right">
            Còn {missing} câu hỏi của nhà tuyển dụng chưa trả lời.
          </p>
        ) : null}
      </section>
    </form>
  );
}
