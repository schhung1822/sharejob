"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Alert02Icon,
  ArrowLeft01Icon,
  Cancel01Icon,
  Delete02Icon,
  FloppyDiskIcon,
  Image01Icon,
  SparklesIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Icon } from "@/components/icon";
import { ConfirmDialog, MoreMenu } from "@/components/dialogs";
import { PageHeader } from "@/components/page";
import { SelectField } from "@/components/form-fields";
import { ArticleBody } from "@/components/article/article-body";
import { ArticleEditor } from "@/components/article/article-editor";
import { ArticleCover } from "@/components/handbook/parts";
import { markdownToText } from "@/lib/article-doc";
import { extractToc, readingMinutes, type HandbookCoverIcon } from "@/lib/handbook";
import {
  HANDBOOK_BODY_MAX,
  HANDBOOK_EXCERPT_MAX,
  HANDBOOK_MAX_TAGS,
  HANDBOOK_TITLE_MAX,
  coverImageError,
  normalizeSlugInput,
  normalizeTags,
  parseTagsText,
  slugError,
  slugFromTitle,
  type HandbookArticleInput,
  type HandbookStatusValue,
} from "@/lib/handbook-admin";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { deleteHandbookArticle, saveHandbookArticle } from "@/server/admin/handbook";
import { TextField, useAction } from "../_components/client";
import { ToneBadge } from "../_components/ui";
import { UnsavedLinkGuard } from "@/components/unsaved-link-guard";
import { useUnsaved } from "../tri-thuc/_components/use-unsaved";
import { CoverDialog } from "./cover-dialog";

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

const BODY_ID = "hb-body";

function SideCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Ô gõ không viền nằm ngay trên bài; tự cao theo chữ, Enter sang ô kế tiếp. */
function InlineText({
  id,
  label,
  error,
  className,
  onText,
  onEnter,
  ...props
}: Omit<React.ComponentProps<"textarea">, "onChange"> & {
  id: string;
  label: string;
  error?: string;
  onText: (v: string) => void;
  onEnter: () => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <textarea
        id={id}
        rows={1}
        lang="vi"
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(
          "-mx-3 field-sizing-content w-[calc(100%+1.5rem)] resize-none rounded-xl px-3 py-1.5 transition-colors outline-none placeholder:text-muted-foreground hover:bg-muted/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:ring-[3px] aria-invalid:ring-destructive/30",
          className,
        )}
        onChange={(e) => onText(e.target.value.replace(/\s*\n\s*/g, " "))}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          onEnter();
        }}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Thẻ của bài: gõ rồi Enter hoặc dấu phẩy để thêm, Xoá lùi ở ô trống để bỏ thẻ cuối. */
