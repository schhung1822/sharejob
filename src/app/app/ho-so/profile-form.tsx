"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Add01Icon,
  Cancel01Icon,
  Delete02Icon,
  InformationCircleIcon,
  LockIcon,
  Tick02Icon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import { PageHeader } from "@/components/page";
import { UnsavedLinkGuard } from "@/components/unsaved-link-guard";
import { StickyBar, useAnyInView } from "@/components/sticky-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/icon";
import { saveProfileAction, suggestFieldAction } from "@/server/profile/actions";
import { firePixels } from "@/components/tracking/track";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { NativeSelect } from "@/components/jobs/native-select";
import {
  CANDIDATE_SEGMENTS,
  CANDIDATE_SEGMENT_LABELS,
  CAREER_LEVELS,
  CAREER_LEVEL_LABELS,
  isCandidateSegment,
  isCareerLevel,
  type CandidateSegment,
  type CareerLevel,
} from "@/lib/cv-classify";
import { draftChanges, draftHasContent, mergeDraft, type MergeMode, type ProfileDraft } from "@/lib/cv-import";
import { formatNumber } from "@/lib/format";
import { CvImportBox, type ApplyOutcome } from "./cv-import-box";
import { SchoolCombobox } from "./school-combobox";

/** Nhãn phân loại đang lưu kèm hồ sơ (tính bằng quy tắc lúc lưu, không AI). */
export type ProfileClassification = {
  level: CareerLevel | null;
  levelSelf: boolean;
  segment: CandidateSegment | null;
  segmentSelf: boolean;
  /** Ứng viên đã chọn không phân loại hồ sơ */
  off: boolean;
  years: number;
};

/** Lỗi mạng khi gọi server action (không để promise bị từ chối không xử lý). */
const NET_ERROR = { ok: false as const, error: "Không kết nối được máy chủ. Bạn thử lại nhé.", fieldErrors: undefined };
/** Hai nút Lưu có sẵn (đầu trang, cột bên): còn thấy một trong hai thì không hiện thanh dính đáy. */
const SAVE_BUTTON_IDS = ["profile-save-top", "profile-save-side"] as const;

type Edu = {
  schoolId: string | null;
  schoolName: string;
  major: string;
  degree: string;
  startYear: string;
  endYear: string;
  gpa: string;
  honors: string;
};
type Exp = {
  company: string;
  title: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  location: string;
  fieldId: string | null;
  bulletsText: string;
  skillsText: string;
};
type Proj = { name: string; role: string; link: string; bulletsText: string; skillsText: string };
type Lang = { name: string; level: string };
type Cert = { name: string; issuer: string; year: string };
type Act = { name: string; role: string; bulletsText: string };

export type ProfileFormValue = {
  fullName: string;
  workEmail: string;
  phone: string;
  city: string;
  birthYear: string;
  targetTitle: string;
  fieldIds: string[];
  links: { linkedin: string; portfolio: string; github: string };
  education: Edu[];
  experience: Exp[];
  projects: Proj[];
  skills: string[];
  languages: Lang[];
  certificates: Cert[];
  activities: Act[];
};

