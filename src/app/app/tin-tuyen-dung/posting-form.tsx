"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Add01Icon, Alert02Icon, Cancel01Icon, SentIcon, Upload01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { RichTextEditor } from "@/components/rich-text-editor";
import { Field, TextField, useAction } from "@/app/admin/_components/client";
import { BUSINESS_TYPE_LABELS, BUSINESS_TYPES, type BusinessType } from "@/lib/identity-id";
import { LOGO_ACCEPT, LOGO_MAX_UPLOAD_BYTES, LOGO_TOO_BIG_MESSAGE } from "@/lib/job-logo";
import { formatNumber } from "@/lib/format";
import { SCREENING_QUESTION_MAX, checkScreeningQuestion } from "@/lib/hiring";
import { descriptionLength, findPostingWarnings, type JobPostingForm, type LevelThresholds } from "@/lib/job-posting";
import {
  JOB_LEVELS,
  JOB_LEVEL_LABELS,
  JOB_TYPES,
  JOB_TYPE_LABELS,
  resolveProvinces,
  type FieldOption,
  type ProvinceOption,
} from "@/lib/jobboard";
import { AiDraftBox } from "./ai-draft-box";
import { saveJobPostingAction } from "@/server/jobposting/actions";
import { firePixelsAt } from "@/components/tracking/track";
import type { saveOnBehalfPostingAction } from "@/server/recruiting/managed";

/** Ô đi cùng nhau: lỗi của một ô có thể do ô kia (mức lương thấp nhất / cao nhất). */
const LINKED_ERRORS: Partial<Record<keyof JobPostingForm, string[]>> = {
  negotiable: ["salaryMin", "salaryMax"],
  salaryMin: ["salaryMax"],
  salaryMax: ["salaryMin"],
};

