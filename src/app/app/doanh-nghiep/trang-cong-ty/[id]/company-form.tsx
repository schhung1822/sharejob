"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Add01Icon,
  Alert02Icon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  ArrowUpRight01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  CircleIcon,
  FloppyDiskIcon,
  ImageAdd01Icon,
  SentIcon,
  Upload01Icon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { Field, TextField, useAction } from "@/app/admin/_components/client";
import { PERK_ICONS } from "@/components/company/perk-icons";
import { ConfirmDialog, toastResult } from "@/components/dialogs";
import { CheckRow, SelectField } from "@/components/form-fields";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { RichTextEditor } from "@/components/rich-text-editor";
import { UnsavedLinkGuard } from "@/components/unsaved-link-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  COMPANY_PAGE_CONFIRM,
  COMPANY_PAGE_PUBLIC,
  LIMITS,
  PERK_LABELS,
  PERK_TYPES,
  SOCIALS,
  WORK_MODELS,
  WORK_MODEL_LABELS,
  companyImageUrl,
  companyWarnings,
  completeness,
  type CompanyForm,
  type CompanyPageStatus,
  type PerkType,
} from "@/lib/company-page";
import { EMPLOYER_SIZES } from "@/lib/employer-verify";
import { formatNumber } from "@/lib/format";
import { resolveProvinces, type FieldOption, type ProvinceOption } from "@/lib/jobboard";
import { cn } from "@/lib/utils";
import { deleteCompanyPageAction, saveCompanyPageAction, unpublishCompanyPageAction } from "@/server/company/actions";
import { useImageUpload } from "./image-picker";

type Pair = { title: string; text: string };

const focusSoon = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

