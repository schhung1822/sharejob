"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert02Icon, Cancel01Icon, SentIcon, Upload01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { Field, TextAreaField, TextField, useAction } from "@/app/admin/_components/client";
import { LOGO_ACCEPT, LOGO_MAX_UPLOAD_BYTES, LOGO_TOO_BIG_MESSAGE } from "@/lib/job-logo";
import { findPostingWarnings, type JobPostingForm } from "@/lib/job-posting";
import {
  JOB_LEVELS,
  JOB_LEVEL_LABELS,
  JOB_TYPES,
  JOB_TYPE_LABELS,
  resolveProvinces,
  type FieldOption,
  type ProvinceOption,
} from "@/lib/jobboard";
import { saveJobPostingAction } from "@/server/jobposting/actions";

/** Ô mô tả tự giãn theo nội dung nên cần đặt chiều cao tối thiểu. */
const TALL = "[&_textarea]:min-h-28";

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

/** Form đăng tin: phần bắt buộc ngắn gọn, mô tả chi tiết để tuỳ chọn. */
export function PostingForm({
  initial,
  postingId,
  fields,
  provinces,
  postingDays,
  applicationsEnabled = false,
  currentLogo = null,
}: {
  initial: JobPostingForm;
  postingId?: string;
  fields: FieldOption[];
  provinces: ProvinceOption[];
  postingDays: number;
  /** Cài đặt jobs.applicationsEnabled: tắt thì ẩn ô "Nhận hồ sơ qua sharejob.vn" và tin luôn phải có email hoặc đường dẫn nhận hồ sơ. */
  applicationsEnabled?: boolean;
  /** Địa chỉ ảnh logo đã lưu của tin đang sửa (chỉ chủ tin và quản trị viên xem được khi tin chưa hiển thị công khai). */
  currentLogo?: string | null;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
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
    setErrors(({ [key]: _fixed, ...rest }) => rest);
  }
  const text = (key: keyof JobPostingForm) => ({
    id: key,
    value: String(form[key]),
    error: errors[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, e.target.value as never),
  });

  const toNumber = (v: string) =>
    v.trim() && Number.isFinite(Number(v.replace(",", "."))) ? Number(v.replace(",", ".")) : null;
  const warnings = findPostingWarnings({
    ...form,
    salaryMin: form.negotiable ? null : toNumber(form.salaryMin),
    salaryMax: form.negotiable ? null : toNumber(form.salaryMax),
  });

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

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const fd = new FormData();
    // Công tắc tổng tắt: ô bị ẩn nên luôn gửi "không" (máy chủ cũng tự kiểm tra lại)
    const accept = applicationsEnabled && form.acceptApplications;
    fd.set("data", JSON.stringify({ ...form, acceptApplications: accept, receiverDuty: accept && form.receiverDuty }));
    if (postingId) fd.set("id", postingId);
    if (logo) {
      fd.set("logoChange", "set");
      fd.set("logo", logo.file);
    } else if (removeLogo) fd.set("logoChange", "remove");
    const r = await run(() => saveJobPostingAction(fd), { refresh: false });
    if (r.ok) {
      router.push("/app/tin-tuyen-dung");
      router.refresh();
      return;
    }
    setErrors(r.fieldErrors ?? {});
    const first = Object.keys(r.fieldErrors ?? {})[0]?.split(".")[0];
    if (first) document.getElementById(first)?.focus();
  }

  const chosen = resolveProvinces(form.provinceSlugs, provinces);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <Panel title="Vị trí cần tuyển">
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="Tên vị trí" placeholder="Nhân viên kinh doanh B2B" maxLength={120} {...text("title")} />
          <TextField label="Số lượng cần tuyển" inputMode="numeric" {...text("headcount")} />
          <TextField label="Tên công ty" maxLength={120} autoComplete="organization" {...text("companyName")} />
          <TextField
            label="Website hoặc fanpage công ty"
            placeholder="https://..."
            inputMode="url"
            hint="Hiển thị công khai trên tin và dùng để xác minh công ty trước khi duyệt."
            {...text("companyWebsite")}
          />
        </div>
      </Panel>

      <Panel
        title="Logo công ty"
        description="Không bắt buộc. Tin có logo dễ được ứng viên chú ý hơn. Logo hiển thị công khai cùng tin sau khi được duyệt."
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
                <input
                  ref={logoInput}
                  id="logo"
                  aria-label="File logo công ty"
                  type="file"
                  accept={LOGO_ACCEPT}
                  className="sr-only"
                  onChange={pickLogo}
                  aria-invalid={errors.logo ? true : undefined}
                  aria-describedby={errors.logo ? "logo-error" : "logo-hint"}
                />
                <Button type="button" variant="outline" size="sm" onClick={() => logoInput.current?.click()}>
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
          <p className="text-sm text-muted-foreground">
            Chỉ dùng logo của công ty, không dùng ảnh chân dung. Bạn xác nhận có quyền sử dụng logo này khi tích ô xác
            nhận ở cuối form.
          </p>
        </div>
      </Panel>

      <Panel title="Mức lương và nơi làm việc">
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              label="Lương thấp nhất (triệu/tháng)"
              inputMode="decimal"
              placeholder="12"
              disabled={form.negotiable}
              {...text("salaryMin")}
            />
            <TextField
              label="Lương cao nhất (triệu/tháng)"
              inputMode="decimal"
              placeholder="18"
              disabled={form.negotiable}
              {...text("salaryMax")}
            />
          </div>
          <CheckRow id="negotiable" checked={form.negotiable} onChange={(v) => set("negotiable", v)}>
            Thoả thuận (không công bố mức lương)
          </CheckRow>
          <div className="grid gap-4 md:grid-cols-2">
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
                  <ul className="flex flex-wrap gap-1.5">
                    {chosen.map((p) => (
                      <li key={p.slug}>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          aria-label={`Bỏ ${p.name}`}
                          onClick={() =>
                            set(
                              "provinceSlugs",
                              form.provinceSlugs.filter((s) => s !== p.slug),
                            )
                          }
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
              hint="Địa chỉ này hiện công khai và có thể được đánh dấu trên bản đồ việc làm. Đừng nhập nhà riêng nếu bạn không muốn công khai."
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
            <TextField
              label="Số năm kinh nghiệm tối thiểu"
              inputMode="numeric"
              hint="Nhập 0 nếu không yêu cầu."
              {...text("experienceYears")}
            />
          </div>
        </div>
      </Panel>

      <Panel
        title="Yêu cầu và mô tả"
        description="Không bắt buộc, nhưng tin rõ ràng được ứng viên quan tâm hơn. Mỗi ý một dòng."
      >
        <div className="flex flex-col gap-4">
          <TextAreaField label="Vài yêu cầu chính" className={TALL} maxLength={3000} {...text("requirements")} />
          <TextAreaField label="Mô tả công việc" className={TALL} maxLength={5000} {...text("description")} />
          <TextAreaField label="Quyền lợi" className={TALL} maxLength={3000} {...text("benefits")} />
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              label="Kỹ năng"
              placeholder="Excel, đàm phán, tiếng Anh"
              hint="Cách nhau bằng dấu phẩy."
              maxLength={300}
              {...text("skills")}
            />
            <TextField
              label="Thời gian làm việc"
              placeholder="Thứ Hai - thứ Sáu, 8:30 - 17:30"
              maxLength={160}
              {...text("workingTime")}
            />
          </div>
          <TextField
            label="Link tin tuyển dụng cũ"
            placeholder="https://..."
            inputMode="url"
            hint="Đã đăng ở nơi khác? Dán link để người duyệt đối chiếu."
            {...text("sourceUrl")}
          />
        </div>
      </Panel>

      <Panel
        title="Ứng viên nộp hồ sơ thế nào"
        description={
          applicationsEnabled
            ? "Email và đường dẫn hiển thị công khai trên tin. Nhập ít nhất một ô, hoặc chọn nhận hồ sơ ngay trên sharejob.vn."
            : "Thông tin ở đây hiển thị công khai trên tin. Nhập ít nhất một ô."
        }
      >
        <div className="flex flex-col gap-4">
          {applicationsEnabled ? (
            <div className="flex flex-col gap-1.5 rounded-2xl bg-muted/50 p-4">
              <CheckRow
                id="acceptApplications"
                checked={form.acceptApplications}
                onChange={(v) => {
                  set("acceptApplications", v);
                  // Bỏ nhận hồ sơ thì cam kết cũng hết: lần sau tích lại phải xác nhận lại
                  if (!v) set("receiverDuty", false);
                }}
                error={errors.acceptApplications}
              >
                <span className="font-semibold">Nhận hồ sơ qua sharejob.vn</span>
              </CheckRow>
              <p className="pl-6.5 text-xs text-muted-foreground">
                Ứng viên nộp CV ngay trên tin của bạn. Bạn xem và xử lý hồ sơ ngay trên sharejob.vn, không cần gửi qua
                email. Hồ sơ chứa dữ liệu cá nhân của ứng viên: bạn chỉ dùng để tuyển dụng cho đúng tin này.
              </p>
              {form.acceptApplications ? (
                <div className="mt-2 flex flex-col gap-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <TextField
                      label="Mã số thuế doanh nghiệp"
                      placeholder="0101234567"
                      inputMode="numeric"
                      maxLength={20}
                      hint="10 số (hoặc 13 số nếu là đơn vị phụ thuộc). Không nhập mã số thuế cá nhân vì trùng số CCCD."
                      {...text("taxCode")}
                    />
                    <TextField
                      label="Tên pháp lý của doanh nghiệp"
                      placeholder="Công ty TNHH Ví Dụ"
                      maxLength={160}
                      hint="Đúng như giấy đăng ký kinh doanh."
                      {...text("legalName")}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Quản trị viên đối chiếu hai thông tin này với đăng ký kinh doanh. Chỉ doanh nghiệp đã xác minh mới
                    nhận và xem được hồ sơ ứng viên; đổi mã số thuế hoặc tên pháp lý thì phải xác minh lại.
                  </p>
                  <CheckRow
                    id="receiverDuty"
                    checked={form.receiverDuty}
                    onChange={(v) => set("receiverDuty", v)}
                    error={errors.receiverDuty}
                  >
                    Tôi hiểu hồ sơ ứng viên là dữ liệu cá nhân. Tôi chỉ dùng để xét tuyển cho đúng tin này, giữ bảo mật,
                    không chuyển cho bên khác, không dùng để quảng cáo hay bán lại, xoá khi hết nhu cầu hoặc khi ứng
                    viên rút hồ sơ, và báo ngay cho sharejob.vn khi để lộ dữ liệu. Tôi đã đọc mục 4b.7 và 4c{" "}
                    <Link
                      href="/dieu-khoan#4b-dang-tin-tuyen-dung"
                      target="_blank"
                      className="font-medium text-primary hover:underline"
                    >
                      Điều khoản dịch vụ
                    </Link>
                    .
                  </CheckRow>
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              label="Email nhận hồ sơ"
              type="email"
              placeholder="tuyendung@congty.vn"
              hint="Nên dùng email chung của bộ phận tuyển dụng."
              {...text("applyEmail")}
            />
            <TextField
              label="Hoặc đường dẫn nộp hồ sơ"
              placeholder="https://..."
              inputMode="url"
              {...text("applyUrl")}
            />
          </div>
        </div>
      </Panel>

      {warnings.length ? (
        <section role="status" className="flex gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-5 text-sm">
          <Icon icon={Alert02Icon} size={20} className="mt-0.5 shrink-0 text-warning-foreground" />
          <div className="flex flex-col gap-1.5">
            <p className="font-semibold">Bạn nên xem lại trước khi gửi - tin như vậy có thể bị từ chối</p>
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

      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
        <CheckRow
          id="confirmed"
          checked={form.confirmed}
          onChange={(v) => set("confirmed", v)}
          error={errors.confirmed}
        >
          Tôi có quyền đăng tin cho công ty này, thông tin là đúng sự thật và không thu bất kỳ khoản phí nào của ứng
          viên. Nếu có tải logo, tôi có quyền sử dụng logo đó. Email liên hệ trong tin (nếu là email của một cá nhân) đã
          được chủ email đồng ý hiển thị công khai. Tôi đã đọc{" "}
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
          Tôi đồng ý để nội dung tin, gồm email hoặc đường dẫn nhận hồ sơ và logo (nếu có), hiển thị công khai trên
          internet theo{" "}
          <Link href="/bao-mat" target="_blank" className="font-medium text-primary hover:underline">
            Chính sách bảo mật
          </Link>
          .
        </CheckRow>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Đăng tin miễn phí. Sau khi được duyệt, tin hiển thị {postingDays} ngày.
          </p>
          <Button type="submit" variant="brand" size="lg" disabled={pending}>
            <Icon icon={SentIcon} /> {pending ? "Đang gửi..." : "Gửi duyệt tin"}
          </Button>
        </div>
      </div>
    </form>
  );
}