function TagInput({ value, error, onChange }: { value: string; error?: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const tags = parseTagsText(value);
  const commit = (next: string[]) => onChange(normalizeTags(next).join(", "));
  const add = (text: string) => {
    if (text.trim()) commit([...tags, ...parseTagsText(text)]);
    setDraft("");
  };
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="hb-tags">Thẻ</Label>
      <div
        className={cn(
          "flex min-h-10 flex-wrap items-center gap-1.5 rounded-xl border border-input bg-input/30 p-1.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
          error && "border-destructive",
        )}
      >
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex h-7 items-center gap-0.5 rounded-4xl bg-secondary pr-0.5 pl-3 text-xs font-medium text-secondary-foreground"
          >
            {tag}
            <button
              type="button"
              aria-label={`Bỏ thẻ ${tag}`}
              className="flex size-6 items-center justify-center rounded-full outline-none hover:bg-foreground/10 focus-visible:ring-[3px] focus-visible:ring-ring/50"
              onClick={() => {
                commit(tags.filter((t) => t !== tag));
                inputRef.current?.focus();
              }}
            >
              <Icon icon={Cancel01Icon} size={12} />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          id="hb-tags"
          value={draft}
          aria-invalid={error ? true : undefined}
          aria-describedby="hb-tags-hint"
          placeholder={tags.length ? "Thêm thẻ" : "Ví dụ: CV, Phỏng vấn"}
          className="h-7 min-w-24 flex-1 bg-transparent px-1.5 text-sm outline-none placeholder:text-muted-foreground"
          onChange={(e) => (/[,;\n]/.test(e.target.value) ? add(e.target.value) : setDraft(e.target.value))}
          onBlur={() => add(draft)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add(draft);
            } else if (e.key === "Backspace" && !draft && tags.length) commit(tags.slice(0, -1));
          }}
        />
      </div>
      <p
        id="hb-tags-hint"
        role={error ? "alert" : undefined}
        className={cn("text-xs", error ? "text-destructive" : "text-muted-foreground")}
      >
        {error || `Gõ rồi bấm Enter. Tối đa ${HANDBOOK_MAX_TAGS} thẻ.`}
      </p>
    </div>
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
  const [preview, setPreview] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [coverOpen, setCoverOpen] = React.useState(false);
  const [delOpen, setDelOpen] = React.useState(false);
  const { dirty, markSaved } = useUnsaved(value, initial);
  // Thanh lưu dưới đáy chỉ hiện khi nút lưu ở đầu trang đã trôi khỏi màn hình
  const headSaveRef = React.useRef<HTMLSpanElement>(null);
  const [headSaveVisible, setHeadSaveVisible] = React.useState(true);
  React.useEffect(() => {
    const el = headSaveRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setHeadSaveVisible(entry!.isIntersecting), {
      rootMargin: "-68px 0px 0px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const patch = (next: Partial<EditorForm>) => {
    setValue((v) => ({ ...v, ...next }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in next))));
  };

  const deferredBody = React.useDeferredValue(value.body);
  const toc = React.useMemo(() => extractToc(deferredBody), [deferredBody]);
  const words = React.useMemo(() => {
    const text = markdownToText(deferredBody);
    return text ? text.split(" ").length : 0;
  }, [deferredBody]);
  const minutes = readingMinutes(deferredBody);
  const category = categories.find((c) => c.id === value.categoryId);
  const slugForHint = value.slug.replace(/-+$/, "");
  const slugWarning = value.slug ? slugError(slugForHint) : null;
  const slugProblem = errors.slug || slugWarning;
  const slugWillBreakLink =
    meta.savedStatus === "PUBLISHED" && meta.savedSlug !== null && slugForHint !== meta.savedSlug && !slugWarning;
  const bodyOver = value.body.length > HANDBOOK_BODY_MAX;
  const cover = {
    icon: value.coverIcon,
    tone: value.coverTone,
    ...(value.coverImage.trim() && !coverImageError(value.coverImage) ? { image: value.coverImage.trim() } : {}),
  };
  const published = value.status === "PUBLISHED";
  const saveLabel = published && meta.savedStatus !== "PUBLISHED" ? "Lưu và đăng bài" : "Lưu bài viết";

  async function save() {
    if (uploading) return void toast.info("Đợi ảnh tải lên xong rồi lưu nhé.");
    const r = await run(() => saveHandbookArticle({ ...toInput(value), id: meta.id ?? undefined }), {
      refresh: false,
    });
    if (!r.ok) {
      setErrors(r.fieldErrors ?? {});
      setPreview(false);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setErrors({});
    for (const w of r.data.warnings) toast.warning(w);
    markSaved(value);
    if (meta.id) router.refresh();
    else router.replace(`/admin/cam-nang/${r.data.id}`);
  }

  // Ctrl/⌘ + S lưu bài
  const saveRef = React.useRef(save);
  React.useEffect(() => {
    saveRef.current = save;
  });
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "s" || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (!pending) void saveRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending]);

  const focus = (id: string) => document.getElementById(id)?.focus();
  const goToSection = (index: number) => {
    const root = document.getElementById(preview ? "hb-preview-body" : BODY_ID);
    root?.querySelectorAll("h2")[index]?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  const moreItems = meta.id
    ? [
        ...(meta.savedStatus === "PUBLISHED" && meta.savedSlug
          ? [{ label: "Xem bài trên trang", icon: ViewIcon, href: `/cam-nang/${meta.savedSlug}` }]
          : []),
        { label: "Xoá bài viết", icon: Delete02Icon, destructive: true, onSelect: () => setDelOpen(true) },
      ]
    : [];

  return (
    <>
      <UnsavedLinkGuard dirty={dirty} />
      <PageHeader
        title={meta.id ? "Sửa bài viết" : "Viết bài mới"}
        description={
          meta.id
            ? `Lần sửa gần nhất ${meta.updatedLabel ?? "-"}. Bài đã đăng đổi trên trang Cẩm nang ngay khi bạn lưu.`
            : "Gõ thẳng lên bài, hiện sao thì trang Cẩm nang hiện vậy."
        }
        more={<MoreMenu items={moreItems} />}
        action={
          <span ref={headSaveRef} className="inline-flex">
            <Button variant="brand" size="lg" disabled={pending} onClick={save}>
              <Icon icon={FloppyDiskIcon} /> {pending ? "Đang lưu..." : saveLabel}
            </Button>
          </span>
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

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 rounded-3xl border bg-card">
          <div className="relative">
            <ArticleCover
              cover={cover}
              iconSize={56}
              className="aspect-[16/7] w-full rounded-t-[calc(1.5rem-1px)] md:aspect-[16/5]"
            />
            <div
              role="group"
              aria-label="Chế độ xem bài"
              className="absolute top-3 left-3 flex gap-1 rounded-4xl bg-card p-1 shadow-card-hover"
            >
              {[false, true].map((mode) => (
                <button
                  key={String(mode)}
                  type="button"
                  aria-pressed={preview === mode}
                  onClick={() => setPreview(mode)}
                  className={cn(
                    "h-8 rounded-4xl px-3.5 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    preview === mode && "bg-primary text-primary-foreground hover:text-primary-foreground",
                  )}
                >
                  {mode ? "Xem trước" : "Soạn bài"}
                </button>
              ))}
            </div>
            {preview ? null : (
              <Button
                type="button"
                variant="outline"
                className="absolute right-3 bottom-3 border-transparent bg-card shadow-card-hover hover:bg-muted dark:bg-card"
                aria-invalid={errors.coverImage ? true : undefined}
                onClick={() => setCoverOpen(true)}
              >
                <Icon icon={Image01Icon} /> Đổi ảnh bìa
              </Button>
            )}
          </div>
          {errors.coverImage ? (
            <p role="alert" className="px-5 pt-3 text-xs text-destructive md:px-10">
              {errors.coverImage}
            </p>
          ) : null}

          <div className="mx-auto flex w-full max-w-[53rem] flex-col gap-2 px-5 pt-7 pb-6 md:px-10">
            <p className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
              <span className="text-primary">{category?.name ?? "Chưa chọn chủ đề"}</span> · {minutes} phút đọc
            </p>
            {preview ? (
              <>
                <h2 className="text-3xl leading-tight font-semibold tracking-tight text-balance md:text-4xl">
                  {value.title.trim() || "Tiêu đề bài viết"}
                </h2>
                <p className="pt-1 text-base leading-relaxed text-muted-foreground md:text-lg">{value.excerpt}</p>
              </>
            ) : (
              <>
                <InlineText
                  id="hb-title"
                  label="Tiêu đề"
                  placeholder="Tiêu đề bài viết"
                  maxLength={HANDBOOK_TITLE_MAX}
                  className="text-3xl leading-tight font-semibold tracking-tight md:text-4xl"
                  value={value.title}
                  error={errors.title}
                  onText={(title) => patch({ title, ...(slugTouched ? {} : { slug: slugFromTitle(title) }) })}
                  onEnter={() => focus("hb-excerpt")}
                />
                <InlineText
                  id="hb-excerpt"
                  label="Tóm tắt"
                  placeholder="Tóm tắt 1-2 câu, hiện ở thẻ bài viết và đầu bài"
                  maxLength={HANDBOOK_EXCERPT_MAX}
                  className="text-base leading-relaxed text-muted-foreground md:text-lg"
                  value={value.excerpt}
                  error={errors.excerpt}
                  onText={(excerpt) => patch({ excerpt })}
                  onEnter={() => focus(BODY_ID)}
                />
              </>
            )}
          </div>

          {/* Ẩn chứ không gỡ khi xem trước, để còn hoàn tác được */}
          <div hidden={preview}>
            <ArticleEditor
              id={BODY_ID}
              label="Nội dung bài viết"
              value={value.body}
              invalid={Boolean(errors.body) || bodyOver}
              describedBy="hb-body-status"
              images={images}
              onUploadingChange={setUploading}
              placeholder="Mở bài vài câu, rồi bấm Mục lớn để mở từng phần..."
              barClassName="sticky top-16 z-10 md:top-[4.25rem]"
              className="mx-auto w-full max-w-[53rem] px-5 py-7 md:px-10"
              onChange={(body) => patch({ body })}
            />
          </div>
          {preview ? (
            <div className="mx-auto w-full max-w-[53rem] border-t px-5 py-7 md:px-10">
              {value.body.trim() ? (
                // toc rỗng: ArticleBody gắn id tiêu đề bằng bộ đếm nên chỉ đúng khi dựng ở máy chủ (Strict Mode dựng
                // đôi ở trình duyệt làm lệch id). Bản xem trước không cần neo mục lục.
                <ArticleBody id="hb-preview-body" body={value.body} toc={[]} className="max-w-none" />
              ) : (
                <p className="text-sm text-muted-foreground">Bài chưa có nội dung.</p>
              )}
              {value.aiAssisted ? (
                <p
                  role="note"
                  className="mt-8 flex items-start gap-2 rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground"
                >
                  <Icon icon={SparklesIcon} size={18} className="mt-0.5 text-brand-blue" />
                  <span>
                    Nội dung được hỗ trợ bởi AI. Đây là hướng dẫn chung - bạn tham khảo và điều chỉnh theo hoàn cảnh của
                    mình.
                  </span>
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t px-5 py-3 text-xs md:px-10">
            <p className="text-muted-foreground tabular">
              {formatNumber(words)} từ · {minutes} phút đọc · {toc.length} mục lớn
            </p>
            <p
              id="hb-body-status"
              role={errors.body || bodyOver ? "alert" : undefined}
              className={errors.body || bodyOver ? "text-destructive" : "text-muted-foreground"}
            >
              {errors.body ||
                (bodyOver
                  ? `Nội dung dài quá ${formatNumber(value.body.length - HANDBOOK_BODY_MAX)} ký tự`
                  : "Chỉ nêu số liệu, trích dẫn khi có nguồn.")}
            </p>
          </div>
        </div>

        <aside aria-label="Cài đặt bài viết" className="flex min-w-0 flex-col gap-5">
          <SideCard title="Đăng bài">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <Label htmlFor="hb-status">Hiện ở trang Cẩm nang</Label>
                <p id="hb-status-hint" className="text-xs text-muted-foreground">
                  {published ? "Khách đọc được ngay sau khi bạn lưu." : "Đang là bản nháp, khách không thấy."}
                </p>
              </div>
              <Switch
                id="hb-status"
                checked={published}
                aria-describedby="hb-status-hint"
                onCheckedChange={(on) => patch({ status: on ? "PUBLISHED" : "DRAFT" })}
              />
            </div>
            <SelectField
              id="hb-category"
              label="Chủ đề"
              placeholder="Chọn chủ đề"
              value={value.categoryId}
              error={
                errors.categoryId ||
                (categories.length ? undefined : "Chưa có chủ đề. Tạo ở danh sách bài, mục Thêm › Quản lý chủ đề.")
              }
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              onChange={(categoryId) => patch({ categoryId })}
            />
            <TagInput value={value.tagsText} error={errors.tags} onChange={(tagsText) => patch({ tagsText })} />
            <div className="flex items-start justify-between gap-3 border-t pt-4">
              <div className="flex flex-col gap-0.5">
                <Label htmlFor="hb-ai">Có AI hỗ trợ viết</Label>
                <p id="hb-ai-hint" className="text-xs text-muted-foreground">
                  Cuối bài ghi &ldquo;Nội dung được hỗ trợ bởi AI&rdquo;, luật bắt buộc khi có dùng AI.
                </p>
              </div>
              <Switch
                id="hb-ai"
                checked={value.aiAssisted}
                aria-describedby="hb-ai-hint"
                onCheckedChange={(aiAssisted) => patch({ aiAssisted })}
              />
            </div>
          </SideCard>

          <SideCard title="Địa chỉ và vị trí">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="hb-slug">Đường dẫn</Label>
              <Input
                id="hb-slug"
                className="font-mono text-sm"
                maxLength={80}
                value={value.slug}
                aria-invalid={slugProblem ? true : undefined}
                aria-describedby="hb-slug-hint"
                onChange={(e) => {
                  setSlugTouched(true);
                  patch({ slug: normalizeSlugInput(e.target.value) });
                }}
                onBlur={() => value.slug !== slugForHint && patch({ slug: slugForHint })}
              />
              <p
                id="hb-slug-hint"
                role={slugProblem ? "alert" : undefined}
                className={cn("text-xs break-all", slugProblem ? "text-destructive" : "text-muted-foreground")}
              >
                {slugProblem || `/cam-nang/${slugForHint || "..."}`}
              </p>
              {slugTouched && value.title.trim() && slugFromTitle(value.title) !== slugForHint ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-fit"
                  onClick={() => {
                    setSlugTouched(false);
                    patch({ slug: slugFromTitle(value.title) });
                  }}
                >
                  Tạo lại từ tiêu đề
                </Button>
              ) : null}
            </div>
            {slugWillBreakLink ? (
              <p role="note" className="flex gap-2 rounded-xl bg-warning/15 px-3 py-2.5 text-xs">
                <Icon icon={Alert02Icon} className="mt-0.5 text-warning-foreground" />
                <span>Bài đang đăng. Đổi đường dẫn thì các link cũ đã chia sẻ sẽ không mở được nữa.</span>
              </p>
            ) : null}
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
                  ? "Số nhỏ hiện trước. Bài đã đăng đứng đầu là bài nổi bật."
                  : "Số nhỏ hiện trước. Để trống thì xuống cuối."
              }
              onChange={(e) => patch({ sortOrder: e.target.value })}
            />
          </SideCard>

          <div className="lg:sticky lg:top-[4.75rem]">
            <SideCard title="Mục lục">
              {toc.length ? (
                <ol className="-mx-2 flex max-h-[50svh] flex-col overflow-y-auto">
                  {toc.map((t, i) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => goToSection(i)}
                        className="flex w-full gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
                      >
                        <span className="font-semibold text-primary tabular">{i + 1}</span>
                        <span className="min-w-0 break-words">{t.title}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Bấm <strong className="font-semibold text-foreground">Mục lớn</strong> trên thanh công cụ để chia bài
                  thành từng phần, mục lục tự hiện ở đây.
                </p>
              )}
            </SideCard>
          </div>
        </aside>
      </div>

      {/* Bài dài: nút lưu luôn trong tầm tay khi đang có thay đổi */}
      {dirty && !headSaveVisible ? (
        <div
          data-bottom-bar=""
          className="sticky bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-10 flex items-center justify-between gap-2 rounded-4xl border bg-card p-2 shadow-lg md:bottom-4"
        >
          <ToneBadge tone="warning" className="ml-2">
            Chưa lưu
          </ToneBadge>
          <Button variant="brand" size="lg" disabled={pending} onClick={save}>
            <Icon icon={FloppyDiskIcon} /> {pending ? "Đang lưu..." : saveLabel}
          </Button>
        </div>
      ) : null}

      <CoverDialog open={coverOpen} onOpenChange={setCoverOpen} value={value} onChange={patch} images={images} />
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