/** Danh sách mục "tên + một câu" (giá trị cốt lõi, các bước tuyển dụng): thêm, xoá, đổi thứ tự. */
function PairList({
  id,
  noun,
  items,
  max,
  errors,
  titlePlaceholder,
  textPlaceholder,
  onChange,
}: {
  id: "values" | "steps";
  noun: string;
  items: Pair[];
  max: number;
  errors: Record<string, string>;
  titlePlaceholder: string;
  textPlaceholder: string;
  onChange: (next: Pair[]) => void;
}) {
  const patch = (i: number, p: Partial<Pair>) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const swap = (i: number, j: number) => {
    const next = [...items];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
    // Con trỏ đi theo mục vừa chuyển chỗ
    focusSoon(`${id}.${j}.title`);
  };
  return (
    <div className="flex flex-col gap-3">
      {items.length ? (
        <ol className="flex flex-col gap-3">
          {items.map((item, i) => (
            <li key={i} className="flex items-start gap-2 border-t pt-3 first:border-t-0 first:pt-0">
              <div className="grid min-w-0 flex-1 gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                {(["title", "text"] as const).map((k) => {
                  const key = `${id}.${i}.${k}`;
                  return (
                    <div key={k} className="flex flex-col gap-1.5">
                      <Input
                        id={key}
                        value={item[k]}
                        maxLength={k === "title" ? LIMITS.pairTitle : LIMITS.pairText}
                        placeholder={k === "title" ? titlePlaceholder : textPlaceholder}
                        aria-label={k === "title" ? `${noun} ${i + 1}` : `Mô tả ${noun.toLowerCase()} ${i + 1}`}
                        aria-invalid={errors[key] ? true : undefined}
                        aria-describedby={errors[key] ? `${key}-error` : undefined}
                        onChange={(e) => patch(i, { [k]: e.target.value })}
                      />
                      {errors[key] ? (
                        <p id={`${key}-error`} role="alert" className="text-xs text-destructive">
                          {errors[key]}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <div className="flex shrink-0 max-md:flex-col">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-lg"
                  disabled={i === 0}
                  aria-label={`Đưa ${noun.toLowerCase()} ${i + 1} lên trước`}
                  onClick={() => swap(i, i - 1)}
                >
                  <Icon icon={ArrowUp01Icon} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-lg"
                  aria-label={`Xoá ${noun.toLowerCase()} ${i + 1}`}
                  onClick={() => {
                    onChange(items.filter((_, j) => j !== i));
                    focusSoon(`add-${id}`);
                  }}
                >
                  <Icon icon={Cancel01Icon} />
                </Button>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
      {errors[id] ? (
        <p role="alert" className="text-xs text-destructive">
          {errors[id]}
        </p>
      ) : null}
      <div>
        <Button
          id={`add-${id}`}
          type="button"
          variant="outline"
          size="lg"
          disabled={items.length >= max}
          onClick={() => {
            onChange([...items, { title: "", text: "" }]);
            focusSoon(`${id}.${items.length}.title`);
          }}
        >
          <Icon icon={Add01Icon} /> Thêm {noun.toLowerCase()}
        </Button>
      </div>
    </div>
  );
}

/** Form soạn trang công ty: cùng khuôn với form đăng tin (cột lớn là nội dung, cột nhỏ là thông tin ngắn). */
export function CompanyPageForm({
  employerId,
  companyName,
  initial,
  status,
  live,
  publicHref,
  gate,
  consentHash,
  fields,
  provinces,
}: {
  employerId: string;
  companyName: string;
  initial: CompanyForm;
  status: CompanyPageStatus | null;
  /** Đang có bản đã duyệt */
  live: boolean;
  publicHref: string | null;
  gate: { enabled: boolean; canSubmit: boolean; aboutMin: number; maxPhotos: number };
  /** Mã băm của câu cam kết đang hiển thị, gửi kèm để máy chủ đối chiếu */
  consentHash: string;
  fields: FieldOption[];
  provinces: ProvinceOption[];
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [form, setForm] = React.useState(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [dirty, setDirty] = React.useState(false);
  const [confirmed, setConfirmed] = React.useState(false);
  const [publicConsent, setPublicConsent] = React.useState(false);
  const [asking, setAsking] = React.useState<"unpublish" | "delete" | "draft" | "preview" | null>(null);
  const [doing, setDoing] = React.useState<"draft" | "preview" | "submit" | null>(null);

  React.useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  /** Sửa một phần thì bỏ lỗi của phần đó (gồm lỗi theo dòng như "values.0.title"). */
  const clear = (key: string) =>
    setErrors((prev) =>
      Object.fromEntries(Object.entries(prev).filter(([k]) => k !== key && !k.startsWith(`${key}.`))),
    );
  function set<K extends keyof CompanyForm>(
    key: K,
    value: CompanyForm[K] | ((prev: CompanyForm[K]) => CompanyForm[K]),
  ) {
    setForm((f) => ({ ...f, [key]: typeof value === "function" ? value(f[key]) : value }));
    setDirty(true);
    clear(key);
  }
  const text = (
    key: "tagline" | "office" | "workingTime" | "website" | "foundedYear" | (typeof SOCIALS)[number]["key"],
  ) => ({
    id: key,
    value: form[key],
    error: errors[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(key, e.target.value),
  });
  const imageError = (key: string) => (message: string | null) =>
    message ? setErrors((x) => ({ ...x, [key]: message })) : clear(key);

  const cover = useImageUpload({
    employerId,
    kind: "COVER",
    onUploaded: (id) => set("coverId", id),
    onError: imageError("coverId"),
  });
  const logo = useImageUpload({
    employerId,
    kind: "LOGO",
    onUploaded: (id) => set("logoId", id),
    onError: imageError("logoId"),
  });
  const photosLeft = gate.maxPhotos - form.photos.length;
  const photos = useImageUpload({
    employerId,
    kind: "PHOTO",
    max: Math.max(1, photosLeft),
    onUploaded: (id) => set("photos", (list) => [...list, { id, caption: "" }]),
    onError: imageError("photos"),
  });
  const busy = pending || cover.busy || logo.busy || photos.busy;

  const warnings = companyWarnings(form);
  const checklist = completeness(form, gate.aboutMin);
  const chosen = resolveProvinces(form.provinceSlugs, provinces);
  const leftPerks = PERK_TYPES.filter((t) => t === "other" || !form.perks.some((p) => p.type === t));

  async function save(what: "draft" | "preview" | "submit"): Promise<boolean> {
    const submit = what === "submit";
    setDoing(what);
    const r = await run(
      () => saveCompanyPageAction({ employerId, submit, confirmed, publicConsent, consentHash, content: form }),
      { refresh: false },
    );
    setDoing(null);
    if (r.ok) {
      setErrors({});
      setDirty(false);
      return true;
    }
    const found = r.fieldErrors ?? {};
    setErrors(found);
    // Đưa con trỏ về ô lỗi đứng đầu trên trang
    const targets = Object.keys(found)
      .map((k) => document.getElementById(k) ?? document.getElementById(k.split(".")[0]!))
      .filter((el): el is HTMLElement => el !== null)
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    targets[0]?.focus();
    return false;
  }

  // Lưu khi đang chờ duyệt là rút khỏi hàng chờ: hỏi trước, vì "xem trước" nghe như không đổi gì
  const leavesQueue = status === "PENDING";
  const saveDraft = async () => {
    if ((await save("draft")) && leavesQueue) router.refresh();
  };
  async function preview() {
    if (dirty && !(await save("preview"))) return;
    router.push(`/app/doanh-nghiep/trang-cong-ty/${employerId}/xem-truoc`);
  }

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await save("submit")) {
          router.push("/app/doanh-nghiep/trang-cong-ty");
          router.refresh();
        }
      }}
      noValidate
      className="flex flex-col gap-5"
    >
      {cover.input}
      {logo.input}
      {photos.input}
      <UnsavedLinkGuard dirty={dirty} />

      <Panel title="Đầu trang" description="Phần khách thấy đầu tiên: ảnh bìa, logo và một câu nói về công ty.">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <div className="relative flex min-h-52 items-end overflow-hidden rounded-2xl bg-market text-white md:min-h-72">
              {form.coverId ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element -- ảnh riêng của người đăng, phục vụ từ route có kiểm quyền */}
                  <img
                    src={companyImageUrl(form.coverId)}
                    alt="Ảnh bìa hiện tại"
                    className="absolute inset-0 size-full object-cover"
                  />
                  <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/75 to-transparent" />
                </>
              ) : null}
              <div className="relative flex w-full flex-wrap items-end justify-between gap-3 p-4 md:p-5">
                <p className="min-w-0 text-2xl font-bold tracking-tight break-words md:text-3xl">{companyName}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    id="coverId"
                    type="button"
                    variant="secondary"
                    size="lg"
                    disabled={cover.busy || !gate.canSubmit}
                    aria-invalid={errors.coverId ? true : undefined}
                    aria-describedby={errors.coverId ? "coverId-error" : "coverId-hint"}
                    onClick={cover.open}
                  >
                    <Icon icon={Upload01Icon} /> {cover.label ?? (form.coverId ? "Đổi ảnh bìa" : "Chọn ảnh bìa")}
                  </Button>
                  {form.coverId ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="lg"
                      onClick={() => {
                        set("coverId", null);
                        focusSoon("coverId");
                      }}
                    >
                      Xoá ảnh bìa
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
            {errors.coverId ? (
              <p id="coverId-error" role="alert" className="text-xs text-destructive">
                {errors.coverId}
              </p>
            ) : (
              <p id="coverId-hint" className="text-xs text-muted-foreground">
                Ảnh ngang, cạnh dài từ 900 điểm ảnh, tối đa 6 MB. Nên dùng ảnh thật của văn phòng hoặc đội ngũ.
              </p>
            )}
          </div>

          <div className="grid gap-5 md:grid-cols-[auto_minmax(0,1fr)] md:gap-8">
            <div className="flex items-center gap-4">
              <span className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-logo-surface p-1.5">
                {form.logoId ? (
                  // eslint-disable-next-line @next/next/no-img-element -- như trên
                  <img src={companyImageUrl(form.logoId)} alt="Logo hiện tại" className="size-full object-contain" />
                ) : (
                  <span className="text-xs text-neutral-600">Logo</span>
                )}
              </span>
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap gap-2">
                  <Button
                    id="logoId"
                    type="button"
                    variant="outline"
                    size="lg"
                    disabled={logo.busy || !gate.canSubmit}
                    aria-invalid={errors.logoId ? true : undefined}
                    aria-describedby={errors.logoId ? "logoId-error" : undefined}
                    onClick={logo.open}
                  >
                    <Icon icon={Upload01Icon} /> {logo.label ?? (form.logoId ? "Đổi logo" : "Chọn logo")}
                  </Button>
                  {form.logoId ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="lg"
                      onClick={() => {
                        set("logoId", null);
                        focusSoon("logoId");
                      }}
                    >
                      Xoá logo
                    </Button>
                  ) : null}
                </div>
                {errors.logoId ? (
                  <p id="logoId-error" role="alert" className="text-xs text-destructive">
                    {errors.logoId}
                  </p>
                ) : null}
              </div>
            </div>
            <TextField
              label="Câu giới thiệu ngắn"
              maxLength={LIMITS.tagline}
              placeholder="Ví dụ: Chúng tôi làm phần mềm quản lý cho cửa hàng nhỏ"
              hint={`Nói công ty làm gì, cho ai. Tối đa ${LIMITS.tagline} ký tự.`}
              {...text("tagline")}
            />
          </div>
        </div>
      </Panel>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Giới thiệu công ty">
            <RichTextEditor
              id="about"
              label="Công ty làm gì"
              hint={`Bắt buộc khi gửi duyệt, tối thiểu ${formatNumber(gate.aboutMin)} ký tự. Gợi ý: sản phẩm, khách hàng, đội ngũ, hướng đi sắp tới.`}
              error={errors.about}
              value={form.about}
              onChange={(v) => set("about", v)}
              maxLength={LIMITS.about}
              placeholder="Công ty bắt đầu từ đâu, đang làm sản phẩm gì, phục vụ ai..."
              minHeightClass="min-h-48"
            />
          </Panel>

          <Panel title="Văn hoá làm việc" description="Ứng viên muốn biết một ngày làm việc ở đây ra sao.">
            <div className="flex flex-col gap-6">
              <RichTextEditor
                id="culture"
                label="Cách mọi người làm việc với nhau"
                hint="Viết cụ thể: họp hành thế nào, ra quyết định ra sao, người mới được kèm ra sao."
                error={errors.culture}
                value={form.culture}
                onChange={(v) => set("culture", v)}
                maxLength={LIMITS.culture}
                placeholder="Ví dụ: Mỗi sáng cả nhóm họp nhanh 10 phút..."
              />
              <fieldset className="flex flex-col gap-3">
                <legend className="mb-3 text-sm font-medium">Giá trị cốt lõi (tối đa {LIMITS.values})</legend>
                <PairList
                  id="values"
                  noun="Giá trị"
                  items={form.values}
                  max={LIMITS.values}
                  errors={errors}
                  titlePlaceholder="Nói thẳng"
                  textPlaceholder="Góp ý trực tiếp, không nói sau lưng"
                  onChange={(v) => set("values", v)}
                />
              </fieldset>
            </div>
          </Panel>

          <Panel
            title="Phúc lợi"
            description="Chọn loại phúc lợi rồi ghi mức cụ thể. Chỉ ghi điều công ty đang áp dụng."
          >
            <div className="flex flex-col gap-3">
              {form.perks.length ? (
                <ul className="flex flex-col gap-3">
                  {form.perks.map((p, i) => {
                    const key = `perks.${i}.text`;
                    return (
                      <li key={i} className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-3">
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                            <Icon icon={PERK_ICONS[p.type]} size={20} />
                          </span>
                          <div className="grid min-w-0 flex-1 items-center gap-x-3 gap-y-1 md:grid-cols-[11rem_minmax(0,1fr)]">
                            <label htmlFor={key} className="text-sm font-medium">
                              {PERK_LABELS[p.type]}
                            </label>
                            <Input
                              id={key}
                              value={p.text}
                              maxLength={LIMITS.pairText}
                              placeholder="Ghi cụ thể, ví dụ: 14 ngày phép mỗi năm"
                              aria-invalid={errors[key] ? true : undefined}
                              aria-describedby={errors[key] ? `${key}-error` : undefined}
                              onChange={(e) =>
                                set(
                                  "perks",
                                  form.perks.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)),
                                )
                              }
                            />
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-lg"
                            aria-label={`Xoá phúc lợi ${PERK_LABELS[p.type]}`}
                            onClick={() => {
                              set(
                                "perks",
                                form.perks.filter((_, j) => j !== i),
                              );
                              focusSoon("perks");
                            }}
                          >
                            <Icon icon={Cancel01Icon} />
                          </Button>
                        </div>
                        {errors[key] ? (
                          <p id={`${key}-error`} role="alert" className="text-xs text-destructive">
                            {errors[key]}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              <Select
                value=""
                disabled={form.perks.length >= LIMITS.perks}
                onValueChange={(v) => {
                  if (!v) return;
                  set("perks", [...form.perks, { type: v as PerkType, text: "" }]);
                  focusSoon(`perks.${form.perks.length}.text`);
                }}
              >
                <SelectTrigger
                  id="perks"
                  aria-label="Thêm phúc lợi"
                  aria-invalid={errors.perks ? true : undefined}
                  className="w-full data-[size=default]:h-10 sm:w-72"
                >
                  <SelectValue placeholder="Thêm phúc lợi" />
                </SelectTrigger>
                <SelectContent>
                  {leftPerks.map((t) => (
                    <SelectItem key={t} value={t}>
                      {PERK_LABELS[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </Panel>

          <Panel
            title="Hình ảnh"
            description={`Văn phòng, đội ngũ, hoạt động. Tối đa ${gate.maxPhotos} ảnh; ảnh đầu tiên hiện to nhất.`}
          >
            <div className="flex flex-col gap-4">
              {form.photos.length ? (
                <ul className="grid gap-4 sm:grid-cols-2">
                  {form.photos.map((p, i) => {
                    const key = `photos.${i}.caption`;
                    const swap = (j: number) => {
                      const next = [...form.photos];
                      [next[i], next[j]] = [next[j]!, next[i]!];
                      set("photos", next);
                      focusSoon(`photos.${j}.caption`);
                    };
                    return (
                      <li key={p.id} className="flex min-w-0 flex-col gap-2">
                        <div className="relative overflow-hidden rounded-2xl bg-muted">
                          {/* eslint-disable-next-line @next/next/no-img-element -- như trên */}
                          <img
                            src={companyImageUrl(p.id)}
                            alt={p.caption || `Ảnh ${i + 1}`}
                            loading="lazy"
                            className="aspect-[4/3] w-full object-cover"
                          />
                          <div className="absolute top-2 right-2 flex gap-1.5">
                            <Button
                              type="button"
                              variant="secondary"
                              size="icon-lg"
                              disabled={i === 0}
                              aria-label={`Đưa ảnh ${i + 1} lên trước`}
                              onClick={() => swap(i - 1)}
                            >
                              <Icon icon={ArrowUp01Icon} />
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="icon-lg"
                              disabled={i === form.photos.length - 1}
                              aria-label={`Đưa ảnh ${i + 1} ra sau`}
                              onClick={() => swap(i + 1)}
                            >
                              <Icon icon={ArrowDown01Icon} />
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="icon-lg"
                              aria-label={`Xoá ảnh ${i + 1}`}
                              onClick={() => {
                                set(
                                  "photos",
                                  form.photos.filter((x) => x.id !== p.id),
                                );
                                focusSoon("photos");
                              }}
                            >
                              <Icon icon={Cancel01Icon} />
                            </Button>
                          </div>
                        </div>
                        <Input
                          id={key}
                          value={p.caption}
                          maxLength={LIMITS.caption}
                          placeholder="Chú thích, ví dụ: Buổi họp đầu tuần"
                          aria-label={`Chú thích ảnh ${i + 1}`}
                          aria-invalid={errors[key] ? true : undefined}
                          aria-describedby={errors[key] ? `${key}-error` : undefined}
                          onChange={(e) =>
                            set(
                              "photos",
                              form.photos.map((x) => (x.id === p.id ? { ...x, caption: e.target.value } : x)),
                            )
                          }
                        />
                        {errors[key] ? (
                          <p id={`${key}-error`} role="alert" className="text-xs text-destructive">
                            {errors[key]}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              <Button
                id="photos"
                type="button"
                variant="outline"
                size="lg"
                className={cn(
                  !form.photos.length && "h-28 rounded-2xl border-dashed",
                  "self-stretch sm:self-start sm:px-8",
                )}
                disabled={photos.busy || photosLeft <= 0 || !gate.canSubmit}
                aria-invalid={errors.photos ? true : undefined}
                aria-describedby={errors.photos ? "photos-error" : "photos-hint"}
                onClick={photos.open}
              >
                <Icon icon={ImageAdd01Icon} /> {photos.label ?? (form.photos.length ? "Thêm ảnh" : "Chọn ảnh từ máy")}
              </Button>
              {errors.photos ? (
                <p id="photos-error" role="alert" className="text-xs text-destructive">
                  {errors.photos}
                </p>
              ) : null}
              <p id="photos-hint" className="text-xs text-muted-foreground">
                PNG, JPG hoặc WebP, tối đa 6 MB mỗi ảnh. Chỉ đăng ảnh khi người nhận ra được trong ảnh đã đồng ý; không
                đăng ảnh trẻ em, giấy tờ hay màn hình có thông tin khách hàng. Ảnh bạn bỏ khỏi đây rời trang đang hiển
                thị ngay khi lưu. Vị trí chụp lưu trong ảnh được xoá khi tải lên.
              </p>
            </div>
          </Panel>

          <Panel title="Quy trình tuyển dụng" description="Các bước từ lúc nộp hồ sơ tới lúc nhận việc, theo thứ tự.">
            <PairList
              id="steps"
              noun="Bước"
              items={form.steps}
              max={LIMITS.steps}
              errors={errors}
              titlePlaceholder="Phỏng vấn trưởng nhóm"
              textPlaceholder="45 phút, gọi video"
              onChange={(v) => set("steps", v)}
            />
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Trang của bạn đã có" bodyClassName="p-5">
            <ul className="flex flex-col gap-2 text-sm">
              {checklist.map((c) => (
                <li key={c.label} className="flex items-center gap-2">
                  <Icon
                    icon={c.done ? CheckmarkCircle02Icon : CircleIcon}
                    size={18}
                    className={cn("shrink-0", c.done ? "text-primary" : "text-muted-foreground")}
                  />
                  <span className={c.done ? undefined : "text-muted-foreground"}>
                    {c.label}
                    {c.done ? <span className="sr-only"> (đã có)</span> : c.required ? " (bắt buộc)" : null}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Thông tin nhanh" bodyClassName="p-5">
            <div className="flex flex-col gap-4">
              <SelectField
                id="fieldSlug"
                label="Lĩnh vực"
                placeholder="Chọn lĩnh vực"
                value={form.fieldSlug}
                onChange={(v) => set("fieldSlug", v)}
                error={errors.fieldSlug}
                options={fields.map((f) => ({ value: f.slug, label: f.name }))}
              />
              <SelectField
                id="sizeBand"
                label="Quy mô"
                placeholder="Chọn quy mô"
                value={form.sizeBand}
                onChange={(v) => set("sizeBand", v)}
                error={errors.sizeBand}
                options={EMPLOYER_SIZES.map((s) => ({ value: s.value, label: s.label }))}
              />
              <TextField
                label="Năm thành lập"
                inputMode="numeric"
                maxLength={4}
                placeholder="2015"
                {...text("foundedYear")}
              />
              <SelectField
                id="workModel"
                clearable
                label="Cách làm việc"
                placeholder="Chọn cách làm việc"
                value={form.workModel}
                onChange={(v) => set("workModel", v as CompanyForm["workModel"])}
                error={errors.workModel}
                options={WORK_MODELS.map((m) => ({ value: m, label: WORK_MODEL_LABELS[m] }))}
              />
              <TextField
                label="Thời gian làm việc"
                maxLength={160}
                placeholder="Thứ Hai - thứ Sáu, 8:30 - 17:30"
                {...text("workingTime")}
              />
              <Field id="provinceSlugs" label="Nơi làm việc" error={errors.provinceSlugs} hint="Chọn tối đa 5 nơi.">
                <div className="flex flex-col gap-2">
                  <Select
                    value=""
                    disabled={form.provinceSlugs.length >= 5}
                    onValueChange={(v) => v && set("provinceSlugs", [...form.provinceSlugs, v])}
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
                            className="max-md:h-10"
                            aria-label={`Bỏ ${p.name}`}
                            onClick={() => {
                              set(
                                "provinceSlugs",
                                form.provinceSlugs.filter((s) => s !== p.slug),
                              );
                              focusSoon("provinceSlugs");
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
                label="Địa chỉ văn phòng"
                maxLength={200}
                hint="Hiện công khai. Đừng nhập nhà riêng nếu bạn không muốn công khai."
                {...text("office")}
              />
            </div>
          </Panel>

          <Panel title="Liên kết" bodyClassName="p-5">
            <div className="flex flex-col gap-4">
              <TextField label="Website" inputMode="url" placeholder="https://congty.vn" {...text("website")} />
              {SOCIALS.map((s) => (
                <TextField
                  key={s.key}
                  label={s.label}
                  inputMode="url"
                  placeholder={`https://${s.hosts[0]}/...`}
                  {...text(s.key)}
                />
              ))}
            </div>
          </Panel>
        </div>
      </div>

      {/* Vùng thông báo luôn có trong trang để trình đọc màn hình đọc cảnh báo khi nó xuất hiện */}
      <div role="status" className="empty:hidden">
        {warnings.length ? (
          <section className="flex gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-5 text-sm">
            <Icon icon={Alert02Icon} size={20} className="mt-0.5 shrink-0 text-warning-foreground" />
            <div className="flex flex-col gap-1.5">
              <p className="font-semibold">Bạn nên xem lại trước khi gửi - nội dung như vậy có thể bị trả về</p>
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
        {gate.canSubmit ? (
          <>
            <CheckRow
              id="confirmed"
              checked={confirmed}
              error={errors.confirmed}
              onChange={(v) => {
                setConfirmed(v);
                clear("confirmed");
              }}
            >
              {COMPANY_PAGE_CONFIRM}
            </CheckRow>
            <CheckRow
              id="publicConsent"
              checked={publicConsent}
              error={errors.publicConsent}
              onChange={(v) => {
                setPublicConsent(v);
                clear("publicConsent");
              }}
            >
              {COMPANY_PAGE_PUBLIC}
            </CheckRow>
          </>
        ) : null}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <p className="text-sm text-muted-foreground">
            {status === "PENDING"
              ? "Trang đang chờ duyệt. Bạn lưu nháp thì trang rút khỏi hàng chờ, sửa xong nhớ gửi lại."
              : "Quản trị viên đọc nội dung trước khi trang hiển thị."}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={busy || !gate.enabled}
              onClick={() => (leavesQueue ? setAsking("draft") : saveDraft())}
            >
              <Icon icon={FloppyDiskIcon} /> {doing === "draft" ? "Đang lưu..." : "Lưu nháp"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={busy || (dirty && !gate.enabled)}
              onClick={() => (leavesQueue && dirty ? setAsking("preview") : preview())}
            >
              <Icon icon={ViewIcon} /> {doing === "preview" ? "Đang lưu..." : dirty ? "Lưu và xem trước" : "Xem trước"}
            </Button>
            {gate.canSubmit ? (
              <Button type="submit" variant="brand" size="lg" disabled={busy}>
                <Icon icon={SentIcon} /> {doing === "submit" ? "Đang gửi..." : "Gửi duyệt"}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {status ? (
        <div className="flex flex-wrap items-center gap-2 px-1">
          {publicHref ? (
            <Button asChild variant="ghost" size="lg">
              <Link href={publicHref} prefetch={false}>
                Xem trang đang hiển thị <Icon icon={ArrowUpRight01Icon} />
              </Link>
            </Button>
          ) : null}
          {live || status === "PENDING" ? (
            <Button type="button" variant="ghost" size="lg" disabled={busy} onClick={() => setAsking("unpublish")}>
              {live ? "Ngừng hiển thị" : "Rút yêu cầu duyệt"}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="text-destructive hover:text-destructive"
            disabled={busy}
            onClick={() => setAsking("delete")}
          >
            Xoá trang giới thiệu
          </Button>
        </div>
      ) : null}

      <ConfirmDialog
        open={asking === "draft" || asking === "preview"}
        onOpenChange={(o) => !o && setAsking(null)}
        destructive={false}
        title="Lưu và rút khỏi hàng chờ duyệt?"
        description="Quản trị viên sẽ không thấy trang nữa cho tới khi bạn bấm Gửi duyệt lại."
        confirmLabel="Lưu bản nháp"
        onConfirm={async () => {
          const next = asking;
          setAsking(null);
          await (next === "preview" ? preview() : saveDraft());
        }}
      />
      <ConfirmDialog
        open={asking === "unpublish"}
        onOpenChange={(o) => !o && setAsking(null)}
        title={live ? "Ngừng hiển thị trang này?" : "Rút yêu cầu duyệt?"}
        description={
          live
            ? "Khách chỉ còn thấy danh sách việc đang tuyển của công ty. Nội dung giữ lại để bạn sửa và gửi duyệt lại."
            : "Trang quay về bản nháp. Bạn gửi lại bất cứ lúc nào."
        }
        confirmLabel={live ? "Ngừng hiển thị" : "Rút yêu cầu"}
        onConfirm={async () => {
          if (!toastResult(await unpublishCompanyPageAction(employerId))) return false;
          router.refresh();
        }}
      />
      <ConfirmDialog
        open={asking === "delete"}
        onOpenChange={(o) => !o && setAsking(null)}
        title="Xoá trang giới thiệu?"
        description="Toàn bộ chữ và ảnh của trang bị xoá hẳn, không khôi phục được. Tin tuyển dụng và hồ sơ xác minh không bị ảnh hưởng."
        confirmLabel="Xoá trang"
        onConfirm={async () => {
          if (!toastResult(await deleteCompanyPageAction(employerId))) return false;
          setDirty(false);
          router.push("/app/doanh-nghiep/trang-cong-ty");
          router.refresh();
        }}
      />
    </form>
  );
}
