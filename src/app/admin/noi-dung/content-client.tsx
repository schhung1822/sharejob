"use client";

import * as React from "react";
import { Add01Icon, Delete02Icon, Edit02Icon, Megaphone01Icon, Book01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/page";
import { Markdown } from "@/components/markdown";
import { ConfirmDialog, ResponsiveDialog } from "@/components/dialogs";
import { formatDateTime } from "@/lib/format";
import { deleteAnnouncement, deleteHelpArticle, upsertAnnouncement, upsertHelpArticle } from "@/server/admin/misc";
import { Combobox } from "../_components/combobox";
import { Field, TextAreaField, TextField, useAction } from "../_components/client";
import { ToneBadge } from "../_components/ui";

type Ann = {
  id: string;
  message: string;
  level: string;
  audience: string;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
};
const AUD: Record<string, string> = { ALL: "Mọi người", CANDIDATE: "Ứng viên", ADMIN: "Quản trị" };

function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 7 * 3600_000);
  return d.toISOString().slice(0, 16);
}

export function AnnouncementsTab({ rows }: { rows: Ann[] }) {
  const { pending, run } = useAction();
  const [edit, setEdit] = React.useState<(Omit<Ann, "id"> & { id?: string }) | null>(null);
  const [del, setDel] = React.useState<Ann | null>(null);
  const blank = { message: "", level: "info", audience: "ALL", isActive: true, startsAt: null, endsAt: null };

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Hiện trong trung tâm thông báo (nút góc phải của web). Khu thành viên và quản trị còn chạy 5 thông báo mới nhất trên thanh đầu trang. Khách chưa đăng nhập chỉ thấy thông báo gửi cho “Mọi người”.
        </p>
        <Button variant="brand" size="lg" onClick={() => setEdit(blank)}>
          <Icon icon={Add01Icon} /> Thêm thông báo
        </Button>
      </div>
      {rows.length ? (
        <ul className="divide-y rounded-xl border">
          {rows.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-sm">{a.message}</span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <ToneBadge tone={a.level === "warning" ? "warning" : "info"}>
                    {a.level === "warning" ? "Cảnh báo" : "Thông tin"}
                  </ToneBadge>
                  <ToneBadge>{AUD[a.audience]}</ToneBadge>
                  {a.isActive ? <ToneBadge tone="success">Đang bật</ToneBadge> : <ToneBadge>Tắt</ToneBadge>}
                  {a.startsAt ? `từ ${formatDateTime(a.startsAt)}` : ""}
                  {a.endsAt ? ` đến ${formatDateTime(a.endsAt)}` : ""}
                </span>
              </div>
              <Switch
                checked={a.isActive}
                aria-label="Bật/tắt thông báo"
                disabled={pending}
                onCheckedChange={(v) =>
                  run(() =>
                    upsertAnnouncement({
                      ...a,
                      level: a.level as "info" | "warning",
                      audience: a.audience as "ALL" | "CANDIDATE" | "ADMIN",
                      isActive: Boolean(v),
                    }),
                  )
                }
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label="Sửa"
                onClick={() => setEdit({ ...a, startsAt: toLocalInput(a.startsAt), endsAt: toLocalInput(a.endsAt) })}
              >
                <Icon icon={Edit02Icon} />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Xoá" onClick={() => setDel(a)}>
                <Icon icon={Delete02Icon} />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Megaphone01Icon}
          title="Chưa có thông báo"
          description="Ví dụ: lịch bảo trì, mẫu CV mới, thay đổi chính sách."
        />
      )}

      <ResponsiveDialog
        open={edit !== null}
        onOpenChange={(o) => !o && setEdit(null)}
        title={edit?.id ? "Sửa thông báo" : "Thêm thông báo"}
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setEdit(null)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || (edit?.message.trim().length ?? 0) < 3}
              onClick={async () => {
                if (!edit) return;
                const r = await run(() =>
                  upsertAnnouncement({
                    ...edit,
                    level: edit.level as "info" | "warning",
                    audience: edit.audience as "ALL" | "CANDIDATE" | "ADMIN",
                    startsAt: edit.startsAt || null,
                    endsAt: edit.endsAt || null,
                  }),
                );
                if (r.ok) setEdit(null);
              }}
            >
              Lưu thông báo
            </Button>
          </>
        }
      >
        {edit ? (
          <div className="flex flex-col gap-4 pb-2">
            <TextAreaField
              id="ann-msg"
              label="Nội dung"
              maxLength={240}
              value={edit.message}
              onChange={(e) => setEdit({ ...edit, message: e.target.value })}
              hint="Ngắn gọn, tối đa 240 ký tự."
            />
            <div className="grid grid-cols-2 gap-3">
              <Field id="ann-level" label="Mức độ">
                <Select value={edit.level} onValueChange={(v) => setEdit({ ...edit, level: v })}>
                  <SelectTrigger id="ann-level" className="h-10 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="info">Thông tin</SelectItem>
                    <SelectItem value="warning">Cảnh báo</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field id="ann-aud" label="Hiển thị cho">
                <Select value={edit.audience} onValueChange={(v) => setEdit({ ...edit, audience: v })}>
                  <SelectTrigger id="ann-aud" className="h-10 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(AUD).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <TextField
                id="ann-from"
                label="Bắt đầu (giờ VN)"
                type="datetime-local"
                value={edit.startsAt ?? ""}
                onChange={(e) => setEdit({ ...edit, startsAt: e.target.value })}
              />
              <TextField
                id="ann-to"
                label="Kết thúc"
                type="datetime-local"
                value={edit.endsAt ?? ""}
                onChange={(e) => setEdit({ ...edit, endsAt: e.target.value })}
              />
            </div>
          </div>
        ) : null}
      </ResponsiveDialog>
      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title="Xoá thông báo này?"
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
