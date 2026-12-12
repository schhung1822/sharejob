"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Alert02Icon,
  ArrowLeft01Icon,
  Delete02Icon,
  FloppyDiskIcon,
  SparklesIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { ConfirmDialog, MoreMenu } from "@/components/dialogs";
import { PageHeader } from "@/components/page";
import { ArticleBody } from "@/components/article/article-body";
import { ArticleCover } from "@/components/handbook/parts";
import { extractToc, readingMinutes, type HandbookCoverIcon } from "@/lib/handbook";
import {
  HANDBOOK_BODY_MAX,
  HANDBOOK_COVER_ICONS,
  HANDBOOK_COVER_ICON_LABELS,
  HANDBOOK_EXCERPT_MAX,
  HANDBOOK_MAX_TAGS,
  HANDBOOK_STATUSES,
  HANDBOOK_STATUS_LABELS,
  HANDBOOK_TONE_COUNT,
  coverImageError,
  normalizeSlugInput,
  parseTagsText,
  slugError,
  slugFromTitle,
  type HandbookArticleInput,
  type HandbookStatusValue,
} from "@/lib/handbook-admin";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { deleteHandbookArticle, saveHandbookArticle } from "@/server/admin/handbook";
import { Field, TextAreaField, TextField, useAction } from "../_components/client";
import { ToneBadge } from "../_components/ui";
import { UnsavedLinkGuard } from "../tri-thuc/_components/unsaved-guard";
import { useUnsaved } from "../tri-thuc/_components/use-unsaved";

export type EditorForm = {
  title: string;
  slug: string;
  excerpt: string;
  categoryId: string;
  /** Các thẻ cách nhau bằng dấu phẩy */
  tagsText: string;
  body: string;
  coverIcon: HandbookCoverIcon;
  coverTone: number;
  coverImage: string;
  aiAssisted: boolean;
  status: HandbookStatusValue;
  /** Để trống = bài mới xuống cuối danh sách / giữ nguyên số cũ khi sửa */
  sortOrder: string;
};

export type EditorMeta = {
  id: string | null;
  /** Đường dẫn và trạng thái đang lưu trong cơ sở dữ liệu (khác với giá trị đang gõ trong form) */
  savedSlug: string | null;
  savedStatus: HandbookStatusValue | null;
  updatedLabel: string | null;
};

function toInput(v: EditorForm): HandbookArticleInput {
  const order = v.sortOrder.trim();
  return {
    title: v.title,
    slug: v.slug.replace(/-+$/, ""),
    excerpt: v.excerpt,
    categoryId: v.categoryId,
    tags: parseTagsText(v.tagsText),
    body: v.body,
    coverIcon: v.coverIcon,
    coverTone: v.coverTone,
    coverImage: v.coverImage,
    aiAssisted: v.aiAssisted,
    status: v.status,
    sortOrder: order === "" || Number.isNaN(Number(order)) ? null : Number(order),
  };
}

