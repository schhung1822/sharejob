"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Cancel01Icon,
  ImageUpload01Icon,
  SecurityCheckIcon,
  SparklesIcon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { ResponsiveDialog } from "@/components/dialogs";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Combobox } from "@/app/admin/_components/combobox";
import { Field, TextField } from "@/app/admin/_components/client";
import { SegmentedControl } from "@/app/admin/tri-thuc/_components/inputs";
import { ProvincePicker } from "@/app/admin/tri-thuc/_components/province-picker";
import type { KnowledgeOptions } from "@/app/admin/tri-thuc/_components/values";
import { KNOWLEDGE_ENTITY_LABELS, KNOWLEDGE_ENTITY_TYPES, type KnowledgeEntityType } from "@/server/knowledge/schema";
import {
  MIN_SOURCE_CHARS,
  SOURCE_INPUT_LABELS,
  SOURCE_KINDS,
  SOURCE_KIND_LABELS,
  SOURCE_RIGHTS_TEXT,
  type SourceInput,
  type SourceKind,
} from "@/server/knowledge/ingest-match";
import { ocrKnowledgeImages, submitKnowledgeSource } from "@/server/knowledge/ingest-actions";

const MAX_FILE = 5 * 1024 * 1024;
const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_IMAGES = 6;
const isImage = (f: File) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i.test(f.name);
const FILE_ACCEPT =
  ".txt,.pdf,.docx,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";

type Errors = Record<string, string>;

/**
 * Hộp thoại "Thêm nguồn": dán văn bản / tải file (.pdf .docx .txt) / ảnh chụp (OCR trên máy chủ, xem lại
 * trước khi gửi). Gợi ý ngành - vị trí - công ty giúp AI khớp đúng danh mục có sẵn.
 */
