"use client";

import * as React from "react";
import {
  Add01Icon,
  Book01Icon,
  Calendar03Icon,
  Delete02Icon,
  Edit02Icon,
  Megaphone01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/page";
import { Markdown } from "@/components/markdown";
import { ConfirmDialog, ResponsiveDialog } from "@/components/dialogs";
import { NoticeDetailView, NoticeRow, NoticeTile, type InboxNotice } from "@/components/notice-views";
import { RichTextEditor } from "@/components/rich-text-editor";
import { formatDateTime, formatNumber } from "@/lib/format";
import { parseInterviewLocal, toInterviewLocal } from "@/lib/interview";
import {
  NOTICE_AUDIENCES,
  NOTICE_AUDIENCE_LABELS,
  NOTICE_CONTENT_MAX,
  NOTICE_LEVELS,
  NOTICE_LEVEL_LABELS,
  NOTICE_PHASE_LABELS,
  NOTICE_TITLE_MAX,
  noticePreview,
  type NoticeAudience,
  type NoticeLevel,
  type NoticePhase,
} from "@/lib/notice";
import { cn } from "@/lib/utils";
import {
  deleteAnnouncement,
  deleteHelpArticle,
  setAnnouncementActive,
  upsertAnnouncement,
  upsertHelpArticle,
} from "@/server/admin/misc";
import { Combobox } from "../_components/combobox";
import { Field, TextField, TextAreaField, useAction } from "../_components/client";
import { ToneBadge, type Tone } from "../_components/ui";

type Ann = {
  id: string;
  title: string;
  content: string;
  level: NoticeLevel;
  audience: NoticeAudience;
  isActive: boolean;
  /** ISO */
  startsAt: string | null;
  endsAt: string | null;
  /** ISO: ngày hiện cho người xem khi thông báo không đặt giờ bắt đầu */
  createdAt: string;
  /** Tính ở máy chủ (đang hiển thị / hẹn giờ / hết hạn / tắt) để trang không lệch giờ giữa máy chủ và trình duyệt */
  phase: NoticePhase;
};

/** Bản đang soạn: ngày giờ ở dạng ô nhập (giờ Việt Nam, "" = không đặt). */
type Draft = {
  id?: string;
  title: string;
  content: string;
  level: NoticeLevel;
  audience: NoticeAudience;
  isActive: boolean;
  startsAt: string;
  endsAt: string;
  /** Chỉ có khi sửa thông báo đã lưu */
  createdAt?: string;
};

const PHASE_TONE: Record<NoticePhase, Tone> = {
  live: "success",
  scheduled: "info",
  expired: "neutral",
  off: "neutral",
};

const BLANK: Draft = {
  title: "",
  content: "",
  level: "info",
  audience: "ALL",
  isActive: true,
  startsAt: "",
  endsAt: "",
};

/** Giờ lưu trong DB thành giá trị ô `datetime-local` (giờ Việt Nam, cùng quy ước với lịch phỏng vấn). */
function toLocalInput(iso: string | null) {
  return iso ? toInterviewLocal(new Date(iso)) : "";
}

/** Ngày hiện trong bản xem trước, đúng như người xem sẽ thấy: giờ bắt đầu, không có thì ngày tạo (thông báo mới: lúc này). */
function previewDate(startsAt: string, createdAt?: string) {
  const start = startsAt ? parseInterviewLocal(startsAt) : null;
  return (start ?? (createdAt ? new Date(createdAt) : new Date())).toISOString();
}

function scheduleText(a: { startsAt: string | null; endsAt: string | null }) {
  if (a.startsAt && a.endsAt) return `${formatDateTime(a.startsAt)} - ${formatDateTime(a.endsAt)}`;
  if (a.startsAt) return `Từ ${formatDateTime(a.startsAt)}`;
  if (a.endsAt) return `Đến ${formatDateTime(a.endsAt)}`;
  return "Không giới hạn thời gian";
}

export function AnnouncementsTab({ rows }: { rows: Ann[] }) {
  const { pending, run } = useAction();
  const [edit, setEdit] = React.useState<Draft | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [del, setDel] = React.useState<Ann | null>(null);
  const [view, setView] = React.useState<"list" | "detail">("list");
  // Bản gốc lúc mở hộp soạn (để biết đã sửa gì chưa) và hộp hỏi bỏ thay đổi
  const [original, setOriginal] = React.useState("");
  const [discard, setDiscard] = React.useState(false);

  const counts = (Object.keys(NOTICE_PHASE_LABELS) as NoticePhase[])
    .map((phase) => ({ phase, n: rows.filter((r) => r.phase === phase).length }))
    .filter((c) => c.n > 0);

  function open(next: Draft) {
    setErrors({});
    setView("list");
    setOriginal(JSON.stringify(next));
    setEdit(next);
  }
  function close() {
    setEdit(null);
    setErrors({});
    setDiscard(false);
  }
  /** Huỷ, Esc, bấm nền: đang lưu thì giữ nguyên, đã sửa dở thì hỏi trước khi bỏ. */
  function requestClose() {
    if (pending) return;
    if (edit && JSON.stringify(edit) !== original) setDiscard(true);
    else close();
  }

  const titleLen = edit?.title.length ?? 0;
  const contentOver = (edit?.content.length ?? 0) > NOTICE_CONTENT_MAX;
  const canSave = Boolean(edit) && edit!.title.trim().length >= 3 && titleLen <= NOTICE_TITLE_MAX && !contentOver;
  const pv: InboxNotice | null = edit
    ? {
        id: "preview",
        title: edit.title.trim() || "Tiêu đề thông báo",
        content: edit.content,
        preview: noticePreview(edit.content),
        level: edit.level,
        date: previewDate(edit.startsAt, edit.createdAt),
      }
    : null;

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 basis-80 flex-col gap-2">
          <p className="max-w-2xl text-sm text-muted-foreground">
            Hiện ở nút chuông góc phải của web: danh sách chỉ có tiêu đề và tóm tắt, bấm vào mới đọc đủ nội dung. Khu
            thành viên còn chạy tiêu đề 5 thông báo mới nhất trên thanh đầu trang.
          </p>
          {counts.length ? (
            <p className="flex flex-wrap items-center gap-1.5">
              {counts.map((c) => (
                <ToneBadge key={c.phase} tone={PHASE_TONE[c.phase]}>
                  {formatNumber(c.n)} {NOTICE_PHASE_LABELS[c.phase].toLowerCase()}
                </ToneBadge>
              ))}
            </p>
          ) : null}
        </div>
        <Button variant="brand" size="lg" onClick={() => open(BLANK)}>
          <Icon icon={Add01Icon} /> Thêm thông báo
        </Button>
      </div>
      {rows.length ? (
        <ul className="divide-y overflow-hidden rounded-xl border">
          {rows.map((a) => {
            const preview = noticePreview(a.content, 160);
            return (
              <li
                key={a.id}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 py-2 transition-colors hover:bg-muted/40 sm:flex-nowrap sm:gap-3 sm:px-3"
              >
                <button
                  type="button"
                  onClick={() =>
                    open({
                      id: a.id,
                      title: a.title,
                      content: a.content,
                      level: a.level,
                      audience: a.audience,
                      isActive: a.isActive,
                      startsAt: toLocalInput(a.startsAt),
                      endsAt: toLocalInput(a.endsAt),
                      createdAt: a.createdAt,
                    })
                  }
                  aria-label={`Mở thông báo: ${a.title}`}
                  className="flex min-w-0 basis-full items-start gap-3 rounded-xl p-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:basis-0 sm:flex-1"
                >
                  <NoticeTile level={a.level} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="line-clamp-2 text-sm leading-snug font-semibold wrap-anywhere">{a.title}</span>
                    {preview ? (
                      <span className="line-clamp-1 text-[13px] text-muted-foreground">{preview}</span>
                    ) : (
                      <span className="text-xs text-muted-foreground italic">Chỉ có tiêu đề</span>
                    )}
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <ToneBadge tone={PHASE_TONE[a.phase]}>{NOTICE_PHASE_LABELS[a.phase]}</ToneBadge>
                      <ToneBadge tone={a.level === "warning" ? "warning" : "info"}>
                        {NOTICE_LEVEL_LABELS[a.level]}
                      </ToneBadge>
                      <ToneBadge>{NOTICE_AUDIENCE_LABELS[a.audience]}</ToneBadge>
                      <span className="flex items-center gap-1">
                        <Icon icon={Calendar03Icon} size={14} /> {scheduleText(a)}
                      </span>
                    </span>
                  </span>
                </button>
                <div className="ml-auto flex items-center gap-2 sm:gap-3">
                  <Switch
                    checked={a.isActive}
                    aria-label={`Bật/tắt: ${a.title}`}
                    disabled={pending}
                    onCheckedChange={(v) => run(() => setAnnouncementActive({ id: a.id, isActive: Boolean(v) }))}
                  />
                  <Button variant="ghost" size="icon" aria-label={`Xoá: ${a.title}`} onClick={() => setDel(a)}>
                    <Icon icon={Delete02Icon} />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          icon={Megaphone01Icon}
          title="Chưa có thông báo"
          description="Ví dụ: lịch bảo trì, mẫu CV mới, thay đổi chính sách."
          action={
            <Button variant="outline" size="lg" onClick={() => open(BLANK)}>
              <Icon icon={Add01Icon} /> Thêm thông báo
            </Button>
          }
        />
      )}

      <ResponsiveDialog
        open={edit !== null}
        onOpenChange={(o) => !o && requestClose()}
        onOpenAutoFocus={(e) => {
          // Radix bôi đen cả tiêu đề khi mở: phím đầu tiên sẽ xoá mất, nên chỉ đặt con trỏ
          e.preventDefault();
          document.getElementById("ann-title")?.focus();
        }}
        title={edit?.id ? "Sửa thông báo" : "Thêm thông báo"}
        description="Tiêu đề hiện trong danh sách thông báo. Người xem bấm vào mới đọc được nội dung chi tiết."
        className="sm:max-w-5xl"
        scrollBody
        footer={
          <>
            <Button variant="outline" size="lg" disabled={pending} onClick={requestClose}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || !canSave}
              onClick={async () => {
                if (!edit) return;
                const r = await run(() =>
                  upsertAnnouncement({
                    id: edit.id,
                    title: edit.title,
                    content: edit.content,
                    level: edit.level,
                    audience: edit.audience,
                    isActive: edit.isActive,
                    startsAt: edit.startsAt || null,
                    endsAt: edit.endsAt || null,
                  }),
                );
                if (r.ok) close();
                else setErrors(r.fieldErrors ?? {});
              }}
            >
              {pending ? "Đang lưu..." : "Lưu thông báo"}
            </Button>
          </>
        }
      >
        {edit && pv ? (
          <div className="grid gap-6 pt-1 pb-2 lg:grid-cols-[minmax(0,1fr)_21rem]">
            <div className="flex min-w-0 flex-col gap-5">
              <TextField
                id="ann-title"
                label="Tiêu đề"
                value={edit.title}
                maxLength={NOTICE_TITLE_MAX}
                placeholder="VD: Bảo trì hệ thống lúc 23h tối nay"
                error={errors.title}
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                hint={`${formatNumber(titleLen)}/${NOTICE_TITLE_MAX} ký tự (ít nhất 3). Hiện đầu tiên trong danh sách, nên ngắn gọn và nêu đúng việc cần biết.`}
              />
              <RichTextEditor
                id="ann-content"
                label="Nội dung chi tiết"
                value={edit.content}
                onChange={(v) => setEdit((cur) => (cur ? { ...cur, content: v } : cur))}
                maxLength={NOTICE_CONTENT_MAX}
                minHeightClass="min-h-64"
                placeholder="Điều người dùng cần biết: thay đổi gì, từ khi nào, bạn cần làm gì..."
                hint="Không bắt buộc. Có đậm, nghiêng, tiêu đề nhỏ và danh sách; không chèn được liên kết hay ảnh. Để trống thì thông báo chỉ có tiêu đề."
                error={errors.content}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-6 lg:border-l lg:pl-6">
              <section aria-labelledby="ann-preview" className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 id="ann-preview" className="text-sm font-semibold">
                    Xem trước
                  </h3>
                  <div role="group" aria-label="Màn xem trước" className="flex gap-0.5 rounded-4xl bg-muted p-0.5">
                    {(
                      [
                        ["list", "Danh sách"],
                        ["detail", "Chi tiết"],
                      ] as const
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={view === k}
                        onClick={() => setView(k)}
                        className={cn(
                          "rounded-4xl px-3 py-1 text-xs font-medium text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                          view === k && "bg-background text-foreground shadow-sm",
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="overflow-hidden rounded-2xl border bg-popover shadow-sm">
                  {view === "list" ? (
                    <NoticeRow notice={pv} isNew onOpen={() => setView("detail")} />
                  ) : (
                    <div className="max-h-72 overflow-y-auto px-4 py-4">
                      <NoticeDetailView notice={pv} headingLevel={4} />
                    </div>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">Đúng như người xem sẽ thấy trong trung tâm thông báo.</p>
              </section>
              <fieldset className="flex flex-col gap-3">
                <legend className="mb-2.5 text-sm font-semibold">Hiển thị</legend>
                <div role="radiogroup" aria-label="Mức độ" className="grid grid-cols-2 gap-2">
                  {NOTICE_LEVELS.map((lv) => (
                    <label key={lv} className="relative cursor-pointer">
                      <input
                        type="radio"
                        name="ann-level"
                        value={lv}
                        checked={edit.level === lv}
                        onChange={() => setEdit({ ...edit, level: lv })}
                        className="peer sr-only"
                      />
                      <span className="flex items-center gap-2 rounded-xl border p-2 text-sm font-medium transition-colors peer-checked:border-primary peer-checked:bg-primary/5 peer-checked:ring-1 peer-checked:ring-primary peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50 hover:bg-muted/60">
                        <NoticeTile level={lv} className="size-8 rounded-xl" />
                        {NOTICE_LEVEL_LABELS[lv]}
                      </span>
                    </label>
                  ))}
                </div>
                <Field
                  id="ann-aud"
                  label="Hiển thị cho"
                  hint="Khách chưa đăng nhập chỉ thấy thông báo gửi cho “Mọi người”."
                >
                  <Select
                    value={edit.audience}
                    onValueChange={(v) => setEdit({ ...edit, audience: v as NoticeAudience })}
                  >
                    <SelectTrigger id="ann-aud" className="h-10 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {NOTICE_AUDIENCES.map((k) => (
                        <SelectItem key={k} value={k}>
                          {NOTICE_AUDIENCE_LABELS[k]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <div className="flex items-center justify-between gap-3 rounded-xl border bg-muted/30 p-3">
                  <label htmlFor="ann-active" className="flex min-w-0 flex-col gap-0.5 text-sm font-medium">
                    Bật thông báo
                    <span className="text-xs font-normal text-muted-foreground">
                      Tắt thì không hiện dù đang trong lịch.
                    </span>
                  </label>
                  <Switch
                    id="ann-active"
                    checked={edit.isActive}
                    onCheckedChange={(v) => setEdit({ ...edit, isActive: Boolean(v) })}
                  />
                </div>
              </fieldset>

              <fieldset className="flex flex-col gap-3">
                <legend className="mb-2.5 text-sm font-semibold">Lịch hiển thị (giờ Việt Nam)</legend>
                <TextField
                  id="ann-from"
                  label="Bắt đầu"
                  type="datetime-local"
                  value={edit.startsAt}
                  error={errors.startsAt}
                  onChange={(e) => setEdit({ ...edit, startsAt: e.target.value })}
                  hint="Để trống: hiện ngay khi lưu."
                />
                <TextField
                  id="ann-to"
                  label="Kết thúc"
                  type="datetime-local"
                  value={edit.endsAt}
                  error={errors.endsAt}
                  onChange={(e) => setEdit({ ...edit, endsAt: e.target.value })}
                  hint="Để trống: hiện đến khi bạn tắt."
                />
              </fieldset>
            </div>
          </div>
        ) : null}
      </ResponsiveDialog>
      <ConfirmDialog
        open={discard}
        onOpenChange={setDiscard}
        title="Bỏ thay đổi chưa lưu?"
        description="Những gì bạn vừa soạn sẽ mất. Bấm “Huỷ” nếu muốn quay lại soạn tiếp."
        confirmLabel="Bỏ thay đổi"
        onConfirm={() => {
          close();
          return true;
        }}
      />
      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title="Xoá thông báo này?"
        description={
          del
            ? `“${del.title}” sẽ biến mất khỏi trung tâm thông báo ngay. Muốn giữ lại thì tắt thay vì xoá.`
            : undefined
        }
        confirmLabel="Xoá thông báo"
        onConfirm={async () => (del ? (await run(() => deleteAnnouncement({ id: del.id }))).ok : true)}
      />
    </section>
  );
}

type Help = { id: string; routeKey: string; title: string; content: string; updatedAt: string };

export function HelpTab({ rows, routeKeys }: { rows: Help[]; routeKeys: Array<{ id: string; name: string }> }) {
  const { pending, run } = useAction();
  const [edit, setEdit] = React.useState<(Omit<Help, "id" | "updatedAt"> & { id?: string }) | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [del, setDel] = React.useState<Help | null>(null);
  const [preview, setPreview] = React.useState(false);
  const label = (k: string) => routeKeys.find((r) => r.id === k)?.name ?? k;
  const missing = routeKeys.filter((r) => !rows.some((h) => h.routeKey === r.id));

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {missing.length
            ? `${missing.length} trang chưa có hướng dẫn riêng - sẽ dùng hướng dẫn mặc định.`
            : "Mọi trang đều có hướng dẫn."}
        </p>
        <Button
          variant="brand"
          size="lg"
          onClick={() => setEdit({ routeKey: missing[0]?.id ?? "", title: "", content: "" })}
        >
          <Icon icon={Add01Icon} /> Thêm hướng dẫn
        </Button>
      </div>
      {rows.length ? (
        <ul className="divide-y rounded-xl border">
          {rows.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">{h.title}</span>
                <span className="text-xs text-muted-foreground">
                  {label(h.routeKey)} · <span className="font-mono">{h.routeKey}</span> · sửa {h.updatedAt}
                </span>
              </div>
              <Button variant="ghost" size="icon" aria-label="Sửa" onClick={() => setEdit(h)}>
                <Icon icon={Edit02Icon} />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Xoá" onClick={() => setDel(h)}>
                <Icon icon={Delete02Icon} />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={Book01Icon} title="Chưa có hướng dẫn" />
      )}
      <ResponsiveDialog
        open={edit !== null}
        onOpenChange={(o) => {
          if (!o) {
            setEdit(null);
            setErrors({});
            setPreview(false);
          }
        }}
        title={edit?.id ? "Sửa hướng dẫn" : "Thêm hướng dẫn"}
        className="sm:max-w-2xl"
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setPreview((p) => !p)}>
              {preview ? "Soạn thảo" : "Xem trước"}
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || !edit?.routeKey || !edit.title.trim() || !edit.content.trim()}
              onClick={async () => {
                if (!edit) return;
                const r = await run(() => upsertHelpArticle(edit));
                if (r.ok) setEdit(null);
                else setErrors(r.fieldErrors ?? {});
              }}
            >
              Lưu hướng dẫn
            </Button>
          </>
        }
      >
        {edit ? (
          preview ? (
            <div className="rounded-xl border p-4">
              <Markdown content={edit.content} />
            </div>
          ) : (
            <div className="flex flex-col gap-4 pb-2">
              <Field id="help-key" label="Trang" error={errors.routeKey}>
                <Combobox
                  id="help-key"
                  value={edit.routeKey}
                  onChange={(v) => setEdit({ ...edit, routeKey: v })}
                  options={routeKeys}
                  placeholder="Chọn trang"
                />
              </Field>
              <TextField
                id="help-title"
                label="Tiêu đề"
                value={edit.title}
                error={errors.title}
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
              />
              <TextAreaField
                id="help-content"
                label="Nội dung (markdown)"
                rows={10}
                className="font-mono"
                value={edit.content}
                error={errors.content}
                onChange={(e) => setEdit({ ...edit, content: e.target.value })}
              />
            </div>
          )
        ) : null}
      </ResponsiveDialog>
      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title="Xoá hướng dẫn này?"
        description="Trang sẽ dùng hướng dẫn mặc định."
        confirmLabel="Xoá hướng dẫn"
        onConfirm={async () => (del ? (await run(() => deleteHelpArticle({ id: del.id }))).ok : true)}
      />
    </section>
  );
}