function Section({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-5 rounded-2xl border bg-card p-5 md:p-6", className)}>
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function HandbookEditor({
  meta,
  initial,
  categories,
  images,
}: {
  meta: EditorMeta;
  initial: EditorForm;
  categories: Array<{ id: string; name: string }>;
  images: string[];
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [value, setValue] = React.useState<EditorForm>(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  // Bài mới: đường dẫn tự theo tiêu đề cho tới khi người soạn tự gõ vào ô đường dẫn
  const [slugTouched, setSlugTouched] = React.useState(meta.id !== null);
  const [view, setView] = React.useState<"edit" | "preview">("edit");
  const [delOpen, setDelOpen] = React.useState(false);
  const { dirty, markSaved } = useUnsaved(value, initial);

  const set = <K extends keyof EditorForm>(key: K, next: EditorForm[K]) => {
    setValue((v) => ({ ...v, [key]: next }));
    setErrors((e) => (e[key] ? Object.fromEntries(Object.entries(e).filter(([k]) => k !== key)) : e));
  };

  const deferredBody = React.useDeferredValue(value.body);
  const toc = React.useMemo(() => extractToc(deferredBody), [deferredBody]);
  const category = categories.find((c) => c.id === value.categoryId);
  const slugForHint = value.slug.replace(/-+$/, "");
  const slugWarning = value.slug ? slugError(slugForHint) : null;
  const imageWarning = coverImageError(value.coverImage);
  const slugWillBreakLink =
    meta.savedStatus === "PUBLISHED" && meta.savedSlug !== null && slugForHint !== meta.savedSlug && !slugWarning;
  const cover = {
    icon: value.coverIcon,
    tone: value.coverTone,
    ...(value.coverImage.trim() && !imageWarning ? { image: value.coverImage.trim() } : {}),
  };

  async function save() {
    const r = await run(() => saveHandbookArticle({ ...toInput(value), id: meta.id ?? undefined }), {
      refresh: false,
    });
    if (!r.ok) {
      setErrors(r.fieldErrors ?? {});
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setErrors({});
    for (const w of r.data.warnings) toast.warning(w);
    markSaved(value);
    if (meta.id) router.refresh();
    else router.replace(`/admin/cam-nang/${r.data.id}`);
  }

  const moreItems = meta.id
    ? [
        ...(meta.savedStatus === "PUBLISHED" && meta.savedSlug
          ? [{ label: "Xem bài trên trang", icon: ViewIcon, href: `/cam-nang/${meta.savedSlug}` }]
          : []),
        { label: "Xoá bài viết", icon: Delete02Icon, destructive: true, onSelect: () => setDelOpen(true) },
      ]
    : [];

  const words = value.body.trim() ? value.body.trim().split(/\s+/).length : 0;

  return (
    <>
      <UnsavedLinkGuard dirty={dirty} />
      <PageHeader
        title={meta.id ? "Sửa bài viết" : "Viết bài mới"}
        description={
          meta.id
            ? `Lần sửa gần nhất ${meta.updatedLabel ?? "-"}. Bài đã đăng cập nhật ở trang Cẩm nang ngay khi bạn lưu.`
            : "Bài mới lưu ở trạng thái bản nháp cho tới khi bạn chọn Đã đăng."
        }
        more={<MoreMenu items={moreItems} />}
        action={
          <Button variant="brand" size="lg" disabled={pending} onClick={save}>
            <Icon icon={FloppyDiskIcon} /> {pending ? "Đang lưu..." : "Lưu bài viết"}
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <Link
            prefetch={false}
            href="/admin/cam-nang"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <Icon icon={ArrowLeft01Icon} /> Danh sách bài viết
          </Link>
          {dirty ? <ToneBadge tone="warning">Có thay đổi chưa lưu</ToneBadge> : null}
        </div>
      </PageHeader>

      <Section title="Thông tin bài viết">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField
            id="hb-title"
            label="Tiêu đề"
            className="md:col-span-2"
            maxLength={160}
            value={value.title}
            error={errors.title}
            onChange={(e) => {
              const title = e.target.value;
              setValue((v) => ({ ...v, title, ...(slugTouched ? {} : { slug: slugFromTitle(title) }) }));
              setErrors((er) => ({ ...er, title: "", ...(slugTouched ? {} : { slug: "" }) }));
            }}
          />

          <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
            <Label htmlFor="hb-slug">Đường dẫn</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id="hb-slug"
                className="min-w-60 flex-1 font-mono"
                maxLength={80}
                value={value.slug}
                aria-invalid={errors.slug || slugWarning ? true : undefined}
                aria-describedby="hb-slug-hint"
                onChange={(e) => {
                  setSlugTouched(true);
                  set("slug", normalizeSlugInput(e.target.value));
                }}
                onBlur={() => set("slug", value.slug.replace(/-+$/, ""))}
              />
              {slugTouched && value.title.trim() ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSlugTouched(false);
                    set("slug", slugFromTitle(value.title));
                  }}
                >
                  Tạo lại từ tiêu đề
                </Button>
              ) : null}
            </div>
            {errors.slug || slugWarning ? (
              <p className="text-xs text-destructive" role="alert">
                {errors.slug || slugWarning}
              </p>
            ) : null}
            <p id="hb-slug-hint" className="text-xs text-muted-foreground">
              Địa chỉ bài: <span className="font-mono">/cam-nang/{slugForHint || "..."}</span>. Chỉ dùng chữ thường
              không dấu, số và dấu gạch ngang.
            </p>
          </div>
          {slugWillBreakLink ? (
            <p role="note" className="flex gap-2.5 rounded-xl bg-warning/15 px-3 py-2.5 text-sm md:col-span-2">
              <Icon icon={Alert02Icon} size={18} className="mt-0.5 shrink-0 text-warning-foreground" />
              <span>
                Bài đang hiển thị ở <span className="font-mono">/cam-nang/{meta.savedSlug}</span>. Đổi đường dẫn thì
                link cũ (đã chia sẻ hoặc đã được tìm kiếm lập chỉ mục) sẽ không mở được nữa.
              </span>
            </p>
          ) : null}

          <TextAreaField
            id="hb-excerpt"
            label="Tóm tắt"
            className="md:col-span-2"
            rows={3}
            maxLength={HANDBOOK_EXCERPT_MAX}
            value={value.excerpt}
            error={errors.excerpt}
            hint={`1-2 câu hiện ở thẻ bài viết và đầu bài. ${formatNumber(value.excerpt.length)}/${HANDBOOK_EXCERPT_MAX} ký tự.`}
            onChange={(e) => set("excerpt", e.target.value)}
          />

          <Field id="hb-category" label="Chủ đề" error={errors.categoryId}>
            <Select value={value.categoryId} onValueChange={(v) => set("categoryId", v)}>
              <SelectTrigger
                id="hb-category"
                className="h-10 w-full"
                aria-invalid={errors.categoryId ? true : undefined}
              >
                <SelectValue placeholder="Chọn chủ đề" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!categories.length ? (
              <p className="text-xs text-destructive">
                Chưa có chủ đề nào. Quay lại danh sách, chọn Thêm › Quản lý chủ đề để tạo trước.
              </p>
            ) : null}
          </Field>

          <Field
            id="hb-status"
            label="Trạng thái"
            error={errors.status}
            hint={
              value.status === "PUBLISHED"
                ? "Bài hiện ở trang Cẩm nang ngay sau khi bạn lưu."
                : "Bản nháp không hiện ở trang công khai."
            }
          >
            <Select value={value.status} onValueChange={(v) => set("status", v as HandbookStatusValue)}>
              <SelectTrigger id="hb-status" className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {HANDBOOK_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {HANDBOOK_STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <TextField
            id="hb-tags"
            label="Thẻ"
            value={value.tagsText}
            error={errors.tags}
            hint={`Cách nhau bằng dấu phẩy, tối đa ${HANDBOOK_MAX_TAGS} thẻ. Ví dụ: CV, JD, Ứng tuyển.`}
            onChange={(e) => set("tagsText", e.target.value)}
          />

          <TextField
            id="hb-order"
            label="Thứ tự hiển thị"
            type="number"
            inputMode="numeric"
            min={0}
            max={9999}
            value={value.sortOrder}
            error={errors.sortOrder}
            hint={
              meta.id
                ? "Số nhỏ hiện trước; bài đầu tiên đã đăng là bài nổi bật. Đổi nhanh bằng mũi tên ở danh sách."
                : "Số nhỏ hiện trước. Để trống thì bài xuống cuối danh sách."
            }
            onChange={(e) => set("sortOrder", e.target.value)}
          />

          <div className="flex items-start gap-3 md:col-span-2">
            <Checkbox
              id="hb-ai"
              className="mt-0.5"
              checked={value.aiAssisted}
              onCheckedChange={(c) => set("aiAssisted", c === true)}
            />
            <div className="flex flex-col gap-1">
              <Label htmlFor="hb-ai" className="flex items-center gap-1.5">
                <Icon icon={SparklesIcon} className="text-brand-blue" /> Bài có AI hỗ trợ soạn
              </Label>
              <p className="text-xs text-muted-foreground">
                Bật thì cuối bài hiện nhãn &ldquo;Nội dung được hỗ trợ bởi AI&rdquo; theo Luật Trí tuệ nhân tạo
                134/2025. Bài có dùng AI để viết hoặc viết lại thì bạn nên bật ô này.
              </p>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Ảnh bìa" description="Chưa có ảnh thì trang tự vẽ ảnh bìa theo biểu tượng và tông màu bạn chọn.">
        <div className="grid gap-6 md:grid-cols-[minmax(0,18rem)_1fr]">
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-muted-foreground">Xem trước</p>
            <ArticleCover cover={cover} iconSize={44} className="group aspect-[16/10] w-full rounded-2xl border" />
          </div>
          <div className="flex flex-col gap-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="hb-icon" label="Biểu tượng">
                <Select value={value.coverIcon} onValueChange={(v) => set("coverIcon", v as HandbookCoverIcon)}>
                  <SelectTrigger id="hb-icon" className="h-10 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {HANDBOOK_COVER_ICONS.map((icon) => (
                      <SelectItem key={icon} value={icon}>
                        {HANDBOOK_COVER_ICON_LABELS[icon]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <div className="flex flex-col gap-1.5">
                <span id="hb-tone-label" className="text-sm leading-none font-medium">
                  Tông màu
                </span>
                <div role="radiogroup" aria-labelledby="hb-tone-label" className="flex flex-wrap gap-2">
                  {Array.from({ length: HANDBOOK_TONE_COUNT }, (_, tone) => (
                    <button
                      key={tone}
                      type="button"
                      role="radio"
                      aria-checked={value.coverTone === tone}
                      aria-label={`Tông màu ${tone + 1}`}
                      onClick={() => set("coverTone", tone)}
                      className={cn(
                        "overflow-hidden rounded-lg border-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                        value.coverTone === tone ? "border-primary" : "border-transparent",
                      )}
                    >
                      <ArticleCover
                        cover={{ icon: value.coverIcon, tone }}
                        iconSize={14}
                        className="h-10 w-12 [&>span]:p-1.5"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <TextField
              id="hb-image"
              label="Ảnh bìa (không bắt buộc)"
              placeholder="/handbook/ten-anh.webp"
              list="hb-images"
              maxLength={200}
              value={value.coverImage}
              error={errors.coverImage || (imageWarning ?? undefined)}
              hint="Đường dẫn ảnh đã có trong thư mục public/handbook của dự án (.webp, .jpg, .png). Để trống nếu dùng ảnh vẽ sẵn."
              onChange={(e) => set("coverImage", e.target.value)}
            />
            <datalist id="hb-images">
              {images.map((path) => (
                <option key={path} value={path} />
              ))}
            </datalist>
          </div>
        </div>
      </Section>

      <Section
        title="Nội dung"
        description='Viết bằng markdown. Mỗi mục lớn mở bằng "## Tên mục" - các mục này tạo mục lục của bài. Không dùng HTML.'
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Chế độ soạn bài" className="flex w-fit gap-1 rounded-4xl bg-muted p-1 xl:hidden">
            {(
              [
                ["edit", "Soạn thảo"],
                ["preview", "Xem trước"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => setView(id)}
                className={cn(
                  "rounded-4xl px-4 py-1.5 text-sm font-medium text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  view === id && "bg-background text-foreground shadow-sm",
                )}
              >
                {label}
              </button>
            ))}
          </nav>
          <p className="text-xs text-muted-foreground tabular">
            {formatNumber(words)} từ · {readingMinutes(deferredBody)} phút đọc · {toc.length} mục ·{" "}
            {formatNumber(value.body.length)}/{formatNumber(HANDBOOK_BODY_MAX)} ký tự
          </p>
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
          <div className={cn("flex min-w-0 flex-col gap-1.5", view === "preview" && "hidden xl:flex")}>
            <Label htmlFor="hb-body">Nội dung (markdown)</Label>
            <textarea
              id="hb-body"
              spellCheck
              lang="vi"
              aria-invalid={errors.body ? true : undefined}
              aria-describedby="hb-body-hint"
              className="max-h-[44rem] min-h-[32rem] w-full resize-y rounded-xl border border-input bg-input/30 px-3 py-3 font-mono text-sm leading-6 outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20"
              placeholder={"Mở bài ngắn gọn...\n\n## Mục thứ nhất\n\nNội dung mục.\n\n- Ý một\n- Ý hai"}
              value={value.body}
              onChange={(e) => set("body", e.target.value)}
            />
            {errors.body ? (
              <p className="text-xs text-destructive" role="alert">
                {errors.body}
              </p>
            ) : null}
            <p id="hb-body-hint" className="text-xs text-muted-foreground">
              <strong className="font-semibold">**đậm**</strong> · <span className="font-mono">- ý</span> gạch đầu dòng
              · <span className="font-mono">1. ý</span> đánh số · <span className="font-mono">[chữ](https://...)</span>{" "}
              liên kết · bảng kiểu GitHub. Nên viết lời khuyên thực hành, không nêu số liệu thống kê hay trích dẫn khi
              chưa có nguồn.
            </p>
          </div>

          <div className={cn("flex min-w-0 flex-col gap-1.5", view === "edit" && "hidden xl:flex")}>
            <p className="text-sm leading-none font-medium">Xem trước (giống trang công khai)</p>
            <div className="max-h-[44rem] min-h-[32rem] overflow-y-auto rounded-xl border bg-background p-5">
              <div className="flex flex-col gap-5">
                <ArticleCover cover={cover} iconSize={56} className="group aspect-[16/6] w-full rounded-2xl border" />
                <div className="flex flex-col gap-2">
                  <p className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                    <span className="text-primary">{category?.name ?? "Chủ đề"}</span> · {readingMinutes(deferredBody)}{" "}
                    phút đọc
                  </p>
                  <h3 className="text-2xl leading-tight font-semibold tracking-tight text-balance">
                    {value.title.trim() || "Tiêu đề bài viết"}
                  </h3>
                  {value.excerpt.trim() ? (
                    <p className="text-base leading-relaxed text-muted-foreground">{value.excerpt}</p>
                  ) : null}
                </div>
                {toc.length > 1 ? (
                  <nav aria-label="Mục lục bài viết" className="rounded-xl border bg-card px-4 py-3">
                    <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Mục lục</p>
                    <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm">
                      {toc.map((t) => (
                        <li key={t.id}>{t.title}</li>
                      ))}
                    </ol>
                  </nav>
                ) : null}
                {deferredBody.trim() ? (
                  // toc rỗng: ArticleBody gắn id tiêu đề bằng bộ đếm nên chỉ đúng khi dựng ở máy chủ (Strict Mode dựng
                  // đôi ở trình duyệt làm lệch id). Bản xem trước không cần neo mục lục.
                  <ArticleBody id="hb-preview-body" body={deferredBody} toc={[]} className="max-w-none" />
                ) : (
                  <p className="text-sm text-muted-foreground">Nội dung bạn gõ sẽ hiện ở đây.</p>
                )}
                {value.aiAssisted ? (
                  <p
                    role="note"
                    className="flex items-start gap-2 rounded-2xl border border-dashed bg-card/60 px-4 py-3 text-sm text-muted-foreground"
                  >
                    <Icon icon={SparklesIcon} size={18} className="mt-0.5 text-brand-blue" />
                    <span>
                      Nội dung được hỗ trợ bởi AI. Đây là hướng dẫn chung - bạn tham khảo và điều chỉnh theo hoàn cảnh
                      của mình.
                    </span>
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </Section>

      <ConfirmDialog
        open={delOpen}
        onOpenChange={setDelOpen}
        title="Xoá bài viết này?"
        description={`Bài "${initial.title}" sẽ biến mất khỏi trang Cẩm nang và không khôi phục được. Muốn giữ lại, bạn chỉ cần chuyển về bản nháp.`}
        confirmLabel="Xoá bài viết"
        onConfirm={async () => {
          if (!meta.id) return true;
          const r = await run(() => deleteHandbookArticle({ id: meta.id! }), { refresh: false });
          if (r.ok) router.replace("/admin/cam-nang");
          return r.ok;
        }}
      />
    </>
  );
}