export function SourceFormDialog({
  open,
  onOpenChange,
  options,
  maxChars,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  options: Pick<KnowledgeOptions, "fields" | "roles" | "companies" | "provinces">;
  maxChars: number;
}) {
  const router = useRouter();
  const [input, setInput] = React.useState<SourceInput>("text");
  const [title, setTitle] = React.useState("");
  const [text, setText] = React.useState("");
  const [file, setFile] = React.useState<File | null>(null);
  const [ocring, setOcring] = React.useState(0);
  const [drag, setDrag] = React.useState(false);
  const [sourceUrl, setSourceUrl] = React.useState("");
  const [sourceKind, setSourceKind] = React.useState<SourceKind | "">("");
  const [fieldId, setFieldId] = React.useState("");
  const [roleId, setRoleId] = React.useState("");
  const [companyId, setCompanyId] = React.useState("");
  const [provinceId, setProvinceId] = React.useState("");
  const [types, setTypes] = React.useState<KnowledgeEntityType[]>([]);
  const [note, setNote] = React.useState("");
  const [rights, setRights] = React.useState(false);
  const [errors, setErrors] = React.useState<Errors>({});
  const [pending, setPending] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const imageRef = React.useRef<HTMLInputElement>(null);
  const chooseRef = React.useRef<HTMLButtonElement>(null);
  const refocusChoose = React.useRef(false);

  // Sau "Bỏ file": đưa con trỏ về nút "Chọn file" (nút bỏ file vừa biến mất).
  React.useEffect(() => {
    if (!file && refocusChoose.current) {
      refocusChoose.current = false;
      chooseRef.current?.focus();
    }
  }, [file]);

  React.useEffect(() => {
    if (!open) return;
    setInput("text");
    setTitle("");
    setText("");
    setFile(null);
    setSourceUrl("");
    setSourceKind("");
    setFieldId("");
    setRoleId("");
    setCompanyId("");
    setProvinceId("");
    setTypes([]);
    setNote("");
    setRights(false);
    setErrors({});
  }, [open]);

  const roles = React.useMemo(
    () => options.roles.filter((r) => !fieldId || r.fieldId === fieldId),
    [options.roles, fieldId],
  );

  async function readImages(list: File[]) {
    const all = list.filter(isImage);
    const imgs = all.slice(0, MAX_IMAGES);
    if (!imgs.length) return;
    if (all.length > MAX_IMAGES) toast.info(`Chỉ đọc ${MAX_IMAGES} ảnh đầu tiên.`);
    if (imgs.some((f) => f.size > MAX_IMAGE)) {
      toast.error("Mỗi ảnh tối đa 8MB.");
      return;
    }
    setInput("image");
    setOcring(imgs.length);
    const fd = new FormData();
    for (const f of imgs) fd.append("images", f);
    try {
      const r = await ocrKnowledgeImages(fd);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setText((prev) => (prev.trim() ? `${prev.trim()}\n\n${r.data.text}` : r.data.text));
      toast.success(
        r.data.confidence < 70
          ? "Đã đọc chữ từ ảnh, nhưng ảnh hơi mờ. Bạn kiểm tra kỹ nội dung nhé."
          : "Đã đọc chữ từ ảnh. Bạn kiểm tra lại nội dung trước khi gửi.",
      );
    } catch {
      toast.error("Không kết nối được máy chủ. Bạn thử lại nhé.");
    } finally {
      setOcring(0);
    }
  }

  function takeFiles(list: File[]) {
    if (!list.length) return;
    if (list.some(isImage)) {
      void readImages(list);
      return;
    }
    const f = list[0];
    if (f.size > MAX_FILE) {
      toast.error("File tối đa 5MB.");
      return;
    }
    setInput("file");
    setFile(f);
    setErrors((e) => ({ ...e, file: "" }));
  }

  const usesText = input !== "file";
  const tooLong = usesText && text.length > maxChars;

  /** Kiểm tra phía client để chỉ ra ngay trường còn thiếu (server vẫn kiểm tra lại). */
  function validate(): Errors {
    const e: Errors = {};
    if (input === "file") {
      if (!file) e.file = "Chọn file nguồn";
    } else if (text.trim().length < MIN_SOURCE_CHARS) {
      e.text = `Nguồn cần ít nhất ${MIN_SOURCE_CHARS} ký tự`;
    } else if (tooLong) {
      e.text = `Nguồn dài hơn ${formatNumber(maxChars)} ký tự - bạn chia thành nhiều nguồn nhỏ hơn`;
    }
    if (!sourceKind) e.sourceKind = "Chọn loại nguồn";
    if (!rights) e.rightsConfirmed = "Bạn cần xác nhận quyền sử dụng nguồn";
    return e;
  }

  const focusInvalid = () =>
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[role="dialog"] [aria-invalid="true"]')?.focus());
  const clearError = (k: string) => setErrors((e) => (e[k] ? { ...e, [k]: "" } : e));

  async function submit() {
    if (pending || ocring) return;
    const local = validate();
    if (Object.keys(local).length) {
      setErrors(local);
      focusInvalid();
      return;
    }
    setPending(true);
    const fd = new FormData();
    fd.set("kind", input);
    fd.set("title", title);
    if (input === "file" && file) fd.set("file", file);
    else fd.set("text", text);
    fd.set("sourceUrl", sourceUrl);
    fd.set("sourceKind", sourceKind);
    fd.set("rightsConfirmed", rights ? "true" : "false");
    fd.set("fieldId", fieldId);
    fd.set("roleId", roleId);
    fd.set("companyId", companyId);
    fd.set("provinceId", provinceId);
    for (const t of types) fd.append("types", t);
    fd.set("note", note);
    try {
      const r = await submitKnowledgeSource(fd);
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        toast.error(r.error);
        focusInvalid();
        return;
      }
      toast.success(
        r.data.redactions
          ? `${r.message ?? "Đã gửi nguồn."} Đã che ${formatNumber(r.data.redactions)} thông tin liên hệ.`
          : (r.message ?? "Đã gửi nguồn."),
      );
      onOpenChange(false);
      router.push(`/admin/tri-thuc/nhap-lieu/${r.data.id}`);
    } catch {
      toast.error("Không kết nối được máy chủ. Bạn thử lại nhé.");
    } finally {
      setPending(false);
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => !pending && onOpenChange(o)}
      title="Thêm nguồn"
      description="AI đọc nguồn và tạo bản nháp vị trí, công ty, tiêu chí, bố cục CV. Bạn duyệt từng bản trước khi xuất bản."
      className="sm:max-w-2xl"
      footer={
        <>
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)} disabled={pending}>
            Huỷ
          </Button>
          <Button variant="brand" size="lg" onClick={submit} disabled={pending || ocring > 0}>
            <Icon icon={SparklesIcon} /> {pending ? "Đang gửi..." : "Gửi cho AI"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pb-2">
        <TextField
          id="ks-title"
          label="Tiêu đề"
          value={title}
          error={errors.title}
          maxLength={160}
          placeholder="VD: Tin tuyển dụng Chuyên viên SEO - trang tuyển dụng công ty"
          hint="Để trống để dùng tên file, tên miền của link hoặc ngày nhập."
          onChange={(e) => setTitle(e.target.value)}
        />

        <div className="flex flex-col gap-3">
          <SegmentedControl
            label="Cách nhập nguồn"
            value={input}
            onChange={(v) => {
              setInput(v);
              if (v !== "file") setFile(null);
            }}
            options={(Object.keys(SOURCE_INPUT_LABELS) as SourceInput[]).map((k) => ({
              value: k,
              label: SOURCE_INPUT_LABELS[k],
            }))}
          />
          <div
            className={cn("rounded-2xl transition-shadow", drag && "ring-2 ring-primary/40 ring-offset-4")}
            onDragOver={(e) => {
              if (pending || ocring) return;
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              setDrag(false);
              if (pending || ocring || !e.dataTransfer.files.length) return;
              e.preventDefault();
              takeFiles(Array.from(e.dataTransfer.files));
            }}
          >
            {input === "file" ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed bg-muted/30 px-4 py-8 text-center">
                <input
                  ref={fileRef}
                  id="ks-file"
                  type="file"
                  accept={FILE_ACCEPT}
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(e) => {
                    takeFiles(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
                {file ? (
                  <span className="inline-flex max-w-full items-center gap-2 rounded-4xl border bg-card px-3 py-1.5 text-sm">
                    <span className="truncate">{file.name}</span>
                    <button
                      type="button"
                      aria-label="Bỏ file"
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setFile(null);
                        refocusChoose.current = true;
                      }}
                    >
                      <Icon icon={Cancel01Icon} />
                    </button>
                  </span>
                ) : (
                  <Button
                    ref={chooseRef}
                    type="button"
                    variant="outline"
                    size="lg"
                    aria-invalid={errors.file ? true : undefined}
                    aria-describedby={errors.file ? "ks-file-error" : undefined}
                    onClick={() => fileRef.current?.click()}
                  >
                    <Icon icon={Upload01Icon} /> Chọn file
                  </Button>
                )}
                <p className="text-xs text-muted-foreground">
                  Kéo thả hoặc chọn file .pdf, .docx, .txt ≤ 5MB. Số ký tự được kiểm tra sau khi đọc file (tối đa{" "}
                  {formatNumber(maxChars)}).
                </p>
                {errors.file ? (
                  <p id="ks-file-error" className="text-xs text-destructive" role="alert">
                    {errors.file}
                  </p>
                ) : null}
              </div>
            ) : (
              <Field
                id="ks-text"
                label={input === "image" ? "Chữ đọc được từ ảnh" : "Nội dung nguồn"}
                error={errors.text}
                hint={
                  input === "image"
                    ? "Ảnh được đọc chữ trên máy chủ, không lưu ảnh và không gửi ảnh cho AI. Bạn sửa chữ sai trước khi gửi."
                    : "Dán tin tuyển dụng, trang tuyển dụng, bài viết hướng dẫn viết CV... Có thể dán ảnh (Ctrl+V) để đọc chữ."
                }
              >
                <div className="flex items-center justify-end">
                  <span
                    id="ks-text-count"
                    className={cn("font-mono text-xs text-muted-foreground tabular", tooLong && "text-destructive")}
                  >
                    {formatNumber(text.length)}/{formatNumber(maxChars)} ký tự
                  </span>
                  <span className="sr-only" role="status">
                    {tooLong ? `Nguồn vượt giới hạn ${formatNumber(maxChars)} ký tự.` : ""}
                  </span>
                </div>
                <Textarea
                  id="ks-text"
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    clearError("text");
                  }}
                  aria-describedby={`ks-text-count ${errors.text ? "ks-text-error" : "ks-text-hint"}`}
                  onPaste={(e) => {
                    const imgs = Array.from(e.clipboardData.files).filter(isImage);
                    if (imgs.length) {
                      e.preventDefault();
                      void readImages(imgs);
                    }
                  }}
                  disabled={pending || ocring > 0}
                  aria-invalid={errors.text || tooLong ? true : undefined}
                  placeholder={input === "image" ? "Chọn hoặc dán ảnh để đọc chữ..." : "Dán nội dung nguồn vào đây..."}
                  className="min-h-48 resize-y"
                />
                {input === "image" ? (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      ref={imageRef}
                      type="file"
                      accept={IMAGE_ACCEPT}
                      multiple
                      className="sr-only"
                      tabIndex={-1}
                      aria-hidden="true"
                      id="ks-images"
                      onChange={(e) => {
                        void readImages(Array.from(e.target.files ?? []));
                        e.target.value = "";
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => imageRef.current?.click()}
                      disabled={pending || ocring > 0}
                    >
                      <Icon icon={ImageUpload01Icon} />
                      {ocring ? `Đang đọc chữ từ ${ocring} ảnh...` : "Chọn ảnh"}
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      PNG/JPG ≤ 8MB, tối đa {MAX_IMAGES} ảnh mỗi lần
                    </span>
                  </div>
                ) : null}
              </Field>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
          <TextField
            id="ks-url"
            label="Link nguồn"
            type="url"
            inputMode="url"
            value={sourceUrl}
            error={errors.sourceUrl}
            maxLength={500}
            placeholder="https://..."
            hint="Tuỳ chọn. Dùng làm nguồn tham khảo cho bản nháp công ty."
            onChange={(e) => setSourceUrl(e.target.value)}
          />
          <Field id="ks-kind" label="Loại nguồn (bắt buộc)" error={errors.sourceKind}>
            <Select
              value={sourceKind}
              onValueChange={(v) => {
                setSourceKind(v as SourceKind);
                clearError("sourceKind");
              }}
            >
              <SelectTrigger
                id="ks-kind"
                className="h-10 w-full"
                aria-invalid={errors.sourceKind ? true : undefined}
                aria-describedby={errors.sourceKind ? "ks-kind-error" : undefined}
              >
                <SelectValue placeholder="Chọn loại nguồn" />
              </SelectTrigger>
              <SelectContent>
                {SOURCE_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {SOURCE_KIND_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>

        <fieldset className="flex flex-col gap-4 rounded-2xl border p-4">
          <legend className="px-1 text-sm font-semibold">Gợi ý cho AI (tuỳ chọn)</legend>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Field id="ks-field" label="Ngành">
              <Combobox
                id="ks-field"
                value={fieldId}
                onChange={(v) => {
                  setFieldId(v);
                  if (v && options.roles.find((r) => r.id === roleId)?.fieldId !== v) setRoleId("");
                }}
                options={options.fields}
                allLabel="Để AI tự nhận diện"
              />
            </Field>
            <Field id="ks-role" label="Vị trí">
              <Combobox
                id="ks-role"
                value={roleId}
                onChange={(v) => {
                  setRoleId(v);
                  const r = options.roles.find((x) => x.id === v);
                  if (r) setFieldId(r.fieldId);
                }}
                options={roles}
                allLabel="Để AI tự nhận diện"
              />
            </Field>
            <Field id="ks-company" label="Công ty">
              <Combobox
                id="ks-company"
                value={companyId}
                onChange={setCompanyId}
                options={options.companies}
                allLabel="Để AI tự nhận diện"
              />
            </Field>
            <Field id="ks-province" label="Nơi làm việc">
              <ProvincePicker
                id="ks-province"
                value={provinceId}
                onChange={setProvinceId}
                provinces={options.provinces}
                leading={[{ value: "", label: "Để AI tự nhận diện" }]}
              />
            </Field>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium" id="ks-types-label">
              Loại tri thức cần trích
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-labelledby="ks-types-label">
              {KNOWLEDGE_ENTITY_TYPES.map((t) => {
                const on = types.includes(t);
                return (
                  <label
                    key={t}
                    htmlFor={`ks-type-${t}`}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-4xl border px-3 py-1.5 text-sm",
                      on ? "border-primary/40 bg-primary/5" : "hover:bg-muted/50",
                    )}
                  >
                    <Checkbox
                      id={`ks-type-${t}`}
                      checked={on}
                      onCheckedChange={(v) => setTypes((prev) => (v ? [...prev, t] : prev.filter((x) => x !== t)))}
                    />
                    {KNOWLEDGE_ENTITY_LABELS[t]}
                  </label>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">Không chọn = để AI trích mọi loại có trong nguồn.</p>
          </div>
          <Field id="ks-note" label="Ghi chú cho AI" error={errors.note}>
            <Textarea
              id="ks-note"
              value={note}
              maxLength={500}
              rows={2}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Chỉ lấy yêu cầu cho cấp Senior, bỏ phần phúc lợi."
            />
          </Field>
        </fieldset>

        <div className="flex flex-col gap-3 rounded-2xl bg-muted/50 p-4 text-xs text-muted-foreground">
          <p className="flex items-start gap-2">
            <Icon icon={SecurityCheckIcon} className="mt-px shrink-0 text-success-foreground" />
            <span>
              Email, số điện thoại, link trang cá nhân, số giấy tờ được che trước khi lưu và gửi AI. Họ tên người trong
              nguồn (người phỏng vấn, tác giả, nhân viên...) vẫn có thể tới nhà cung cấp AI - bạn xoá họ tên cá nhân
              khỏi nguồn trước khi gửi.
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="ks-rights" className="flex items-start gap-3 text-sm">
            <Checkbox
              id="ks-rights"
              checked={rights}
              onCheckedChange={(v) => {
                setRights(v === true);
                clearError("rightsConfirmed");
              }}
              aria-invalid={errors.rightsConfirmed ? true : undefined}
              aria-describedby={errors.rightsConfirmed ? "ks-rights-error" : undefined}
              className="mt-0.5"
            />
            <span>{SOURCE_RIGHTS_TEXT}</span>
          </label>
          {errors.rightsConfirmed ? (
            <p id="ks-rights-error" className="text-xs text-destructive" role="alert">
              {errors.rightsConfirmed}
            </p>
          ) : null}
        </div>
      </div>
    </ResponsiveDialog>
  );
}