function SelectField({
  id,
  label,
  value,
  onChange,
  options,
  placeholder,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  error?: string;
}) {
  return (
    <Field id={id} label={label} error={error}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          className="w-full data-[size=default]:h-10"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function CheckRow({
  id,
  checked,
  onChange,
  error,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start gap-2.5">
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(v) => onChange(v === true)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-0.5"
        />
        <Label htmlFor={id} className="block text-sm leading-relaxed font-normal">
          {children}
        </Label>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export type PostingFormAdmin = {
  /** Action đăng tin hộ, do trang quản trị truyền vào để form của người đăng không kéo theo mã quản trị. */
  save: typeof saveOnBehalfPostingAction;
  /** Khối riêng của quản trị viên, đặt đầu cột lớn. `fill` để điền sẵn ô của tin từ doanh nghiệp đã có. */
  panels: (ctx: {
    errors: Record<string, string>;
    form: JobPostingForm;
    fill: (patch: Partial<JobPostingForm>) => void;
    /** Sửa một ô trong khối của quản trị viên thì bỏ lỗi đỏ của ô đó */
    clearError: (key: string) => void;
  }) => React.ReactNode;
  /** Dữ liệu phần đăng hộ gửi kèm */
  values: (form: JobPostingForm) => Record<string, unknown>;
};

/** Form đăng tin: phần bắt buộc ngắn gọn; mô tả công việc cần đủ số ký tự tối thiểu, yêu cầu và quyền lợi để tuỳ chọn. */
export function PostingForm({
  initial,
  postingId,
  fields,
  provinces,
  postingDays,
  householdOpen = false,
  currentLogo = null,
  copyFrom,
  screeningMax = 0,
  aiDraft = false,
  aiDraftLink = false,
  descriptionMin = 0,
  thresholds,
  admin,
}: {
  initial: JobPostingForm;
  postingId?: string;
  fields: FieldOption[];
  provinces: ProvinceOption[];
  postingDays: number;
  /** Bước xác minh hộ kinh doanh (số CCCD của chủ hộ) đang mở: cho chọn loại hình Hộ kinh doanh ở khối nhận hồ sơ. */
  householdOpen?: boolean;
  /** Địa chỉ ảnh logo đã lưu của tin đang sửa (chỉ chủ tin và quản trị viên xem được khi tin chưa hiển thị công khai). */
  currentLogo?: string | null;
  /** Mã tin gốc khi nhân bản: tin mới mang theo logo của tin gốc (máy chủ kiểm tra tin gốc là của người này). */
  copyFrom?: string;
  /** Số câu hỏi sàng lọc tối đa; 0 = không dùng (đóng ở Admin hoặc văn bản pháp lý chưa công bố). */
  screeningMax?: number;
  /** Ngưỡng cảnh báo cấp bậc lệch lương / kinh nghiệm theo Admin › Cài đặt. */
  /** Hiện ô "AI viết nháp" (đang bật và có nhà cung cấp AI) */
  aiDraft?: boolean;
  /** Trong ô "AI viết nháp" có thêm ô dán link website hoặc tin cũ (công tắc bật và Chính sách bảo mật đã nói về việc này). */
  aiDraftLink?: boolean;
  /** Số ký tự tối thiểu của mô tả công việc (Admin › Cài đặt › Tin tuyển dụng); 0 = không bắt buộc. Máy chủ kiểm tra lại. */
  descriptionMin?: number;
  thresholds?: LevelThresholds;
  /** Quản trị viên đăng tin hộ doanh nghiệp: thêm khối riêng, không có ô cam kết của người đăng. */
  admin?: PostingFormAdmin;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [draftVersion, setDraftVersion] = React.useState(0);
  const [form, setForm] = React.useState(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  // Logo: file vừa chọn (chỉ xem trước ở trình duyệt, máy chủ mới chuẩn hoá) hoặc đánh dấu xoá logo đã lưu
  const [logo, setLogo] = React.useState<{ file: File; url: string } | null>(null);
  const [removeLogo, setRemoveLogo] = React.useState(false);
  const logoInput = React.useRef<HTMLInputElement>(null);
  const logoNow = React.useRef(logo);
  React.useEffect(() => {
    logoNow.current = logo;
  }, [logo]);
  React.useEffect(
    () => () => {
      if (logoNow.current) URL.revokeObjectURL(logoNow.current.url);
    },
    [],
  );
  const logoSrc = logo?.url ?? (removeLogo ? null : currentLogo);

  function set<K extends keyof JobPostingForm>(key: K, value: JobPostingForm[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    // Sửa một ô cũng làm hết lỗi của các ô đi cùng (vd tích "Thoả thuận" thì lỗi mức lương không còn đúng)
    const cleared = new Set<string>([key, ...(LINKED_ERRORS[key] ?? [])]);
    setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !cleared.has(k))));
  }
  const text = (key: keyof JobPostingForm) => ({
    id: key,
    value: String(form[key]),
    error: errors[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, e.target.value as never),
  });

  const toNumber = (v: string) =>
    v.trim() && Number.isFinite(Number(v.replace(",", "."))) ? Number(v.replace(",", ".")) : null;
  const warnings = findPostingWarnings(
    {
      ...form,
      salaryMin: form.negotiable ? null : toNumber(form.salaryMin),
      salaryMax: form.negotiable ? null : toNumber(form.salaryMax),
      experienceYears: toNumber(form.experienceYears),
    },
    thresholds,
  );

  function pickLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // chọn lại đúng file cũ vẫn kích hoạt sự kiện
    if (!file) return;
    // Máy chủ mới là nơi quyết định theo nội dung file; ở đây chỉ báo lỗi sớm các trường hợp rõ ràng
    if (file.size > LOGO_MAX_UPLOAD_BYTES) return void setErrors((x) => ({ ...x, logo: LOGO_TOO_BIG_MESSAGE }));
    if (file.type && !LOGO_ACCEPT.split(",").includes(file.type))
      return void setErrors((x) => ({ ...x, logo: "Logo cần là ảnh PNG, JPG hoặc WebP." }));
    if (logo) URL.revokeObjectURL(logo.url);
    setLogo({ file, url: URL.createObjectURL(file) });
    setRemoveLogo(false);
    setErrors(({ logo: _fixed, ...rest }) => rest);
  }

  function dropLogo() {
    if (logo) URL.revokeObjectURL(logo.url);
    setLogo(null);
    // Có logo đã lưu thì đánh dấu xoá khi gửi tin; chỉ mới chọn file chưa gửi thì bỏ file là đủ
    setRemoveLogo(Boolean(currentLogo));
    setErrors(({ logo: _fixed, ...rest }) => rest);
  }

  // Máy chủ bỏ ô trống và ô trùng trước khi đánh số nên lỗi của từng ô được xét lại ở đây, theo đúng ô trên form
  const questionProblems = form.screeningQuestions.map((q) =>
    errors.screeningQuestions && q.trim() ? checkScreeningQuestion(q.trim()) : null,
  );
  const questionId = (i: number) => (i === 0 ? "screeningQuestions" : `screeningQuestions-${i}`);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const fd = new FormData();
    fd.set("data", JSON.stringify(form));
    if (postingId) fd.set("id", postingId);
    if (logo) {
      fd.set("logoChange", "set");
      fd.set("logo", logo.file);
    } else if (removeLogo) fd.set("logoChange", "remove");
    else if (!postingId && copyFrom) fd.set("copyLogoFrom", copyFrom);
    if (admin) fd.set("behalf", JSON.stringify(admin.values(form)));
    const r = await run<{ id: string; published?: boolean; eventId?: string | null }>(
      () => (admin ? admin.save(fd) : saveJobPostingAction(fd)),
      { refresh: false },
    );
    if (r.ok) {
      // Máy chủ chỉ trả mã sự kiện cho tin mới và khi sự kiện được phép gửi cho nền tảng đo lường
      // (bắn ở trang danh sách, không ở trang soạn tin có mã tin gốc trên URL)
      if (r.data?.eventId) firePixelsAt("/app/tin-tuyen-dung", "job_posting_submitted", r.data.eventId);
      // Đăng hộ: tin chờ doanh nghiệp xác minh nằm ở tab Chờ duyệt, không phải tab Đang hiển thị
      const waiting = r.data && typeof r.data === "object" && "published" in r.data && r.data.published === false;
      const adminList = `/admin/tin-tuyen-dung?status=${waiting ? "PENDING" : "PUBLISHED"}`;
      router.push(admin ? adminList : "/app/tin-tuyen-dung");
      router.refresh();
      return;
    }
    setErrors(r.fieldErrors ?? {});
    // Đưa con trỏ về ô lỗi đứng đầu trên trang (không phải ô đứng đầu trong thứ tự kiểm tra của máy chủ)
    const targets = [...new Set(Object.keys(r.fieldErrors ?? {}).map((k) => k.split(".")[0]))]
      .map((id) => {
        if (id !== "screeningQuestions") return id ? document.getElementById(id) : null;
        const bad = form.screeningQuestions.findIndex((q) => q.trim() && checkScreeningQuestion(q.trim()));
        return document.getElementById(questionId(Math.max(0, bad)));
      })
      .filter((el): el is HTMLElement => el !== null);
    targets.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    targets[0]?.focus();
  }

  const chosen = resolveProvinces(form.provinceSlugs, provinces);
  const descriptionHave = descriptionLength(form.description);
  const descriptionHint =
    descriptionMin > 0
      ? descriptionHave >= descriptionMin
        ? `Bắt buộc, tối thiểu ${formatNumber(descriptionMin)} ký tự (đã đủ).`
        : `Bắt buộc, tối thiểu ${formatNumber(descriptionMin)} ký tự (còn thiếu ${formatNumber(descriptionMin - descriptionHave)}).`
      : undefined;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Cột lớn: tên tin, nội dung, cách nộp hồ sơ. Thứ tự trong mã = thứ tự Tab = thứ tự đọc. */}
        <div className="flex min-w-0 flex-col gap-5">
          {admin?.panels({
            errors,
            form,
            fill: (patch) => {
              setForm((f) => ({ ...f, ...patch }));
              setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !(k in patch))));
            },
            clearError: (key) => setErrors(({ [key]: _fixed, ...rest }) => rest),
          })}
          <Panel title="Vị trí cần tuyển">
            <div className="flex flex-col gap-4">
              <Field id="title" label="Tên vị trí" error={errors.title}>
                <Input
                  id="title"
                  value={form.title}
                  onChange={(e) => set("title", e.target.value)}
                  placeholder="Nhân viên kinh doanh B2B"
                  maxLength={120}
                  aria-invalid={errors.title ? true : undefined}
                  className="h-12 text-base font-medium sm:text-lg md:text-lg"
                />
              </Field>
              <div className="grid gap-4 md:grid-cols-2">
                <TextField label="Tên công ty" maxLength={120} autoComplete="organization" {...text("companyName")} />
                <TextField
                  label="Website hoặc fanpage công ty"
                  placeholder="https://..."
                  inputMode="url"
                  hint={
                    admin
                      ? "Hiển thị công khai trên tin."
                      : "Hiển thị công khai trên tin và dùng để xác minh công ty trước khi duyệt."
                  }
                  {...text("companyWebsite")}
                />
              </div>
            </div>
          </Panel>

          <Panel
            title="Nội dung tin"
            description={
              descriptionMin > 0
                ? "Mô tả công việc là bắt buộc để tin đủ rõ cho ứng viên; yêu cầu và quyền lợi không bắt buộc nhưng giúp tin được quan tâm hơn. Bấm nút trên thanh công cụ để in đậm, tạo tiêu đề nhỏ hoặc danh sách. Giới hạn ký tự tính cả ký hiệu định dạng."
                : "Không bắt buộc, nhưng tin rõ ràng được ứng viên quan tâm hơn. Bấm nút trên thanh công cụ để in đậm, tạo tiêu đề nhỏ hoặc danh sách. Giới hạn ký tự tính cả ký hiệu định dạng."
            }
          >
            <div className="flex flex-col gap-6">
              {aiDraft ? (
                <AiDraftBox
                  job={{
                    title: form.title,
                    fieldSlug: form.fieldSlug,
                    level: form.level,
                    type: form.type,
                    provinceSlugs: form.provinceSlugs,
                    experienceYears: form.experienceYears,
                  }}
                  linkEnabled={aiDraftLink}
                  companyWebsite={form.companyWebsite}
                  hasContent={Boolean(form.description.trim() || form.requirements.trim())}
                  used={Boolean(form.aiAssisted)}
                  onDraft={(draft) => {
                    setForm((f) => ({
                      ...f,
                      description: draft.description || f.description,
                      requirements: draft.requirements || f.requirements,
                      benefits: draft.benefits || f.benefits,
                      aiAssisted: true,
                    }));
                    // Trình soạn thảo chỉ đọc giá trị lúc mở: mở lại để hiện bản nháp
                    setDraftVersion((v) => v + 1);
                    setErrors(({ description: _d, requirements: _r, benefits: _b, ...rest }) => rest);
                  }}
                />
              ) : null}
              <RichTextEditor
                key={`description-${draftVersion}`}
                id="description"
                label="Mô tả công việc"
                placeholder="Công việc hằng ngày, phạm vi phụ trách, người làm việc cùng..."
                hint={descriptionHint}
                maxLength={5000}
                minHeightClass="min-h-40"
                value={form.description}
                onChange={(v) => set("description", v)}
                error={errors.description}
              />
              <RichTextEditor
                key={`requirements-${draftVersion}`}
                id="requirements"
                label="Yêu cầu ứng viên"
                placeholder="Kinh nghiệm, kỹ năng, bằng cấp cần có..."
                maxLength={3000}
                value={form.requirements}
                onChange={(v) => set("requirements", v)}
                error={errors.requirements}
              />
              <RichTextEditor
                key={`benefits-${draftVersion}`}
                id="benefits"
                label="Quyền lợi"
                placeholder="Lương thưởng, bảo hiểm, đào tạo, môi trường làm việc..."
                maxLength={3000}
                value={form.benefits}
                onChange={(v) => set("benefits", v)}
                error={errors.benefits}
              />
            </div>
          </Panel>

          <Panel
            title={admin ? "Pháp nhân của doanh nghiệp" : "Hồ sơ ứng viên gửi về sharejob.vn"}
            description={
              admin
                ? "Ghi đúng theo giấy đăng ký kinh doanh. Ứng viên nộp CV ngay trên tin."
                : "Ứng viên nộp CV ngay trên tin của bạn. sharejob.vn chuyển hồ sơ vào Hộp thư hồ sơ và báo cho bạn qua email."
            }
          >
            <div className="flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">
                {admin
                  ? "Hồ sơ chứa dữ liệu cá nhân của ứng viên, chỉ dùng để tuyển dụng cho đúng tin này."
                  : "Hồ sơ chứa dữ liệu cá nhân của ứng viên, bạn chỉ dùng để tuyển dụng cho đúng tin này."}
              </p>
              {!admin && (householdOpen || form.businessType === "HOUSEHOLD") ? (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-1 text-sm font-medium">Loại hình</legend>
                  <RadioGroup
                    aria-label="Loại hình"
                    value={form.businessType}
                    onValueChange={(v) => set("businessType", v as BusinessType)}
                    className="grid gap-2 sm:grid-cols-2"
                  >
                    {BUSINESS_TYPES.map((t) => (
                      <Label
                        key={t}
                        htmlFor={`posting-type-${t}`}
                        className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-xl border bg-card px-3 py-2.5 font-normal"
                      >
                        <RadioGroupItem id={`posting-type-${t}`} value={t} />
                        {BUSINESS_TYPE_LABELS[t]}
                      </Label>
                    ))}
                  </RadioGroup>
                </fieldset>
              ) : null}
              <div className="grid gap-4 md:grid-cols-2">
                {form.businessType === "HOUSEHOLD" ? null : (
                  <TextField
                    label="Mã số thuế doanh nghiệp"
                    placeholder="0101234567"
                    inputMode="numeric"
                    maxLength={20}
                    hint="10 số (hoặc 13 số nếu là đơn vị phụ thuộc). Không nhập mã số thuế cá nhân vì trùng số CCCD."
                    {...text("taxCode")}
                  />
                )}
                <TextField
                  label={form.businessType === "HOUSEHOLD" ? "Tên hộ kinh doanh" : "Tên pháp lý của doanh nghiệp"}
                  placeholder={form.businessType === "HOUSEHOLD" ? "Hộ kinh doanh Nguyễn Văn A" : "Công ty TNHH Ví Dụ"}
                  maxLength={160}
                  hint={
                    form.businessType === "HOUSEHOLD"
                      ? "Đúng như giấy chứng nhận đăng ký hộ kinh doanh."
                      : "Đúng như giấy đăng ký kinh doanh."
                  }
                  {...text("legalName")}
                />
              </div>
              {form.businessType === "HOUSEHOLD" ? (
                <p className="text-xs text-muted-foreground">
                  Hộ kinh doanh được xác minh bằng số CCCD của chủ hộ. Bạn nhập số đó ở trang{" "}
                  <Link
                    href="/app/doanh-nghiep/xac-minh"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-primary underline underline-offset-4"
                  >
                    Xác minh doanh nghiệp
                  </Link>
                  , không nhập ở đây. Chỉ hộ kinh doanh đã xác minh mới nhận và xem được hồ sơ ứng viên.
                </p>
              ) : admin ? null : (
                <p className="text-xs text-muted-foreground">
                  Quản trị viên đối chiếu hai thông tin này với đăng ký kinh doanh. Chỉ doanh nghiệp đã xác minh mới
                  nhận và xem được hồ sơ ứng viên; đổi mã số thuế hoặc tên pháp lý thì phải xác minh lại.
                </p>
              )}
              {admin ? null : (
                <CheckRow
                  id="receiverDuty"
                  checked={form.receiverDuty}
                  onChange={(v) => set("receiverDuty", v)}
                  error={errors.receiverDuty}
                >
                  Tôi hiểu hồ sơ ứng viên là dữ liệu cá nhân. Tôi chỉ dùng để xét tuyển cho đúng tin này, giữ bảo mật,
                  không chuyển cho bên khác, không dùng để quảng cáo hay bán lại, xoá khi hết nhu cầu hoặc khi ứng viên
                  rút hồ sơ, và báo ngay cho sharejob.vn khi để lộ dữ liệu. Tôi đã đọc mục 4b.7 và 4c{" "}
                  <Link
                    href="/dieu-khoan#4b-dang-tin-tuyen-dung"
                    target="_blank"
                    className="font-medium text-primary hover:underline"
                  >
                    Điều khoản dịch vụ
                  </Link>
                  .
                </CheckRow>
              )}
            </div>
          </Panel>

          {screeningMax > 0 ? (
            <Panel
              title="Câu hỏi sàng lọc (không bắt buộc)"
              description={`Ứng viên phải trả lời khi nộp hồ sơ. Tối đa ${screeningMax} câu, mỗi câu nên hỏi một việc.`}
            >
              <div className="flex flex-col gap-3">
                {form.screeningQuestions.map((q, i) => (
                  <div key={i} className="flex flex-col gap-1.5">
                    <Label htmlFor={questionId(i)}>Câu hỏi {i + 1}</Label>
                    <div className="flex items-start gap-2">
                      <Input
                        id={questionId(i)}
                        value={q}
                        maxLength={SCREENING_QUESTION_MAX}
                        placeholder="Ví dụ: Bạn đã bán hàng bao lâu?"
                        aria-invalid={questionProblems[i] ? true : undefined}
                        aria-describedby={questionProblems[i] ? `${questionId(i)}-error` : "screening-hint"}
                        className="h-10"
                        onChange={(e) =>
                          set(
                            "screeningQuestions",
                            form.screeningQuestions.map((x, j) => (j === i ? e.target.value : x)),
                          )
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-lg"
                        aria-label={`Xoá câu hỏi ${i + 1}`}
                        onClick={() => {
                          set(
                            "screeningQuestions",
                            form.screeningQuestions.filter((_, j) => j !== i),
                          );
                          requestAnimationFrame(() => document.getElementById("add-question")?.focus());
                        }}
                      >
                        <Icon icon={Cancel01Icon} />
                      </Button>
                    </div>
                    {questionProblems[i] ? (
                      <p id={`${questionId(i)}-error`} role="alert" className="text-xs text-destructive">
                        {questionProblems[i]}
                      </p>
                    ) : null}
                  </div>
                ))}
                {errors.screeningQuestions && !questionProblems.some(Boolean) ? (
                  <p role="alert" className="text-xs text-destructive">
                    {errors.screeningQuestions}
                  </p>
                ) : null}
                <div>
                  <Button
                    id="add-question"
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={form.screeningQuestions.length >= screeningMax}
                    onClick={() => {
                      const next = form.screeningQuestions.length;
                      set("screeningQuestions", [...form.screeningQuestions, ""]);
                      requestAnimationFrame(() => document.getElementById(questionId(next))?.focus());
                    }}
                  >
                    <Icon icon={Add01Icon} /> Thêm câu hỏi
                  </Button>
                </div>
                <p id="screening-hint" className="text-xs text-muted-foreground">
                  Chỉ hỏi về công việc: kinh nghiệm, kỹ năng, thời gian đi làm. Không hỏi giới tính, tuổi, ngoại hình,
                  hôn nhân, con cái, sức khoẻ, tôn giáo, quê quán, giấy tờ hay tài khoản ngân hàng.{" "}
                  {admin ? "Đọc kỹ từng câu trước khi đăng." : "Câu hỏi được duyệt cùng nội dung tin."}
                </p>
              </div>
            </Panel>
          ) : null}
        </div>

        {/* Cột nhỏ: các thông tin ngắn của tin (lương, nơi làm việc, cấp bậc...) và logo. */}
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Thông tin ứng tuyển" bodyClassName="p-5">
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  label="Lương thấp nhất"
                  inputMode="decimal"
                  placeholder="12"
                  disabled={form.negotiable}
                  aria-describedby={errors.salaryMin ? "salaryMin-error salary-unit" : "salary-unit"}
                  {...text("salaryMin")}
                />
                <TextField
                  label="Lương cao nhất"
                  inputMode="decimal"
                  placeholder="18"
                  disabled={form.negotiable}
                  aria-describedby={errors.salaryMax ? "salaryMax-error salary-unit" : "salary-unit"}
                  {...text("salaryMax")}
                />
                <p id="salary-unit" className="col-span-2 -mt-1.5 text-xs text-muted-foreground">
                  Đơn vị: triệu đồng mỗi tháng. Nên ghi khoảng lương: ứng viên thấy rõ mức lương sẽ dễ quyết định ứng
                  tuyển hơn, và tin hiện đầy đủ hơn trên Google Việc làm.
                </p>
              </div>
              <CheckRow id="negotiable" checked={form.negotiable} onChange={(v) => set("negotiable", v)}>
                Thoả thuận (không công bố mức lương)
              </CheckRow>
              {form.negotiable ? (
                <p role="note" className="-mt-2 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
                  Tin thoả thuận vẫn được đăng, nhưng ứng viên sẽ không thấy mức lương. Bạn nên nhập khoảng lương dự
                  kiến (ví dụ 12 - 15 triệu) để tin dễ được chú ý hơn.
                </p>
              ) : null}

              <Field id="provinceSlugs" label="Nơi làm việc" error={errors.provinceSlugs} hint="Chọn tối đa 5 nơi.">
                <div className="flex flex-col gap-2">
                  <Select
                    value=""
                    onValueChange={(v) => v && set("provinceSlugs", [...form.provinceSlugs, v])}
                    disabled={form.provinceSlugs.length >= 5}
                  >
                    <SelectTrigger
                      id="provinceSlugs"
                      className="w-full data-[size=default]:h-10"
                      aria-invalid={errors.provinceSlugs ? true : undefined}
                      aria-describedby={errors.provinceSlugs ? "provinceSlugs-error" : "provinceSlugs-hint"}
                    >
                      <SelectValue placeholder="Thêm tỉnh/thành" />
                    </SelectTrigger>
                    <SelectContent>
                      {provinces
                        .filter((p) => !form.provinceSlugs.includes(p.slug))
                        .map((p) => (
                          <SelectItem key={p.slug} value={p.slug}>
                            {p.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  {chosen.length ? (
                    <ul aria-label="Nơi làm việc đã chọn" className="flex flex-wrap gap-1.5">
                      {chosen.map((p) => (
                        <li key={p.slug}>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            aria-label={`Bỏ ${p.name}`}
                            onClick={() => {
                              set(
                                "provinceSlugs",
                                form.provinceSlugs.filter((s) => s !== p.slug),
                              );
                              // Nút vừa bấm biến mất: đưa con trỏ về ô chọn để người dùng bàn phím không bị mất chỗ
                              requestAnimationFrame(() => document.getElementById("provinceSlugs")?.focus());
                            }}
                          >
                            {p.name} <Icon icon={Cancel01Icon} />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </Field>
              <TextField
                label="Địa chỉ làm việc (không bắt buộc)"
                maxLength={200}
                hint="Hiện công khai và có thể được đánh dấu trên bản đồ việc làm. Đừng nhập nhà riêng nếu bạn không muốn công khai."
                {...text("address")}
              />

              <SelectField
                id="fieldSlug"
                label="Ngành"
                placeholder="Chọn ngành"
                value={form.fieldSlug}
                onChange={(v) => set("fieldSlug", v)}
                error={errors.fieldSlug}
                options={fields.map((f) => ({ value: f.slug, label: f.name }))}
              />
              <SelectField
                id="level"
                label="Cấp bậc"
                value={form.level}
                onChange={(v) => set("level", v as JobPostingForm["level"])}
                error={errors.level}
                options={JOB_LEVELS.map((l) => ({ value: l, label: JOB_LEVEL_LABELS[l] }))}
              />
              <SelectField
                id="type"
                label="Hình thức làm việc"
                value={form.type}
                onChange={(v) => set("type", v as JobPostingForm["type"])}
                error={errors.type}
                options={JOB_TYPES.map((t) => ({ value: t, label: JOB_TYPE_LABELS[t] }))}
              />
              <div className="grid grid-cols-2 items-start gap-3">
                <TextField label="Số lượng tuyển" inputMode="numeric" {...text("headcount")} />
                <TextField
                  label="Kinh nghiệm (năm)"
                  inputMode="numeric"
                  aria-describedby={
                    errors.experienceYears ? "experienceYears-error experience-note" : "experience-note"
                  }
                  {...text("experienceYears")}
                />
                <p id="experience-note" className="col-span-2 -mt-1.5 text-xs text-muted-foreground">
                  Nhập 0 ở ô kinh nghiệm nếu không yêu cầu.
                </p>
              </div>
              <TextField
                label="Thời gian làm việc"
                placeholder="Thứ Hai - thứ Sáu, 8:30 - 17:30"
                maxLength={160}
                {...text("workingTime")}
              />
              <TextField
                label="Kỹ năng"
                placeholder="Excel, đàm phán, tiếng Anh"
                hint="Cách nhau bằng dấu phẩy."
                maxLength={300}
                {...text("skills")}
              />
            </div>
          </Panel>

          <Panel
            title="Logo công ty"
            description={
              admin
                ? "Không bắt buộc. Hiển thị công khai cùng tin."
                : "Không bắt buộc. Hiển thị công khai cùng tin sau khi được duyệt."
            }
            bodyClassName="p-5"
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-4">
                <span className="flex size-20 shrink-0 items-center justify-center rounded-2xl border bg-logo-surface p-1.5">
                  {logoSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoSrc} alt="Logo công ty" className="size-full object-contain" />
                  ) : (
                    <span className="text-xs text-muted-foreground">Logo</span>
                  )}
                </span>
                <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex flex-wrap gap-2">
                    {/* Ô chọn file ẩn hẳn (không nhận Tab, không đọc): nút bên dưới mở nó và mang id, lỗi, mô tả */}
                    <input
                      ref={logoInput}
                      type="file"
                      accept={LOGO_ACCEPT}
                      className="sr-only"
                      tabIndex={-1}
                      aria-hidden="true"
                      onChange={pickLogo}
                    />
                    <Button
                      id="logo"
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-invalid={errors.logo ? true : undefined}
                      aria-describedby={errors.logo ? "logo-error" : "logo-hint"}
                      onClick={() => logoInput.current?.click()}
                    >
                      <Icon icon={Upload01Icon} /> {logoSrc ? "Đổi logo" : "Chọn logo"}
                    </Button>
                    {logoSrc ? (
                      <Button type="button" variant="ghost" size="sm" onClick={dropLogo}>
                        Xoá logo
                      </Button>
                    ) : null}
                  </div>
                  <p id="logo-hint" className="text-xs text-muted-foreground">
                    PNG, JPG hoặc WebP, tối đa 800 KB. Ảnh được đặt vừa ô vuông trên nền trắng.
                  </p>
                </div>
              </div>
              {errors.logo ? (
                <p id="logo-error" role="alert" className="text-xs text-destructive">
                  {errors.logo}
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                Chỉ dùng logo của công ty, không dùng ảnh chân dung.{" "}
                {admin
                  ? "Chỉ tải logo do chính doanh nghiệp cung cấp."
                  : "Bạn xác nhận có quyền sử dụng logo này khi tích ô xác nhận ở cuối form."}
              </p>
            </div>
          </Panel>

          {admin ? null : (
            <Panel title="Dành cho người duyệt" bodyClassName="p-5">
              <TextField
                label="Link tin tuyển dụng cũ"
                placeholder="https://..."
                inputMode="url"
                hint="Đã đăng ở nơi khác? Dán link để người duyệt đối chiếu."
                {...text("sourceUrl")}
              />
            </Panel>
          )}
        </div>
      </div>

      {/* Vùng thông báo luôn có trong trang để trình đọc màn hình đọc cảnh báo khi nó xuất hiện */}
      <div role="status" className="empty:hidden">
        {warnings.length ? (
          <section className="flex gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-5 text-sm">
            <Icon icon={Alert02Icon} size={20} className="mt-0.5 shrink-0 text-warning-foreground" />
            <div className="flex flex-col gap-1.5">
              <p className="font-semibold">
                {admin
                  ? "Kiểm tra lại trước khi đăng: tin của doanh nghiệp đã xác minh hiển thị ngay"
                  : "Bạn nên xem lại trước khi gửi - tin như vậy có thể bị từ chối"}
              </p>
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {warnings.map((w) => (
                  <li key={w.key}>
                    <strong className="font-semibold">{w.label}:</strong> {w.message}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
        {admin ? null : (
          <>
            <CheckRow
              id="confirmed"
              checked={form.confirmed}
              onChange={(v) => set("confirmed", v)}
              error={errors.confirmed}
            >
              Tôi có quyền đăng tin cho công ty này, thông tin là đúng sự thật và không thu bất kỳ khoản phí nào của ứng
              viên. Nếu có tải logo, tôi có quyền sử dụng logo đó. Nội dung tin không có email, số điện thoại hay thông
              tin cá nhân của người khác khi họ chưa đồng ý. Tôi đã đọc{" "}
              <Link
                href="/dieu-khoan#4b-dang-tin-tuyen-dung"
                target="_blank"
                className="font-medium text-primary hover:underline"
              >
                mục 4b của Điều khoản dịch vụ
              </Link>
              .
            </CheckRow>
            <CheckRow
              id="publicConsent"
              checked={form.publicConsent}
              onChange={(v) => set("publicConsent", v)}
              error={errors.publicConsent}
            >
              Tôi đồng ý để nội dung tin, gồm logo (nếu có), hiển thị công khai trên internet theo{" "}
              <Link href="/bao-mat" target="_blank" className="font-medium text-primary hover:underline">
                Chính sách bảo mật
              </Link>
              .
            </CheckRow>
          </>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {admin
              ? `Doanh nghiệp đã xác minh thì tin hiển thị ngay, trong ${postingDays} ngày.`
              : `Đăng tin miễn phí. Sau khi được duyệt, tin hiển thị ${postingDays} ngày.`}
          </p>
          <Button type="submit" variant="brand" size="lg" disabled={pending}>
            <Icon icon={SentIcon} /> {pending ? "Đang gửi..." : admin ? "Đăng tin tuyển hộ" : "Gửi duyệt tin"}
          </Button>
        </div>
      </div>
    </form>
  );
}