const lines = (s: string) =>
  s
    .split("\n")
    .map((l) => l.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
const csv = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
const num = (s: string) => (s.trim() ? Number(s) : null);

function toPayload(v: ProfileFormValue) {
  return {
    fullName: v.fullName,
    workEmail: v.workEmail,
    phone: v.phone,
    city: v.city,
    birthYear: num(v.birthYear),
    targetTitle: v.targetTitle,
    fieldIds: v.fieldIds,
    links: v.links,
    education: v.education.map((e) => ({ ...e, startYear: num(e.startYear), endYear: num(e.endYear) })),
    experience: v.experience.map(({ bulletsText, skillsText, ...e }) => ({
      ...e,
      endDate: e.isCurrent ? "" : e.endDate,
      bullets: lines(bulletsText),
      skills: csv(skillsText),
    })),
    projects: v.projects.map(({ bulletsText, skillsText, ...p }) => ({
      ...p,
      bullets: lines(bulletsText),
      skills: csv(skillsText),
    })),
    skills: v.skills.map((name) => ({ name, level: 0 })),
    languages: v.languages,
    certificates: v.certificates.map((c) => ({ ...c, year: num(c.year) })),
    activities: v.activities.map(({ bulletsText, ...a }) => ({ ...a, bullets: lines(bulletsText) })),
  };
}

function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {required ? <span className="text-primary"> *</span> : null}
      </Label>
      {children}
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function Section({
  title,
  description,
  action,
  children,
  id,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border bg-card p-5 md:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold">{title}</h2>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function ItemCard({ onRemove, label, children }: { onRemove: () => void; label: string; children: React.ReactNode }) {
  return (
    <div className="relative flex flex-col gap-4 rounded-2xl border p-4 md:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-muted-foreground">{label}</span>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onRemove} aria-label={`Xoá ${label}`}>
          <Icon icon={Delete02Icon} />
        </Button>
      </div>
      {children}
    </div>
  );
}

async function resizeImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const size = 512; // máy chủ sẽ nén lại về 400×400 WebP
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    const s = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
    return canvas.toDataURL("image/jpeg", 0.9);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ProfileForm({
  initial,
  initialAvatar,
  fields: initialFields,
  skillSuggestions,
  firstTime,
  returnTo,
  updatedAt,
  completeness,
  cvImport,
  classification,
}: {
  initial: ProfileFormValue;
  initialAvatar: string | null;
  fields: Array<{ id: string; name: string; pending: boolean }>;
  skillSuggestions: string[];
  firstTime: boolean;
  returnTo: string | null;
  updatedAt: string | null;
  completeness: number;
  /** Đọc tệp CV để điền form: null khi chức năng chưa mở */
  cvImport: { images: boolean } | null;
  /** Nhãn phân loại: null khi việc phân loại chưa mở */
  classification: ProfileClassification | null;
}) {
  const router = useRouter();
  const [v, setV] = React.useState<ProfileFormValue>(initial);
  const [avatar, setAvatar] = React.useState<string | null>(initialAvatar);
  const [avatarChanged, setAvatarChanged] = React.useState(false);
  const [fields, setFields] = React.useState(initialFields);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, setPending] = React.useState(false);
  const [dirty, setDirty] = React.useState(false);
  const [skillDraft, setSkillDraft] = React.useState("");
  const [fieldDraft, setFieldDraft] = React.useState<string | null>(null);
  const [levelChoice, setLevelChoice] = React.useState<CareerLevel | "">(
    classification?.levelSelf && classification.level ? classification.level : "",
  );
  const [segmentChoice, setSegmentChoice] = React.useState<CandidateSegment | "">(
    classification?.segmentSelf && classification.segment ? classification.segment : "",
  );
  const [classifyOff, setClassifyOff] = React.useState(classification?.off ?? false);
  // Form đã có nội dung do ứng viên nhập (ngoài tên và email lấy sẵn từ tài khoản)
  const hasContent = draftHasContent(v);
  /** Ghép bản nháp đọc từ tệp vào form; trả tên các phần đã đổi và cách hoàn tác (chưa có gì được lưu). */
  function applyDraft(draft: ProfileDraft, mode: MergeMode): ApplyOutcome {
    const before = v;
    const wasDirty = dirty;
    const next = mergeDraft(before, draft, mode);
    const changed = draftChanges(before, next);
    if (!changed.length) return { changed, undo: () => {} };
    setV(next);
    setErrors({});
    setDirty(true);
    return {
      changed,
      undo: () => {
        setV(before);
        setDirty(wasDirty);
      },
    };
  }
  const avatarInput = React.useRef<HTMLInputElement>(null);
  const saveInView = useAnyInView(SAVE_BUTTON_IDS);
  const saveLabel = pending ? "Đang lưu..." : returnTo ? "Lưu và tiếp tục" : "Lưu hồ sơ";

  const set = React.useCallback(<K extends keyof ProfileFormValue>(k: K, val: ProfileFormValue[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    setDirty(true);
  }, []);
  const setItem = <K extends "education" | "experience" | "projects" | "languages" | "certificates" | "activities">(
    k: K,
    i: number,
    patch: Partial<ProfileFormValue[K][number]>,
  ) => {
    setV((p) => ({
      ...p,
      [k]: (p[k] as Array<ProfileFormValue[K][number]>).map((it, j) => (j === i ? { ...it, ...patch } : it)),
    }));
    setDirty(true);
  };
  const removeItem = (
    k: "education" | "experience" | "projects" | "languages" | "certificates" | "activities",
    i: number,
  ) => {
    setV((p) => ({ ...p, [k]: (p[k] as unknown[]).filter((_, j) => j !== i) }));
    setDirty(true);
  };
  const err = (path: string) => errors[path];

  function addSkill(raw: string) {
    const names = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!names.length) return;
    const next = [...v.skills];
    for (const n of names)
      if (!next.some((s) => s.toLowerCase() === n.toLowerCase()) && next.length < 40) next.push(n.slice(0, 60));
    set("skills", next);
    setSkillDraft("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setErrors({});
    const r = await saveProfileAction({
      profile: toPayload(v),
      avatar: avatarChanged ? avatar : undefined,
      levelChoice: classification ? levelChoice : undefined,
      segmentChoice: classification ? segmentChoice : undefined,
      classifyOff: classification ? classifyOff : undefined,
    }).catch(() => NET_ERROR);
    setPending(false);
    if (!r.ok) {
      setErrors(r.fieldErrors ?? {});
      toast.error(r.error);
      const first = Object.keys(r.fieldErrors ?? {})[0];
      if (first) document.getElementById(`f-${first.replace(/\./g, "-")}`)?.focus();
      return;
    }
    setDirty(false);
    setAvatarChanged(false);
    if (r.data.eventId) firePixels("profile_completed", r.data.eventId);
    toast.success("Đã lưu hồ sơ.");
    if (returnTo) router.push(returnTo);
    else if (firstTime) router.push("/app/tao-cv");
    else router.refresh();
  }

  const fid = (path: string) => `f-${path.replace(/\./g, "-")}`;

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <UnsavedLinkGuard dirty={dirty} />
      <PageHeader
        title="Hồ sơ của bạn"
        description="Nhập một lần - lần sau hệ thống tự lấy để tạo CV."
        action={
          <Button id={SAVE_BUTTON_IDS[0]} type="submit" variant="brand" size="lg" disabled={pending}>
            <Icon icon={Tick02Icon} /> {saveLabel}
          </Button>
        }
      />

      {firstTime ? (
        <div className="flex gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-4 text-sm">
          <Icon icon={InformationCircleIcon} size={20} className="mt-0.5 text-primary" />
          <p>
            <strong>Lần đầu tạo CV:</strong> bạn nhập hồ sơ một lần. Từ lần sau hệ thống tự lấy thông tin này. Mục có
            dấu <span className="text-primary">*</span> là bắt buộc.
          </p>
        </div>
      ) : null}

      {cvImport ? (
        <CvImportBox
          allowImages={cvImport.images}
          hasContent={hasContent}
          dirty={dirty}
          showLabel={Boolean(classification) && !classifyOff}
          onApply={applyDraft}
        />
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Section title="Thông tin liên hệ" id="lien-he">
            <div className="flex flex-col gap-5">
              <div className="flex items-center gap-4">
                <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted">
                  {avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatar} alt="Ảnh đại diện" className="size-full object-cover" />
                  ) : (
                    <span className="text-xs text-muted-foreground">Ảnh</span>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={avatarInput}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      id="f-avatar"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (!f) return;
                        if (f.size > 15 * 1024 * 1024) return void toast.error("Ảnh tối đa 15MB.");
                        try {
                          setAvatar(await resizeImage(f));
                          setAvatarChanged(true);
                          setDirty(true);
                        } catch {
                          toast.error("Không đọc được ảnh. Bạn thử ảnh khác nhé.");
                        }
                      }}
                    />
                    <Button type="button" variant="outline" size="sm" onClick={() => avatarInput.current?.click()}>
                      <Icon icon={Upload01Icon} /> {avatar ? "Đổi ảnh" : "Tải ảnh"}
                    </Button>
                    {avatar ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setAvatar(null);
                          setAvatarChanged(true);
                          setDirty(true);
                        }}
                      >
                        Bỏ ảnh
                      </Button>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Tuỳ chọn · PNG, JPG, WEBP ≤ 15MB · tự nén còn khoảng 20KB · chỉ hiện ở mẫu có ảnh.
                  </p>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Họ và tên" htmlFor={fid("fullName")} error={err("fullName")} required>
                  <Input
                    id={fid("fullName")}
                    value={v.fullName}
                    onChange={(e) => set("fullName", e.target.value)}
                    autoComplete="name"
                  />
                </Field>
                <Field
                  label="Chức danh mục tiêu"
                  htmlFor={fid("targetTitle")}
                  error={err("targetTitle")}
                  required
                  hint="Vị trí bạn muốn ứng tuyển"
                >
                  <Input
                    id={fid("targetTitle")}
                    value={v.targetTitle}
                    onChange={(e) => set("targetTitle", e.target.value)}
                  />
                </Field>
                <Field label="Email công việc" htmlFor={fid("workEmail")} error={err("workEmail")} required>
                  <Input
                    id={fid("workEmail")}
                    type="email"
                    value={v.workEmail}
                    onChange={(e) => set("workEmail", e.target.value)}
                    autoComplete="email"
                  />
                </Field>
                <Field
                  label="Số điện thoại"
                  htmlFor={fid("phone")}
                  error={err("phone")}
                  required
                  hint="Dùng để nhận ZNS nếu bạn bật thông báo"
                >
                  <Input
                    id={fid("phone")}
                    inputMode="tel"
                    value={v.phone}
                    onChange={(e) => set("phone", e.target.value)}
                    autoComplete="tel"
                    placeholder="0912 345 678"
                  />
                </Field>
                <Field label="Tỉnh/thành phố" htmlFor={fid("city")} error={err("city")}>
                  <Input
                    id={fid("city")}
                    value={v.city}
                    onChange={(e) => set("city", e.target.value)}
                    placeholder="Hà Nội"
                  />
                </Field>
                <Field
                  label="Năm sinh"
                  htmlFor={fid("birthYear")}
                  error={err("birthYear")}
                  hint="Tuỳ chọn - không hiển thị trên CV"
                >
                  <Input
                    id={fid("birthYear")}
                    inputMode="numeric"
                    value={v.birthYear}
                    onChange={(e) => set("birthYear", e.target.value.replace(/\D/g, "").slice(0, 4))}
                  />
                </Field>
                <Field label="LinkedIn" htmlFor={fid("links.linkedin")} error={err("links.linkedin")}>
                  <Input
                    id={fid("links.linkedin")}
                    value={v.links.linkedin}
                    onChange={(e) => set("links", { ...v.links, linkedin: e.target.value })}
                    placeholder="https://linkedin.com/in/..."
                  />
                </Field>
                <Field label="Portfolio / Website" htmlFor={fid("links.portfolio")} error={err("links.portfolio")}>
                  <Input
                    id={fid("links.portfolio")}
                    value={v.links.portfolio}
                    onChange={(e) => set("links", { ...v.links, portfolio: e.target.value })}
                    placeholder="https://..."
                  />
                </Field>
              </div>
            </div>
          </Section>

          <Section title="Lĩnh vực làm việc" description="Chọn một hoặc nhiều (tối đa 5)." id="linh-vuc">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Lĩnh vực làm việc">
              {fields.map((f) => {
                const on = v.fieldIds.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      set("fieldIds", on ? v.fieldIds.filter((x) => x !== f.id) : [...v.fieldIds, f.id].slice(0, 5))
                    }
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-4xl border px-4 text-sm font-medium transition-colors",
                      on ? "border-primary/40 bg-primary/10 text-primary" : "bg-card hover:bg-muted",
                    )}
                  >
                    {on ? <Icon icon={Tick02Icon} size={14} /> : null}
                    {f.name}
                    {f.pending ? <span className="text-xs font-normal text-muted-foreground">(chờ duyệt)</span> : null}
                  </button>
                );
              })}
              {fieldDraft === null ? (
                <button
                  type="button"
                  onClick={() => setFieldDraft("")}
                  className="inline-flex h-9 items-center gap-1.5 rounded-4xl border border-dashed px-4 text-sm text-muted-foreground hover:bg-muted"
                >
                  <Icon icon={Add01Icon} size={14} /> Khác
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <Input
                    autoFocus
                    aria-label="Tên lĩnh vực khác"
                    className="h-9 w-48"
                    value={fieldDraft}
                    onChange={(e) => setFieldDraft(e.target.value)}
                    placeholder="Tên lĩnh vực"
                    onKeyDown={async (e) => {
                      if (e.key === "Escape") setFieldDraft(null);
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      const r = await suggestFieldAction(fieldDraft).catch(() => NET_ERROR);
                      if (!r.ok) return void toast.error(r.error);
                      toast.success(r.data.pending ? "Đã gửi đề xuất - admin sẽ duyệt." : "Đã chọn lĩnh vực có sẵn.");
                      setFields((fs) =>
                        fs.some((x) => x.id === r.data.id)
                          ? fs
                          : [...fs, { id: r.data.id, name: r.data.name, pending: r.data.pending }],
                      );
                      if (!v.fieldIds.includes(r.data.id)) set("fieldIds", [...v.fieldIds, r.data.id].slice(0, 5));
                      setFieldDraft(null);
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Huỷ"
                    onClick={() => setFieldDraft(null)}
                  >
                    <Icon icon={Cancel01Icon} />
                  </Button>
                </span>
              )}
            </div>
            {err("fieldIds") ? <p className="mt-2 text-xs text-destructive">{err("fieldIds")}</p> : null}
          </Section>

          <Section
            title="Học vấn"
            id="hoc-van"
            action={
              v.education.length < 5 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    set("education", [
                      ...v.education,
                      {
                        schoolId: null,
                        schoolName: "",
                        major: "",
                        degree: "",
                        startYear: "",
                        endYear: "",
                        gpa: "",
                        honors: "",
                      },
                    ])
                  }
                >
                  <Icon icon={Add01Icon} /> Thêm trường
                </Button>
              ) : null
            }
          >
            <div className="flex flex-col gap-4">
              {v.education.map((e, i) => (
                <ItemCard key={i} label={`Trường ${i + 1}`} onRemove={() => removeItem("education", i)}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Trường học"
                      htmlFor={fid(`education.${i}.schoolName`)}
                      error={err(`education.${i}.schoolName`)}
                      required
                      className="sm:col-span-2"
                    >
                      <SchoolCombobox
                        id={fid(`education.${i}.schoolName`)}
                        value={{ schoolId: e.schoolId, schoolName: e.schoolName }}
                        onChange={(s) => setItem("education", i, s)}
                        invalid={Boolean(err(`education.${i}.schoolName`))}
                      />
                    </Field>
                    <Field label="Chuyên ngành" htmlFor={fid(`education.${i}.major`)}>
                      <Input
                        id={fid(`education.${i}.major`)}
                        value={e.major}
                        onChange={(ev) => setItem("education", i, { major: ev.target.value })}
                      />
                    </Field>
                    <Field label="Bằng cấp" htmlFor={fid(`education.${i}.degree`)}>
                      <Input
                        id={fid(`education.${i}.degree`)}
                        value={e.degree}
                        onChange={(ev) => setItem("education", i, { degree: ev.target.value })}
                        placeholder="Cử nhân, Kỹ sư..."
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-4">
                      <Field
                        label="Năm bắt đầu"
                        htmlFor={fid(`education.${i}.startYear`)}
                        error={err(`education.${i}.startYear`)}
                      >
                        <Input
                          id={fid(`education.${i}.startYear`)}
                          inputMode="numeric"
                          className="font-mono"
                          value={e.startYear}
                          onChange={(ev) =>
                            setItem("education", i, { startYear: ev.target.value.replace(/\D/g, "").slice(0, 4) })
                          }
                        />
                      </Field>
                      <Field
                        label="Năm tốt nghiệp"
                        htmlFor={fid(`education.${i}.endYear`)}
                        error={err(`education.${i}.endYear`)}
                      >
                        <Input
                          id={fid(`education.${i}.endYear`)}
                          inputMode="numeric"
                          className="font-mono"
                          value={e.endYear}
                          onChange={(ev) =>
                            setItem("education", i, { endYear: ev.target.value.replace(/\D/g, "").slice(0, 4) })
                          }
                        />
                      </Field>
                    </div>
                    <Field label="GPA" htmlFor={fid(`education.${i}.gpa`)}>
                      <Input
                        id={fid(`education.${i}.gpa`)}
                        value={e.gpa}
                        onChange={(ev) => setItem("education", i, { gpa: ev.target.value })}
                        placeholder="3.4/4"
                      />
                    </Field>
                    <Field
                      label="Thành tích, học bổng"
                      htmlFor={fid(`education.${i}.honors`)}
                      className="sm:col-span-2"
                    >
                      <Input
                        id={fid(`education.${i}.honors`)}
                        value={e.honors}
                        onChange={(ev) => setItem("education", i, { honors: ev.target.value })}
                      />
                    </Field>
                  </div>
                </ItemCard>
              ))}
              {err("education") ? <p className="text-xs text-destructive">{err("education")}</p> : null}
            </div>
          </Section>

          <Section
            title="Kinh nghiệm làm việc"
            description="Mỗi dòng mô tả là một việc/kết quả bạn đã làm. Chỉ những gì bạn viết mới xuất hiện trên CV."
            id="kinh-nghiem"
            action={
              v.experience.length < 12 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    set("experience", [
                      ...v.experience,
                      {
                        company: "",
                        title: "",
                        startDate: "",
                        endDate: "",
                        isCurrent: false,
                        location: "",
                        fieldId: v.fieldIds[0] ?? null,
                        bulletsText: "",
                        skillsText: "",
                      },
                    ])
                  }
                >
                  <Icon icon={Add01Icon} /> Thêm kinh nghiệm
                </Button>
              ) : null
            }
          >
            {v.experience.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Chưa có kinh nghiệm. Sinh viên mới ra trường có thể nhập dự án hoặc hoạt động bên dưới.
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                {v.experience.map((x, i) => (
                  <ItemCard key={i} label={`Kinh nghiệm ${i + 1}`} onRemove={() => removeItem("experience", i)}>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field
                        label="Công ty"
                        htmlFor={fid(`experience.${i}.company`)}
                        error={err(`experience.${i}.company`)}
                        required
                      >
                        <Input
                          id={fid(`experience.${i}.company`)}
                          value={x.company}
                          onChange={(e) => setItem("experience", i, { company: e.target.value })}
                        />
                      </Field>
                      <Field
                        label="Chức danh"
                        htmlFor={fid(`experience.${i}.title`)}
                        error={err(`experience.${i}.title`)}
                        required
                      >
                        <Input
                          id={fid(`experience.${i}.title`)}
                          value={x.title}
                          onChange={(e) => setItem("experience", i, { title: e.target.value })}
                        />
                      </Field>
                      <Field
                        label="Từ (MM/YYYY)"
                        htmlFor={fid(`experience.${i}.startDate`)}
                        error={err(`experience.${i}.startDate`)}
                        required
                      >
                        <Input
                          id={fid(`experience.${i}.startDate`)}
                          className="font-mono"
                          placeholder="07/2021"
                          value={x.startDate}
                          onChange={(e) => setItem("experience", i, { startDate: e.target.value.slice(0, 7) })}
                        />
                      </Field>
                      <Field
                        label="Đến (MM/YYYY)"
                        htmlFor={fid(`experience.${i}.endDate`)}
                        error={err(`experience.${i}.endDate`)}
                      >
                        <div className="flex items-center gap-3">
                          <Input
                            id={fid(`experience.${i}.endDate`)}
                            className="font-mono"
                            placeholder="12/2023"
                            disabled={x.isCurrent}
                            value={x.isCurrent ? "" : x.endDate}
                            onChange={(e) => setItem("experience", i, { endDate: e.target.value.slice(0, 7) })}
                          />
                          <label className="flex shrink-0 items-center gap-2 text-sm">
                            <Checkbox
                              checked={x.isCurrent}
                              onCheckedChange={(c) => setItem("experience", i, { isCurrent: c === true })}
                            />
                            Hiện tại
                          </label>
                        </div>
                      </Field>
                      <Field label="Địa điểm" htmlFor={fid(`experience.${i}.location`)}>
                        <Input
                          id={fid(`experience.${i}.location`)}
                          value={x.location}
                          onChange={(e) => setItem("experience", i, { location: e.target.value })}
                        />
                      </Field>
                      <Field
                        label="Lĩnh vực"
                        htmlFor={fid(`experience.${i}.fieldId`)}
                        hint="Để tính số năm theo lĩnh vực"
                      >
                        <select
                          id={fid(`experience.${i}.fieldId`)}
                          className="h-10 rounded-xl border border-input bg-input/30 px-3 text-sm"
                          value={x.fieldId ?? ""}
                          onChange={(e) => setItem("experience", i, { fieldId: e.target.value || null })}
                        >
                          <option value="">Không chọn</option>
                          {fields
                            .filter((f) => v.fieldIds.includes(f.id))
                            .map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                        </select>
                      </Field>
                      <Field
                        label="Mô tả công việc & kết quả (mỗi dòng một ý)"
                        htmlFor={fid(`experience.${i}.bullets`)}
                        error={err(`experience.${i}.bullets`)}
                        className="sm:col-span-2"
                      >
                        <Textarea
                          id={fid(`experience.${i}.bullets`)}
                          className="min-h-28 resize-y"
                          value={x.bulletsText}
                          onChange={(e) => setItem("experience", i, { bulletsText: e.target.value })}
                          placeholder={
                            "Lên kế hoạch và chạy quảng cáo cho 4 nhãn hàng.\nLàm báo cáo tuần bằng Looker Studio."
                          }
                        />
                      </Field>
                      <Field
                        label="Kỹ năng/công cụ đã dùng (cách nhau bằng dấu phẩy)"
                        htmlFor={fid(`experience.${i}.skills`)}
                        className="sm:col-span-2"
                      >
                        <Input
                          id={fid(`experience.${i}.skills`)}
                          value={x.skillsText}
                          onChange={(e) => setItem("experience", i, { skillsText: e.target.value })}
                          placeholder="Facebook Ads, GA4"
                        />
                      </Field>
                    </div>
                  </ItemCard>
                ))}
              </div>
            )}
          </Section>

          <Section
            title="Kỹ năng"
            description="Gõ rồi nhấn Enter hoặc dấu phẩy. Kỹ năng khớp JD sẽ được ưu tiên trên CV."
            id="ky-nang"
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                {v.skills.map((s) => (
                  <Badge key={s} variant="secondary" className="h-8 gap-1.5 pr-1.5 pl-3 text-sm">
                    {s}
                    <button
                      type="button"
                      aria-label={`Bỏ ${s}`}
                      onClick={() =>
                        set(
                          "skills",
                          v.skills.filter((x) => x !== s),
                        )
                      }
                      className="rounded-full p-0.5 hover:bg-background"
                    >
                      <Icon icon={Cancel01Icon} size={12} />
                    </button>
                  </Badge>
                ))}
              </div>
              <Input
                id="f-skills"
                list="skill-suggestions"
                value={skillDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.endsWith(",")) addSkill(val);
                  else setSkillDraft(val);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSkill(skillDraft);
                  }
                }}
                onBlur={() => skillDraft && addSkill(skillDraft)}
                placeholder="Ví dụ: Facebook Ads"
                aria-label="Thêm kỹ năng"
              />
              <datalist id="skill-suggestions">
                {skillSuggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
          </Section>

          <Section
            title="Dự án"
            id="du-an"
            action={
              v.projects.length < 10 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    set("projects", [...v.projects, { name: "", role: "", link: "", bulletsText: "", skillsText: "" }])
                  }
                >
                  <Icon icon={Add01Icon} /> Thêm dự án
                </Button>
              ) : null
            }
          >
            {v.projects.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có dự án.</p>
            ) : (
              <div className="flex flex-col gap-4">
                {v.projects.map((p, i) => (
                  <ItemCard key={i} label={`Dự án ${i + 1}`} onRemove={() => removeItem("projects", i)}>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field
                        label="Tên dự án"
                        htmlFor={fid(`projects.${i}.name`)}
                        error={err(`projects.${i}.name`)}
                        required
                      >
                        <Input
                          id={fid(`projects.${i}.name`)}
                          value={p.name}
                          onChange={(e) => setItem("projects", i, { name: e.target.value })}
                        />
                      </Field>
                      <Field label="Vai trò" htmlFor={fid(`projects.${i}.role`)}>
                        <Input
                          id={fid(`projects.${i}.role`)}
                          value={p.role}
                          onChange={(e) => setItem("projects", i, { role: e.target.value })}
                        />
                      </Field>
                      <Field
                        label="Liên kết"
                        htmlFor={fid(`projects.${i}.link`)}
                        error={err(`projects.${i}.link`)}
                        className="sm:col-span-2"
                      >
                        <Input
                          id={fid(`projects.${i}.link`)}
                          value={p.link}
                          onChange={(e) => setItem("projects", i, { link: e.target.value })}
                          placeholder="https://..."
                        />
                      </Field>
                      <Field
                        label="Mô tả (mỗi dòng một ý)"
                        htmlFor={fid(`projects.${i}.bullets`)}
                        className="sm:col-span-2"
                      >
                        <Textarea
                          id={fid(`projects.${i}.bullets`)}
                          className="min-h-24 resize-y"
                          value={p.bulletsText}
                          onChange={(e) => setItem("projects", i, { bulletsText: e.target.value })}
                        />
                      </Field>
                      <Field
                        label="Kỹ năng/công cụ (dấu phẩy)"
                        htmlFor={fid(`projects.${i}.skills`)}
                        className="sm:col-span-2"
                      >
                        <Input
                          id={fid(`projects.${i}.skills`)}
                          value={p.skillsText}
                          onChange={(e) => setItem("projects", i, { skillsText: e.target.value })}
                        />
                      </Field>
                    </div>
                  </ItemCard>
                ))}
              </div>
            )}
          </Section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section
              title="Ngoại ngữ"
              id="ngoai-ngu"
              action={
                v.languages.length < 10 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => set("languages", [...v.languages, { name: "", level: "" }])}
                  >
                    <Icon icon={Add01Icon} /> Thêm
                  </Button>
                ) : null
              }
            >
              <div className="flex flex-col gap-3">
                {v.languages.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có ngoại ngữ.</p> : null}
                {v.languages.map((l, i) => (
                  <div key={i} className="flex items-end gap-2">
                    <Field
                      label="Ngôn ngữ"
                      htmlFor={fid(`languages.${i}.name`)}
                      error={err(`languages.${i}.name`)}
                      className="flex-1"
                    >
                      <Input
                        id={fid(`languages.${i}.name`)}
                        value={l.name}
                        onChange={(e) => setItem("languages", i, { name: e.target.value })}
                        placeholder="Tiếng Anh"
                      />
                    </Field>
                    <Field label="Trình độ" htmlFor={fid(`languages.${i}.level`)} className="flex-1">
                      <Input
                        id={fid(`languages.${i}.level`)}
                        value={l.level}
                        onChange={(e) => setItem("languages", i, { level: e.target.value })}
                        placeholder="IELTS 6.5"
                      />
                    </Field>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Xoá ngoại ngữ"
                      onClick={() => removeItem("languages", i)}
                    >
                      <Icon icon={Delete02Icon} />
                    </Button>
                  </div>
                ))}
              </div>
            </Section>
            <Section
              title="Chứng chỉ"
              id="chung-chi"
              action={
                v.certificates.length < 15 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => set("certificates", [...v.certificates, { name: "", issuer: "", year: "" }])}
                  >
                    <Icon icon={Add01Icon} /> Thêm
                  </Button>
                ) : null
              }
            >
              <div className="flex flex-col gap-3">
                {v.certificates.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Chưa có chứng chỉ.</p>
                ) : null}
                {v.certificates.map((c, i) => (
                  <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl border p-3">
                    <div className="grid gap-2 sm:grid-cols-[1.5fr_1fr_5rem]">
                      <Input
                        aria-label="Tên chứng chỉ"
                        id={fid(`certificates.${i}.name`)}
                        value={c.name}
                        onChange={(e) => setItem("certificates", i, { name: e.target.value })}
                        placeholder="Tên chứng chỉ"
                        aria-invalid={Boolean(err(`certificates.${i}.name`)) || undefined}
                      />
                      <Input
                        aria-label="Đơn vị cấp"
                        value={c.issuer}
                        onChange={(e) => setItem("certificates", i, { issuer: e.target.value })}
                        placeholder="Đơn vị cấp"
                      />
                      <Input
                        aria-label="Năm"
                        className="font-mono"
                        inputMode="numeric"
                        value={c.year}
                        onChange={(e) =>
                          setItem("certificates", i, { year: e.target.value.replace(/\D/g, "").slice(0, 4) })
                        }
                        placeholder="Năm"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Xoá chứng chỉ"
                      onClick={() => removeItem("certificates", i)}
                    >
                      <Icon icon={Delete02Icon} />
                    </Button>
                  </div>
                ))}
              </div>
            </Section>
          </div>

          <Section
            title="Hoạt động"
            description="Câu lạc bộ, tình nguyện, sự kiện..."
            id="hoat-dong"
            action={
              v.activities.length < 10 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => set("activities", [...v.activities, { name: "", role: "", bulletsText: "" }])}
                >
                  <Icon icon={Add01Icon} /> Thêm hoạt động
                </Button>
              ) : null
            }
          >
            {v.activities.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có hoạt động.</p>
            ) : (
              <div className="flex flex-col gap-4">
                {v.activities.map((a, i) => (
                  <ItemCard key={i} label={`Hoạt động ${i + 1}`} onRemove={() => removeItem("activities", i)}>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field
                        label="Tên hoạt động"
                        htmlFor={fid(`activities.${i}.name`)}
                        error={err(`activities.${i}.name`)}
                        required
                      >
                        <Input
                          id={fid(`activities.${i}.name`)}
                          value={a.name}
                          onChange={(e) => setItem("activities", i, { name: e.target.value })}
                        />
                      </Field>
                      <Field label="Vai trò" htmlFor={fid(`activities.${i}.role`)}>
                        <Input
                          id={fid(`activities.${i}.role`)}
                          value={a.role}
                          onChange={(e) => setItem("activities", i, { role: e.target.value })}
                        />
                      </Field>
                      <Field
                        label="Mô tả (mỗi dòng một ý)"
                        htmlFor={fid(`activities.${i}.bullets`)}
                        className="sm:col-span-2"
                      >
                        <Textarea
                          id={fid(`activities.${i}.bullets`)}
                          className="min-h-20 resize-y"
                          value={a.bulletsText}
                          onChange={(e) => setItem("activities", i, { bulletsText: e.target.value })}
                        />
                      </Field>
                    </div>
                  </ItemCard>
                ))}
              </div>
            )}
          </Section>

          {classification ? (
            <Section
              title="Phân loại hồ sơ"
              description="Nhãn để sắp xếp hồ sơ, không phải đánh giá năng lực. Bạn xem, tự chọn lại hoặc tắt được."
              id="phan-loai"
            >
              <div className="flex flex-col gap-4">
                {classifyOff ? (
                  <p className="text-sm text-muted-foreground">
                    Bạn đang chọn không phân loại hồ sơ: không có nhãn nào được lưu.
                  </p>
                ) : classification.level ? (
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
                    <dt className="text-muted-foreground">Cấp bậc</dt>
                    <dd className="font-medium">
                      {CAREER_LEVEL_LABELS[classification.level]}{" "}
                      <span className="font-normal text-muted-foreground">
                        ({classification.levelSelf ? "bạn chọn" : "hệ thống ước lượng"})
                      </span>
                    </dd>
                    {classification.segment ? (
                      <>
                        <dt className="text-muted-foreground">Nhóm</dt>
                        <dd className="font-medium">
                          {CANDIDATE_SEGMENT_LABELS[classification.segment]}{" "}
                          <span className="font-normal text-muted-foreground">
                            ({classification.segmentSelf ? "bạn chọn" : "hệ thống ước lượng"})
                          </span>
                        </dd>
                      </>
                    ) : null}
                    <dt className="text-muted-foreground">Kinh nghiệm</dt>
                    <dd className="font-medium">
                      {classification.years > 0 ? `${formatNumber(classification.years)} năm` : "Chưa đủ 1 năm"}
                    </dd>
                  </dl>
                ) : (
                  <p className="text-sm text-muted-foreground">Chưa có nhãn. Nhãn được tính khi bạn lưu hồ sơ.</p>
                )}
                {classifyOff ? null : (
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="f-levelChoice">Cấp bậc của bạn</Label>
                      <NativeSelect
                        id="f-levelChoice"
                        value={levelChoice}
                        aria-describedby="f-classify-hint"
                        onChange={(e) => {
                          setLevelChoice(isCareerLevel(e.target.value) ? e.target.value : "");
                          setDirty(true);
                        }}
                      >
                        <option value="">Để hệ thống ước lượng</option>
                        {CAREER_LEVELS.map((l) => (
                          <option key={l} value={l}>
                            {CAREER_LEVEL_LABELS[l]}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="f-segmentChoice">Nhóm của bạn</Label>
                      <NativeSelect
                        id="f-segmentChoice"
                        value={segmentChoice}
                        aria-describedby="f-classify-hint"
                        onChange={(e) => {
                          setSegmentChoice(isCandidateSegment(e.target.value) ? e.target.value : "");
                          setDirty(true);
                        }}
                      >
                        <option value="">Để hệ thống ước lượng</option>
                        {CANDIDATE_SEGMENTS.map((g) => (
                          <option key={g} value={g}>
                            {CANDIDATE_SEGMENT_LABELS[g]}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                    <p id="f-classify-hint" className="text-xs text-muted-foreground md:col-span-2">
                      Thấy nhãn chưa đúng thì bạn tự chọn. Lựa chọn áp dụng khi bạn lưu hồ sơ và thay cho ước lượng của hệ
                      thống.
                    </p>
                  </div>
                )}
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox
                    className="mt-0.5"
                    checked={classifyOff}
                    onCheckedChange={(c) => {
                      setClassifyOff(c === true);
                      setDirty(true);
                    }}
                  />
                  <span>
                    Không phân loại hồ sơ của tôi
                    <span className="block text-xs text-muted-foreground">
                      Khi lưu, nhãn đang có bị xoá và hệ thống không tính nhãn mới cho tới khi bạn bỏ chọn ô này.
                    </span>
                  </span>
                </label>
                <p className="text-xs text-muted-foreground">
                  Nhãn được tính bằng quy tắc từ chức danh và số năm kinh nghiệm mỗi lần bạn lưu hồ sơ, không gửi cho nhà
                  cung cấp AI, không in lên CV và không hiển thị cho nhà tuyển dụng. Nếu bạn tham gia Kho ứng viên,
                  chuyên viên tuyển dụng của sharejob.vn thấy nhãn này và lọc hồ sơ theo nhãn: nhãn chưa đúng có thể
                  khiến hồ sơ không hiện khi họ lọc, nên bạn hãy xem và chỉnh lại.
                </p>
              </div>
            </Section>
          ) : null}
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-24 xl:self-start">
          <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold">Hồ sơ hoàn thiện</h2>
              <span className="font-mono text-lg font-semibold tabular">{completeness}%</span>
            </div>
            <Progress value={completeness} className="h-2" aria-label="Độ hoàn thiện hồ sơ" />
            {updatedAt ? (
              <p className="text-xs text-muted-foreground">Cập nhật lần cuối {formatDateTime(updatedAt)}</p>
            ) : null}
            <nav aria-label="Mục hồ sơ" className="flex flex-col text-sm">
              {[
                ["lien-he", "Thông tin liên hệ"],
                ["linh-vuc", "Lĩnh vực"],
                ["hoc-van", "Học vấn"],
                ["kinh-nghiem", "Kinh nghiệm"],
                ["ky-nang", "Kỹ năng"],
                ["du-an", "Dự án"],
                ["ngoai-ngu", "Ngoại ngữ & chứng chỉ"],
                ["hoat-dong", "Hoạt động"],
                ...(classification ? [["phan-loai", "Phân loại hồ sơ"]] : []),
              ].map(([id, label]) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className="rounded-lg px-2 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {label}
                </a>
              ))}
            </nav>
          </section>
          <section className="flex flex-col gap-2 rounded-2xl border bg-muted/40 p-5 text-sm">
            <h2 className="flex items-center gap-2 font-semibold">
              <Icon icon={LockIcon} className="text-success-foreground" /> Dữ liệu được mã hoá
            </h2>
            <p className="text-muted-foreground">
              Hồ sơ được lưu dưới dạng biến, mã hoá, và chỉ được điền vào CV trên máy chủ của chúng tôi - không gửi tới
              AI. Không nhập số CCCD, thông tin sức khoẻ hay tài khoản ngân hàng.
            </p>
          </section>
          <Button
            id={SAVE_BUTTON_IDS[1]}
            type="submit"
            variant="outline"
            size="lg"
            disabled={pending}
            className="xl:w-full"
          >
            <Icon icon={Tick02Icon} /> {saveLabel}
          </Button>
        </aside>
      </div>

      {/* Hồ sơ dài: đang gõ dở giữa trang vẫn lưu được ngay */}
      {dirty && !saveInView ? (
        <StickyBar>
          <span role="status" className="ml-3 text-sm font-medium">
            Có thay đổi chưa lưu
          </span>
          <Button type="submit" variant="brand" size="lg" disabled={pending}>
            <Icon icon={Tick02Icon} /> {saveLabel}
          </Button>
        </StickyBar>
      ) : null}
    </form>
  );
}
